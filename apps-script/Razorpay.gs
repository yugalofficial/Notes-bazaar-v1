/**
 * NotesBazaar – Official Razorpay REST API Adapter (Razorpay.gs)
 *
 * Uses UrlFetchApp with Basic Auth (RAZORPAY_KEY_ID:RAZORPAY_KEY_SECRET) stored
 * strictly in Script Properties. Supports both Live and Test keys seamlessly.
 */

function nbRazorpayAuthHeader(rzp) {
  var raw = rzp.keyId + ':' + rzp.keySecret;
  return 'Basic ' + Utilities.base64Encode(raw);
}

function nbRazorpayCreateOrder(amountPaise, currency, receipt, notes) {
  var rzp = nbGetRazorpaySettings();
  if (!rzp.isConfigured) {
    throw new Error('Razorpay API credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured in Script Properties.');
  }

  var response = UrlFetchApp.fetch('https://api.razorpay.com/v1/orders', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: nbRazorpayAuthHeader(rzp)
    },
    payload: JSON.stringify({
      amount: Math.round(amountPaise),
      currency: currency || 'INR',
      receipt: String(receipt || '').substring(0, 40),
      notes: notes || {}
    }),
    muteHttpExceptions: true
  });

  var code = response.getResponseCode();
  var parsed = nbParseJsonSafe(response.getContentText(), {});
  if (code < 200 || code >= 300 || !parsed.id) {
    var desc = (parsed.error && parsed.error.description) || ('Razorpay Order API HTTP ' + code);
    throw new Error(desc);
  }
  return parsed;
}

function nbRazorpayFetchPayment(paymentId) {
  var rzp = nbGetRazorpaySettings();
  if (!rzp.isConfigured) {
    throw new Error('Razorpay API credentials are not configured in Script Properties.');
  }
  var response = UrlFetchApp.fetch(
    'https://api.razorpay.com/v1/payments/' + encodeURIComponent(String(paymentId)),
    {
      method: 'get',
      headers: { Authorization: nbRazorpayAuthHeader(rzp) },
      muteHttpExceptions: true
    }
  );
  var code = response.getResponseCode();
  var parsed = nbParseJsonSafe(response.getContentText(), {});
  if (code < 200 || code >= 300 || !parsed.id) {
    var desc = (parsed.error && parsed.error.description) || ('Razorpay Fetch Payment HTTP ' + code);
    throw new Error(desc);
  }
  return parsed;
}

function nbRazorpayFetchOrderPayments(razorpayOrderId) {
  var rzp = nbGetRazorpaySettings();
  if (!rzp.isConfigured) {
    throw new Error('Razorpay API credentials are not configured in Script Properties.');
  }
  var response = UrlFetchApp.fetch(
    'https://api.razorpay.com/v1/orders/' + encodeURIComponent(String(razorpayOrderId)) + '/payments',
    {
      method: 'get',
      headers: { Authorization: nbRazorpayAuthHeader(rzp) },
      muteHttpExceptions: true
    }
  );
  var code = response.getResponseCode();
  var parsed = nbParseJsonSafe(response.getContentText(), {});
  if (code < 200 || code >= 300) {
    throw new Error((parsed.error && parsed.error.description) || ('Razorpay Order Payments HTTP ' + code));
  }
  return Array.isArray(parsed.items) ? parsed.items : [];
}

function nbRazorpayVerifyCheckoutSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature) {
  var rzp = nbGetRazorpaySettings();
  if (!rzp.keySecret) {
    throw new Error('RAZORPAY_KEY_SECRET is not configured.');
  }
  var expected = nbHmacSha256Hex(String(razorpayOrderId) + '|' + String(razorpayPaymentId), rzp.keySecret);
  return nbConstantTimeEquals(expected, String(razorpaySignature || ''));
}

function nbRazorpayInitiateRefund(paymentId, amountPaise, reason) {
  var rzp = nbGetRazorpaySettings();
  if (!rzp.isConfigured) {
    throw new Error('Razorpay API credentials are not configured.');
  }
  var body = {
    notes: { reason: nbSanitizeString(reason || 'Admin initiated refund', 150) }
  };
  if (amountPaise && amountPaise > 0) {
    body.amount = Math.round(amountPaise);
  }
  var response = UrlFetchApp.fetch(
    'https://api.razorpay.com/v1/payments/' + encodeURIComponent(String(paymentId)) + '/refund',
    {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: nbRazorpayAuthHeader(rzp) },
      payload: JSON.stringify(body),
      muteHttpExceptions: true
    }
  );
  var code = response.getResponseCode();
  var parsed = nbParseJsonSafe(response.getContentText(), {});
  if (code < 200 || code >= 300) {
    throw new Error((parsed.error && parsed.error.description) || ('Razorpay Refund HTTP ' + code));
  }
  return parsed;
}
