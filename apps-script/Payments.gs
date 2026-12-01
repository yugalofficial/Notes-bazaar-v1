/**
 * NotesBazaar – Server-Side Pricing, Coupons, Order Creation & Payment Verification (Payments.gs)
 */

function nbValidateCouponForProduct(couponCode, productId, basePrice) {
  var cleanCode = nbSanitizeString(couponCode || '', 40).toUpperCase();
  if (!cleanCode) return { applied: false, discountAmount: 0, code: '' };

  var resolvedProdId = nbResolveProductAlias(productId);
  var coupon = nbFindRow('Coupons', function(r) {
    return String(r.code || '').toUpperCase() === cleanCode;
  });

  if (!coupon) throw new Error('Invalid or expired coupon code.');
  if (!nbToBoolean(coupon.is_active)) throw new Error('This coupon code is currently inactive.');
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    throw new Error('This coupon code has expired.');
  }
  var usageLimit = nbToNumber(coupon.usage_limit, 0);
  var usedCount = nbToNumber(coupon.used_count, 0);
  if (usageLimit > 0 && usedCount >= usageLimit) {
    throw new Error('Coupon redemption limit has been reached.');
  }
  var minOrder = nbToNumber(coupon.min_order_amount, 0);
  if (minOrder > 0 && basePrice < minOrder) {
    throw new Error('Minimum order value of ₹' + minOrder + ' required for this coupon.');
  }
  var appProd = String(coupon.applicable_product_id || '').trim();
  if (appProd && appProd !== 'ALL' && nbResolveProductAlias(appProd) !== resolvedProdId) {
    throw new Error('This coupon is not applicable to the selected study pack.');
  }

  var discount = 0;
  var discountValue = nbToNumber(coupon.discount_value, 0);
  if (String(coupon.discount_type) === 'percent') {
    discount = Math.round((basePrice * discountValue) / 100);
    var maxDiscount = nbToNumber(coupon.max_discount, 0);
    if (maxDiscount > 0) discount = Math.min(discount, maxDiscount);
  } else {
    discount = Math.round(discountValue);
  }

  discount = Math.max(0, Math.min(discount, basePrice));
  return {
    applied: true,
    code: cleanCode,
    discountAmount: discount,
    couponRowIndex: coupon._rowIndex,
    usedCount: usedCount
  };
}

function nbComputePlanPrice(basePrice, planId) {
  var cleanBase = Math.max(0, Math.round(nbToNumber(basePrice, 0)));
  return String(planId || 'standard') === 'pro_bundle' ? cleanBase + 99 : cleanBase;
}

function nbHandleValidateCoupon(payload) {
  var productId = nbResolveProductAlias(nbSanitizeString(payload.productId || '', 120));
  var couponCode = nbSanitizeString(payload.couponCode || '', 40);
  var planId = String(payload.planId || 'standard') === 'pro_bundle' ? 'pro_bundle' : 'standard';
  var product = nbFindRow('Products', function(r) { return String(r.product_id) === productId; });
  if (!product) throw new Error('Product not found.');

  var basePrice = nbComputePlanPrice(product.price, planId);
  var res = nbValidateCouponForProduct(couponCode, productId, basePrice);
  return {
    valid: true,
    code: res.code,
    basePrice: basePrice,
    discountAmount: res.discountAmount,
    finalAmount: Math.max(0, basePrice - res.discountAmount)
  };
}

