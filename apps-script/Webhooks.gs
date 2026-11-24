/**
 * NotesBazaar – Razorpay Webhook Handler & Server-Side Reconciliation (Webhooks.gs)
 *
 * IMPORTANT ARCHITECTURE NOTE ON GOOGLE APPS SCRIPT WEBHOOKS:
 * Google Apps Script `doPost(e)` does NOT expose raw HTTP request headers (such as
 * `X-Razorpay-Signature`). Therefore:
 * 1. If webhooks are forwarded through a thin edge proxy (e.g., Cloudflare Worker / Vercel)
 *    that passes `signature` alongside `rawBody`, `nbHandleWebhookPayload()` verifies the
 *    exact HMAC-SHA256 signature using `RAZORPAY_WEBHOOK_SECRET`.
 * 2. Because direct unauthenticated webhook calls cannot prove origin without headers,
 *    direct unverified webhook posts are NEVER blindly trusted to grant access.
 * 3. Instead, NotesBazaar provides `reconcilePayment` (on-demand) AND `reconcilePendingOrders()`
 *    (schedulable time-driven Apps Script trigger every 5-10 minutes) which directly queries
 *    Razorpay's authenticated REST API (`GET /v1/orders/{id}/payments`) using server secrets
 *    to reliably recover dropped browser redirects or interrupted UPI payments.
 */

function nbHandleRazorpayWebhook(rawBody, providedSignature) {
  var rzp = nbGetRazorpaySettings();
  var secret = rzp.webhookSecret;
  if (!secret) {
    throw new Error('RAZORPAY_WEBHOOK_SECRET is not configured in Script Properties.');
  }
  if (!providedSignature) {
    throw new Error('Missing Razorpay webhook signature. Note: Google Apps Script doPost does not expose HTTP headers directly; use reconcilePendingOrders() or forward X-Razorpay-Signature via a proxy.');
  }

  var expected = nbHmacSha256Hex(rawBody, secret);
  if (!nbConstantTimeEquals(expected, providedSignature)) {
    nbLogAudit('razorpay_webhook', 'system', 'WEBHOOK_SIGNATURE_INVALID', 'Webhook', '', 'Signature mismatch');
    throw new Error('Invalid Razorpay webhook signature.');
  }

  var event = nbParseJsonSafe(rawBody, {});
  var eventType = String(event.event || '');
  var paymentEntity = event.payload && event.payload.payment && event.payload.payment.entity;
  if (!paymentEntity || !paymentEntity.order_id) {
    return { received: true, event: eventType, ignored: true };
  }

  var orderRow = nbFindRow('Orders', function(r) {
    return String(r.razorpay_order_id) === String(paymentEntity.order_id);
  });
  if (!orderRow) {
    return { received: true, event: eventType, matchedOrder: false };
  }

  var userRow = nbFindRow('Users', function(u) {
    return String(u.email).toLowerCase() === String(orderRow.user_email).toLowerCase();
  });

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    if (String(orderRow.status) !== 'paid') {
      nbFinalizePaidOrder(orderRow, userRow, {
        paymentId: String(paymentEntity.id),
        signature: 'webhook_verified',
        method: paymentEntity.method ? ('Razorpay (' + String(paymentEntity.method).toUpperCase() + ')') : 'Razorpay',
        amountPaise: nbToNumber(paymentEntity.amount, 0),
        amountInr: Math.round(nbToNumber(paymentEntity.amount, 0) / 100),
        currency: String(paymentEntity.currency || 'INR'),
        gatewayMode: rzp.mode,
        verifiedVia: 'webhook_hmac_verified'
      });
    }
  } else if (eventType === 'payment.failed' && String(orderRow.status) === 'pending') {
    nbUpdateRowByIndex('Orders', orderRow._rowIndex, {
      status: 'failed',
      updated_at: nbNowIso()
    });
    try {
      nbSendPaymentFailedEmail(orderRow.user_email, (userRow && userRow.display_name) || 'Aspirant', orderRow.product_title, orderRow.order_id, paymentEntity.error_description || 'Payment declined');
    } catch (e) {}
  }

  return { received: true, event: eventType, orderId: orderRow.order_id };
}

/**
 * Server-verified reconciliation for a specific order directly against Razorpay REST API.
 */