function nbHandleCreateOrder(token, payload) {
  var userRow = token ? nbAuthenticateRequest(token) : null;
  var customerEmail = userRow
    ? String(userRow.email).toLowerCase()
    : nbSanitizeEmail(payload.customerEmail || payload.email || '');
  var customerName = userRow
    ? String(userRow.display_name || userRow.email.split('@')[0])
    : nbSanitizeString(payload.customerName || payload.name || '', 80);

  if (!customerEmail) {
    throw new Error('Please enter a valid email address so we can deliver your PDF notes.');
  }
  if (!customerName) {
    customerName = customerEmail.split('@')[0];
  }

  var rawProductId = nbSanitizeString(payload.productId || '', 120);
  var productId = nbResolveProductAlias(rawProductId);
  var couponCode = nbSanitizeString(payload.couponCode || '', 40);
  var planId = String(payload.planId || 'standard') === 'pro_bundle' ? 'pro_bundle' : 'standard';
  var tipAmount = Math.max(0, Math.min(5000, Math.round(nbToNumber(payload.tipAmount, 0))));

  if (!nbCheckRateLimit('createOrder:' + customerEmail, 15, 600)) {
    throw new Error('Too many checkout requests. Please wait a minute and try again.');
  }

  var product = nbFindRow('Products', function(r) {
    return String(r.product_id) === productId;
  });
  if (!product) throw new Error('Product not found in catalog.');
  if (nbToBoolean(product.is_archived) || !nbToBoolean(product.is_enabled)) {
    throw new Error('This product is currently unavailable for purchase.');
  }

  var subtotal = nbComputePlanPrice(product.price, planId);
  var couponRes = couponCode
    ? nbValidateCouponForProduct(couponCode, productId, subtotal)
    : { applied: false, discountAmount: 0, code: '' };

  var finalAmount = Math.max(0, Math.round(subtotal - couponRes.discountAmount + tipAmount));
  var orderId = nbGenerateId('ORD');
  var now = nbNowIso();
  var userId = userRow ? String(userRow.user_id) : ('GUEST_' + nbSha256Hex(customerEmail).substring(0, 10).toUpperCase());
  var fullTitle = planId === 'pro_bundle' ? (String(product.title) + ' (Notes + Practice Pack)') : String(product.title);

  // Free order via 100% coupon (with 0 tip)
  if (finalAmount === 0) {
    var freeRzpOrderId = 'order_free_' + orderId;
    nbAppendRow('Orders', {
      order_id: orderId,
      razorpay_order_id: freeRzpOrderId,
      user_id: userId,
      user_email: customerEmail,
      product_id: productId,
      product_title: fullTitle,
      subtotal: subtotal,
      discount_amount: couponRes.discountAmount,
      amount: 0,
      currency: String(product.currency || 'INR'),
      coupon_code: couponRes.code,
      status: 'pending',
      delivery_status: 'pending',
      payment_id: '',
      payment_method: '100% Coupon',
      provider: 'coupon',
      verified_by_server: false,
      refund_id: '',
      refund_reason: '',
      created_at: now,
      updated_at: now
    });

    return {
      orderId: orderId,
      razorpayOrderId: freeRzpOrderId,
      isFreeWithCoupon: true,
      amountInr: 0,
      amountPaise: 0,
      subtotalInr: subtotal,
      discountInr: couponRes.discountAmount,
      tipInr: 0,
      planId: planId,
      couponCode: couponRes.code || null,
      currency: String(product.currency || 'INR'),
      productId: productId,
      productTitle: fullTitle,
      customerEmail: customerEmail,
      customerName: customerName,
      mode: 'free_coupon'
    };
  }

  var rzp = nbGetRazorpaySettings();
  var rzpOrder = nbRazorpayCreateOrder(
    finalAmount * 100,
    String(product.currency || 'INR'),
    orderId,
    {
      notesbazaar_order_id: orderId,
      product_id: productId,
      plan_id: planId,
      tip_inr: String(tipAmount),
      user_email: customerEmail,
      customer_name: customerName,
      coupon_code: couponRes.code
    }
  );

  nbAppendRow('Orders', {
    order_id: orderId,
    razorpay_order_id: rzpOrder.id,
    user_id: userId,
    user_email: customerEmail,
    product_id: productId,
    product_title: fullTitle,
    subtotal: subtotal,
    discount_amount: couponRes.discountAmount,
    amount: finalAmount,
    currency: String(product.currency || 'INR'),
    coupon_code: couponRes.code,
    status: 'pending',
    delivery_status: 'pending',
    payment_id: '',
    payment_method: '',
    provider: 'razorpay',
    verified_by_server: false,
    refund_id: '',
    refund_reason: '',
    created_at: now,
    updated_at: now
  });

  nbLogAudit(customerEmail, userRow ? (userRow.role || 'user') : 'guest', 'ORDER_CREATED', 'Order', orderId, {
    razorpayOrderId: rzpOrder.id,
    productId: productId,
    planId: planId,
    tipInr: tipAmount,
    amount: finalAmount
  });

  return {
    orderId: orderId,
    razorpayOrderId: rzpOrder.id,
    keyId: rzp.keyId,
    mode: rzp.mode,
    amountInr: finalAmount,
    amountPaise: rzpOrder.amount,
    subtotalInr: subtotal,
    discountInr: couponRes.discountAmount,
    tipInr: tipAmount,
    planId: planId,
    couponCode: couponRes.code || null,
    currency: String(product.currency || 'INR'),
    productId: productId,
    productTitle: fullTitle,
    customerEmail: customerEmail,
    customerName: customerName
  };
}