function nbHandleReconcilePayment(token, payload) {
  var userRow = nbRequireAuth(token);
  var orderId = nbSanitizeString(payload.orderId || '', 120);
  var rzpOrderId = nbSanitizeString(payload.razorpayOrderId || '', 120);

  var orderRow = nbFindRow('Orders', function(r) {
    return (orderId && String(r.order_id) === orderId) ||
      (rzpOrderId && String(r.razorpay_order_id) === rzpOrderId);
  });
  if (!orderRow) throw new Error('Order not found.');

  var isAdmin = nbIsAdminEmail(userRow.email) || String(userRow.role) === 'admin';
  if (!isAdmin && String(orderRow.user_email).toLowerCase() !== String(userRow.email).toLowerCase()) {
    throw new Error('Unauthorized order reconciliation attempt.');
  }

  if (String(orderRow.status) === 'paid') {
    return { reconciled: true, status: 'paid', orderId: orderRow.order_id };
  }

  var payments = nbRazorpayFetchOrderPayments(orderRow.razorpay_order_id);
  for (var i = 0; i < payments.length; i++) {
    var p = payments[i];
    if (p.status === 'captured' || p.status === 'authorized') {
      var ownerRow = nbFindRow('Users', function(u) {
        return String(u.email).toLowerCase() === String(orderRow.user_email).toLowerCase();
      });
      var rzp = nbGetRazorpaySettings();
      return nbFinalizePaidOrder(orderRow, ownerRow, {
        paymentId: String(p.id),
        signature: 'api_reconciled',
        method: p.method ? ('Razorpay (' + String(p.method).toUpperCase() + ')') : 'Razorpay',
        amountPaise: nbToNumber(p.amount, 0),
        amountInr: Math.round(nbToNumber(p.amount, 0) / 100),
        currency: String(p.currency || 'INR'),
        gatewayMode: rzp.mode,
        verifiedVia: 'razorpay_api_reconciliation'
      });
    }
  }

  return {
    reconciled: false,
    status: String(orderRow.status),
    orderId: String(orderRow.order_id),
    message: 'No captured payment found for this order yet.'
  };
}

/**
 * Schedulable Apps Script Trigger Function (set to run every 5 or 10 minutes).
 * Automatically checks recent pending orders against Razorpay's API and fulfills
 * any captured payments whose browser session closed before callback completed.
 */
function reconcilePendingOrders() {
  var rzp = nbGetRazorpaySettings();
  if (!rzp.isConfigured) return { skipped: true, reason: 'Razorpay not configured' };

  var orders = nbReadAllRows('Orders');
  var reconciledCount = 0;
  var cutoffMs = Date.now() - 24 * 60 * 60 * 1000; // Last 24h

  for (var i = 0; i < orders.length; i++) {
    var ord = orders[i];
    if (String(ord.status) !== 'pending' || !ord.razorpay_order_id) continue;
    if (String(ord.razorpay_order_id).indexOf('order_free_') === 0) continue;
    if (ord.created_at && new Date(ord.created_at).getTime() < cutoffMs) continue;

    try {
      var payments = nbRazorpayFetchOrderPayments(ord.razorpay_order_id);
      for (var j = 0; j < payments.length; j++) {
        var p = payments[j];
        if (p.status === 'captured' || p.status === 'authorized') {
          var ownerRow = nbFindRow('Users', function(u) {
            return String(u.email).toLowerCase() === String(ord.user_email).toLowerCase();
          });
          nbFinalizePaidOrder(ord, ownerRow, {
            paymentId: String(p.id),
            signature: 'scheduled_reconciliation',
            method: p.method ? ('Razorpay (' + String(p.method).toUpperCase() + ')') : 'Razorpay',
            amountPaise: nbToNumber(p.amount, 0),
            amountInr: Math.round(nbToNumber(p.amount, 0) / 100),
            currency: String(p.currency || 'INR'),
            gatewayMode: rzp.mode,
            verifiedVia: 'scheduled_trigger_api'
          });
          reconciledCount++;
          break;
        }
      }
    } catch (e) {
      Logger.log('Reconcile skip for ' + ord.order_id + ': ' + e);
    }
  }
  return { reconciledCount: reconciledCount, checkedAt: nbNowIso() };
}