/**
 * Verifies Razorpay Checkout signature + fetches live payment from Razorpay API
 * + ensures idempotency + grants Entitlement + dispatches free email PDF delivery.
 */
function nbHandleVerifyPayment(token, payload) {
  var userRow = token ? nbAuthenticateRequest(token) : null;
  var razorpayOrderId = nbSanitizeString(payload.razorpay_order_id || payload.razorpayOrderId || '', 120);
  var razorpayPaymentId = nbSanitizeString(payload.razorpay_payment_id || payload.razorpayPaymentId || '', 120);
  var razorpaySignature = nbSanitizeString(payload.razorpay_signature || payload.razorpaySignature || '', 200);
  var guestEmailInput = nbSanitizeEmail(payload.customerEmail || payload.email || '');

  if (!razorpayOrderId || !razorpayPaymentId) {
    throw new Error('Missing Razorpay order ID or payment ID.');
  }

  var orderRow = nbFindRow('Orders', function(r) {
    return String(r.razorpay_order_id) === razorpayOrderId;
  });
  if (!orderRow) throw new Error('Order record not found.');

  var orderEmail = String(orderRow.user_email || '').toLowerCase();
  if (userRow && orderEmail !== String(userRow.email).toLowerCase()) {
    throw new Error('Order does not belong to the authenticated account.');
  }
  if (!userRow && guestEmailInput && orderEmail !== guestEmailInput) {
    throw new Error('Order email mismatch.');
  }

  var effectiveUser = userRow || {
    user_id: String(orderRow.user_id || 'GUEST'),
    email: orderEmail,
    display_name: orderEmail.split('@')[0]
  };

  // Idempotent return if already paid & fulfilled
  if (String(orderRow.status) === 'paid') {
    var existingGuestToken = nbCreateSignedToken({
      purpose: 'guest_download',
      email: orderEmail,
      uid: effectiveUser.user_id,
      productId: String(orderRow.product_id),
      orderId: String(orderRow.order_id)
    }, 72 * 60);
    return {
      verified: true,
      idempotent: true,
      orderId: String(orderRow.order_id),
      paymentId: String(orderRow.payment_id || razorpayPaymentId),
      productId: String(orderRow.product_id),
      productTitle: String(orderRow.product_title),
      amountInr: nbToNumber(orderRow.amount, 0),
      customerEmail: orderEmail,
      guestDownloadToken: existingGuestToken
    };
  }

  var expectedAmountInr = nbToNumber(orderRow.amount, 0);

  // Free coupon completion
  if (expectedAmountInr === 0 && razorpayOrderId.indexOf('order_free_') === 0) {
    return nbFinalizePaidOrder(orderRow, effectiveUser, {
      paymentId: razorpayPaymentId,
      signature: 'free_coupon',
      method: '100% Coupon',
      amountPaise: 0,
      amountInr: 0,
      currency: String(orderRow.currency || 'INR'),
      gatewayMode: 'free_coupon',
      verifiedVia: 'coupon_server'
    });
  }

  // 1. Cryptographic HMAC-SHA256 verification
  var isSigValid = nbRazorpayVerifyCheckoutSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
  if (!isSigValid) {
    nbUpdateRowByIndex('Orders', orderRow._rowIndex, {
      status: 'failed',
      updated_at: nbNowIso()
    });
    nbLogAudit(orderEmail, userRow ? 'user' : 'guest', 'PAYMENT_SIGNATURE_FAILED', 'Order', orderRow.order_id, razorpayPaymentId);
    try {
      nbSendPaymentFailedEmail(orderEmail, effectiveUser.display_name, orderRow.product_title, orderRow.order_id, 'Signature verification failed');
    } catch (e) {}
    throw new Error('Payment signature verification failed. Please contact support if money was deducted.');
  }

  // 2. Cross-check directly with Razorpay Payments REST API
  var rzpPayment = nbRazorpayFetchPayment(razorpayPaymentId);
  var rzpStatus = String(rzpPayment.status || '');
  var paidPaise = nbToNumber(rzpPayment.amount, 0);
  var paidInr = Math.round(paidPaise / 100);
  var paidCurrency = String(rzpPayment.currency || 'INR');

  if (String(rzpPayment.order_id || '') !== razorpayOrderId) {
    throw new Error('Razorpay payment does not match the expected order ID.');
  }
  if (rzpStatus !== 'captured' && rzpStatus !== 'authorized') {
    if (rzpStatus === 'created') {
      try {
        nbSendPaymentPendingEmail(orderEmail, effectiveUser.display_name, orderRow.product_title, orderRow.order_id);
      } catch (e) {}
    }
    throw new Error('Payment status is "' + rzpStatus + '" and has not been captured yet.');
  }
  if (paidPaise < Math.round(expectedAmountInr * 100) || paidCurrency !== String(orderRow.currency || 'INR')) {
    throw new Error('Paid amount or currency mismatch detected.');
  }

  var rzpCfg = nbGetRazorpaySettings();
  return nbFinalizePaidOrder(orderRow, effectiveUser, {
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
    method: rzpPayment.method ? ('Razorpay (' + String(rzpPayment.method).toUpperCase() + ')') : 'Razorpay',
    amountPaise: paidPaise,
    amountInr: paidInr,
    currency: paidCurrency,
    gatewayMode: rzpCfg.mode,
    verifiedVia: 'checkout_signature_and_api',
    rawMeta: {
      bank: rzpPayment.bank || '',
      wallet: rzpPayment.wallet || '',
      vpa: rzpPayment.vpa || '',
      email: rzpPayment.email || ''
    }
  });
}

function nbFinalizePaidOrder(orderRow, userRow, paymentInfo) {
  var now = nbNowIso();
  var product = nbFindRow('Products', function(r) {
    return String(r.product_id) === String(orderRow.product_id);
  });
  var driveFileId = product ? String(product.drive_file_id || '').trim() : '';
  var hasFile = Boolean(driveFileId);

  // Prevent duplicate Payment row
  var existingPayment = nbFindRow('Payments', function(p) {
    return String(p.razorpay_payment_id) === String(paymentInfo.paymentId);
  });
  if (!existingPayment) {
    nbAppendRow('Payments', {
      payment_record_id: nbGenerateId('PAY'),
      order_id: orderRow.order_id,
      razorpay_order_id: orderRow.razorpay_order_id,
      razorpay_payment_id: paymentInfo.paymentId,
      razorpay_signature: paymentInfo.signature || '',
      user_email: orderRow.user_email,
      amount_paise: paymentInfo.amountPaise,
      amount_inr: paymentInfo.amountInr,
      currency: paymentInfo.currency || 'INR',
      method: paymentInfo.method || 'Razorpay',
      status: 'captured',
      gateway_mode: paymentInfo.gatewayMode || 'live',
      verified_via: paymentInfo.verifiedVia || 'api',
      raw_meta_json: JSON.stringify(paymentInfo.rawMeta || {}),
      created_at: now,
      updated_at: now
    });
  }

  // Update Order status
  nbUpdateRowByIndex('Orders', orderRow._rowIndex, {
    status: 'paid',
    delivery_status: hasFile ? 'delivered' : 'pending',
    payment_id: paymentInfo.paymentId,
    payment_method: paymentInfo.method || 'Razorpay',
    verified_by_server: true,
    updated_at: now
  });

  // Increment coupon used_count if applied
  if (orderRow.coupon_code) {
    var couponRow = nbFindRow('Coupons', function(c) {
      return String(c.code || '').toUpperCase() === String(orderRow.coupon_code).toUpperCase();
    });
    if (couponRow) {
      nbUpdateRowByIndex('Coupons', couponRow._rowIndex, {
        used_count: nbToNumber(couponRow.used_count, 0) + 1,
        updated_at: now
      });
    }
  }

  // Grant Entitlement idempotently
  var entitlement = nbGrantEntitlement(
    orderRow.user_id,
    orderRow.user_email,
    orderRow.product_id,
    orderRow.order_id,
    product ? nbToNumber(product.download_limit, NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT) : NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT
  );

  // Create signed 72-hour guest download token bound strictly to this buyer & product
  var guestDownloadToken = nbCreateSignedToken({
    purpose: 'guest_download',
    email: String(orderRow.user_email).toLowerCase(),
    uid: String(orderRow.user_id || 'GUEST'),
    productId: String(orderRow.product_id),
    orderId: String(orderRow.order_id)
  }, 72 * 60);

  // Dispatch Free Customer Confirmation + PDF Delivery Email & Admin Alert
  var emailResult = { sent: false, deliveryMode: 'library_link' };
  try {
    emailResult = nbSendOrderConfirmationEmail({
      toEmail: orderRow.user_email,
      toName: (userRow && userRow.display_name) || orderRow.user_email.split('@')[0],
      orderId: orderRow.order_id,
      paymentId: paymentInfo.paymentId,
      productTitle: orderRow.product_title,
      productId: orderRow.product_id,
      amountInr: paymentInfo.amountInr,
      purchasedAt: now,
      pdfReady: hasFile,
      driveFileId: driveFileId,
      fileName: product ? String(product.file_name || '') : '',
      guestDownloadToken: guestDownloadToken
    });
    nbSendAdminNewOrderEmail({
      orderId: orderRow.order_id,
      paymentId: paymentInfo.paymentId,
      customerEmail: orderRow.user_email,
      productTitle: orderRow.product_title,
      amountInr: paymentInfo.amountInr,
      method: paymentInfo.method
    });
  } catch (e) {
    Logger.log('Order confirmation email warning: ' + e);
  }

  nbLogAudit(orderRow.user_email, 'user', 'PAYMENT_VERIFIED', 'Order', orderRow.order_id, {
    paymentId: paymentInfo.paymentId,
    amountInr: paymentInfo.amountInr,
    entitlementId: entitlement.entitlement_id,
    emailSent: Boolean(emailResult && emailResult.sent),
    emailDeliveryMode: emailResult && emailResult.deliveryMode
  });

  return {
    verified: true,
    orderId: String(orderRow.order_id),
    paymentId: String(paymentInfo.paymentId),
    productId: String(orderRow.product_id),
    productTitle: String(orderRow.product_title),
    amountInr: paymentInfo.amountInr,
    paymentMethod: paymentInfo.method,
    entitlementId: String(entitlement.entitlement_id),
    fileStatus: hasFile ? 'ready' : 'file_pending',
    customerEmail: String(orderRow.user_email),
    emailDispatched: Boolean(emailResult && emailResult.sent),
    emailDeliveryMode: (emailResult && emailResult.deliveryMode) || 'library_link',
    guestDownloadToken: guestDownloadToken
  };
}
