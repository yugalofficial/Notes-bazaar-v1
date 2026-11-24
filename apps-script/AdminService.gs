/**
 * NotesBazaar – Admin Management Service (AdminService.gs)
 * Products CRUD, Private Drive PDF Uploads, Orders/Refunds, Customers,
 * Coupons, Campaigns, Support Tickets, Settings, and Audit Logs.
 */

function nbHandleAdminGetProducts(token) {
  nbRequireAdmin(token);
  var rows = nbReadAllRows('Products');
  return {
    products: rows.map(function(r) { return nbSerializeProduct(r, true); })
  };
}

function nbHandleAdminSaveProduct(token, payload) {
  var admin = nbRequireAdmin(token);
  var productId = nbSanitizeString(payload.id || payload.productId || '', 120);
  var title = nbSanitizeString(payload.title || '', 180);
  if (!title) throw new Error('Product title is required.');

  var now = nbNowIso();
  var existing = productId
    ? nbFindRow('Products', function(r) { return String(r.product_id) === productId; })
    : null;

  var driveFileId = nbSanitizeString(payload.driveFileId !== undefined ? payload.driveFileId : (existing ? existing.drive_file_id : ''), 160);
  var fileStatus = driveFileId ? 'ready' : 'file_pending';

  var record = {
    product_id: existing ? String(existing.product_id) : (productId || nbGenerateId('NB')),
    title: title,
    category: nbSanitizeString(payload.category || 'General', 80),
    exam_type: nbSanitizeString(payload.examType || 'SSC', 40),
    product_type: nbSanitizeString(payload.productType || 'Digital PDF', 40),
    price: Math.max(0, Math.round(nbToNumber(payload.price, 99))),
    original_price: Math.max(0, Math.round(nbToNumber(payload.originalPrice, 0))),
    currency: nbSanitizeString(payload.currency || 'INR', 10),
    description: nbSanitizeString(payload.description || '', 3000),
    pages_count: nbSanitizeString(payload.pagesCount || '', 40),
    updated_label: nbSanitizeString(payload.updatedLabel || '', 80),
    exam_suitability_json: JSON.stringify(Array.isArray(payload.examSuitability) ? payload.examSuitability : []),
    key_topics_json: JSON.stringify(Array.isArray(payload.keyTopics) ? payload.keyTopics : []),
    preview_images_json: JSON.stringify(Array.isArray(payload.previewImages) ? payload.previewImages : []),
    drive_file_id: driveFileId,
    file_name: nbSanitizeString(payload.fileName || (existing ? existing.file_name : (title.replace(/[^a-zA-Z0-9_-]/g, '_') + '.pdf')), 160),
    file_size_label: nbSanitizeString(payload.fileSizeLabel || (existing ? existing.file_size_label : (driveFileId ? 'PDF Attached' : 'Awaiting PDF upload')), 60),
    file_status: fileStatus,
    is_enabled: payload.isEnabled !== undefined ? Boolean(payload.isEnabled) : true,
    is_bestseller: Boolean(payload.isBestseller),
    is_archived: Boolean(payload.isArchived),
    download_limit: Math.max(1, Math.round(nbToNumber(payload.downloadLimit, NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT))),
    rating: existing ? nbToNumber(existing.rating, 0) : 0,
    reviews_count: existing ? nbToNumber(existing.reviews_count, 0) : 0,
    created_at: existing ? String(existing.created_at) : now,
    updated_at: now
  };

  if (existing) {
    nbUpdateRowByIndex('Products', existing._rowIndex, record);
    nbLogAudit(admin.email, 'admin', 'PRODUCT_UPDATED', 'Product', record.product_id, title);
  } else {
    nbAppendRow('Products', record);
    nbLogAudit(admin.email, 'admin', 'PRODUCT_CREATED', 'Product', record.product_id, title);
  }

  return { product: nbSerializeProduct(record, true) };
}

function nbHandleAdminDeleteProduct(token, payload) {
  var admin = nbRequireAdmin(token);
  var productId = nbSanitizeString(payload.productId || payload.id || '', 120);
  var existing = nbFindRow('Products', function(r) { return String(r.product_id) === productId; });
  if (!existing) throw new Error('Product not found.');

  // Soft-archive if orders exist so customer history never breaks; hard delete if unused
  var hasOrders = nbFindRow('Orders', function(o) { return String(o.product_id) === productId; });
  if (hasOrders || !payload.hardDelete) {
    nbUpdateRowByIndex('Products', existing._rowIndex, {
      is_archived: true,
      is_enabled: false,
      updated_at: nbNowIso()
    });
    nbLogAudit(admin.email, 'admin', 'PRODUCT_ARCHIVED', 'Product', productId, existing.title);
    return { archived: true, productId: productId };
  }

  nbDeleteRowByIndex('Products', existing._rowIndex);
  nbLogAudit(admin.email, 'admin', 'PRODUCT_DELETED', 'Product', productId, existing.title);
  return { deleted: true, productId: productId };
}

/**
 * Uploads or replaces a product's private PDF inside NotesBazaar_Private_Products/<productId>/
 */
function nbHandleAdminUploadProduct(token, payload) {
  var admin = nbRequireAdmin(token);
  var productId = nbResolveProductAlias(nbSanitizeString(payload.productId || '', 120));
  var fileName = nbSanitizeString(payload.fileName || (productId + '.pdf'), 160);
  var base64Data = String(payload.base64Data || '');
  var mimeType = nbSanitizeString(payload.mimeType || 'application/pdf', 80);

  if (!productId) throw new Error('Product ID is required.');
  var product = nbFindRow('Products', function(r) { return String(r.product_id) === productId; });
  if (!product) throw new Error('Product not found.');

  // Option A: Bind existing private Drive File ID directly
  if (payload.driveFileId && !base64Data) {
    var existingFile = DriveApp.getFileById(String(payload.driveFileId).trim());
    var sizeMb = (existingFile.getSize() / (1024 * 1024)).toFixed(2) + ' MB';
    nbUpdateRowByIndex('Products', product._rowIndex, {
      drive_file_id: existingFile.getId(),
      file_name: existingFile.getName(),
      file_size_label: sizeMb,
      file_status: 'ready',
      updated_at: nbNowIso()
    });
    nbLogAudit(admin.email, 'admin', 'PRODUCT_DRIVE_FILE_LINKED', 'Product', productId, existingFile.getId());
    return {
      productId: productId,
      driveFileId: existingFile.getId(),
      fileName: existingFile.getName(),
      fileSizeLabel: sizeMb,
      fileStatus: 'ready'
    };
  }

  if (!base64Data) throw new Error('PDF file content (base64Data) or driveFileId is required.');

  // Strip data URI header if present
  var cleanBase64 = base64Data.indexOf(',') !== -1 ? base64Data.split(',')[1] : base64Data;
  var bytes = Utilities.base64Decode(cleanBase64);
  var blob = Utilities.newBlob(bytes, mimeType, fileName);

  var rootFolder = nbEnsurePrivateDriveFolder();
  var subIter = rootFolder.getFoldersByName(productId);
  var subFolder = subIter.hasNext() ? subIter.next() : rootFolder.createFolder(productId);
  try {
    subFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {}

  var createdFile = subFolder.createFile(blob);
  try {
    createdFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {}

  var sizeLabel = bytes.length >= 1024 * 1024
    ? (bytes.length / (1024 * 1024)).toFixed(2) + ' MB'
    : Math.max(1, Math.round(bytes.length / 1024)) + ' KB';

  nbUpdateRowByIndex('Products', product._rowIndex, {
    drive_file_id: createdFile.getId(),
    file_name: fileName,
    file_size_label: sizeLabel,
    file_status: 'ready',
    updated_at: nbNowIso()
  });

  nbLogAudit(admin.email, 'admin', 'PRODUCT_PDF_UPLOADED', 'Product', productId, {
    driveFileId: createdFile.getId(),
    fileName: fileName,
    sizeLabel: sizeLabel
  });

  return {
    productId: productId,
    driveFileId: createdFile.getId(),
    fileName: fileName,
    fileSizeLabel: sizeLabel,
    fileStatus: 'ready'
  };
}

function nbHandleAdminUpdateOrder(token, payload) {
  var admin = nbRequireAdmin(token);
  var orderId = nbSanitizeString(payload.orderId || '', 120);
  var actionType = nbSanitizeString(payload.operation || payload.status || '', 40);
  var reason = nbSanitizeString(payload.reason || '', 200);

  var orderRow = nbFindRow('Orders', function(r) { return String(r.order_id) === orderId; });
  if (!orderRow) throw new Error('Order not found.');

  var now = nbNowIso();
  if (actionType === 'refund' || actionType === 'refunded') {
    var refundId = nbGenerateId('RFND');
    if (orderRow.payment_id && String(orderRow.payment_id).indexOf('pay_') === 0) {
      var rzpCfg = nbGetRazorpaySettings();
      if (rzpCfg.isConfigured) {
        var rzpRefund = nbRazorpayInitiateRefund(orderRow.payment_id, nbToNumber(orderRow.amount, 0) * 100, reason);
        refundId = rzpRefund.id || refundId;
      }
    }
    nbUpdateRowByIndex('Orders', orderRow._rowIndex, {
      status: 'refunded',
      refund_id: refundId,
      refund_reason: reason || 'Admin initiated refund',
      updated_at: now
    });
    nbRevokeEntitlementByOrder(orderId);
    try {
      nbSendRefundStatusEmail(orderRow.user_email, orderRow.user_email.split('@')[0], orderRow.product_title, orderId, refundId, orderRow.amount, reason);
    } catch (e) {}
    nbLogAudit(admin.email, 'admin', 'ORDER_REFUNDED', 'Order', orderId, { refundId: refundId, reason: reason });
    return { updated: true, orderId: orderId, status: 'refunded', refundId: refundId };
  }

  if (actionType === 'reset_downloads') {
    var ent = nbFindRow('Entitlements', function(e) { return String(e.order_id) === orderId; });
    if (ent) {
      nbUpdateRowByIndex('Entitlements', ent._rowIndex, { download_count: 0 });
    }
    nbLogAudit(admin.email, 'admin', 'DOWNLOAD_LIMIT_RESET', 'Order', orderId, 'Reset to 0');
    return { updated: true, orderId: orderId, downloadsReset: true };
  }

  var patch = { updated_at: now };
  if (payload.status) patch.status = nbSanitizeString(payload.status, 30);
  if (payload.deliveryStatus) patch.delivery_status = nbSanitizeString(payload.deliveryStatus, 40);
  nbUpdateRowByIndex('Orders', orderRow._rowIndex, patch);
  nbLogAudit(admin.email, 'admin', 'ORDER_UPDATED', 'Order', orderId, patch);
  return { updated: true, orderId: orderId };
}

function nbHandleAdminGetCustomers(token) {
  nbRequireAdmin(token);
  var users = nbReadAllRows('Users').map(nbSerializeUser);
  return { customers: users };
}

function nbHandleAdminUpdateCustomer(token, payload) {
  var admin = nbRequireAdmin(token);
  var userId = nbSanitizeString(payload.userId || payload.uid || '', 120);
  var userRow = nbFindRow('Users', function(r) { return String(r.user_id) === userId; });
  if (!userRow) throw new Error('Customer not found.');

  var patch = { updated_at: nbNowIso() };
  if (payload.status === 'active' || payload.status === 'suspended') {
    patch.status = payload.status;
  }
  if (payload.role === 'user' || payload.role === 'admin') {
    patch.role = payload.role;
  }
  nbUpdateRowByIndex('Users', userRow._rowIndex, patch);

  if (payload.grantProductId) {
    nbGrantEntitlement(userRow.user_id, userRow.email, payload.grantProductId, 'ADMIN_GRANT_' + Date.now(), NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT);
  }

  nbLogAudit(admin.email, 'admin', 'CUSTOMER_UPDATED', 'User', userId, patch);
  return { updated: true, userId: userId };
}

function nbHandleAdminManageCoupon(token, payload) {
  var admin = nbRequireAdmin(token);
  var op = nbSanitizeString(payload.operation || 'save', 20);
  var code = nbSanitizeString(payload.code || '', 40).toUpperCase();
  if (!code) throw new Error('Coupon code is required.');

  var existing = nbFindRow('Coupons', function(c) { return String(c.code || '').toUpperCase() === code; });

  if (op === 'delete') {
    if (existing) {
      nbDeleteRowByIndex('Coupons', existing._rowIndex);
      nbLogAudit(admin.email, 'admin', 'COUPON_DELETED', 'Coupon', code, '');
    }
    return { deleted: true, code: code };
  }

  var now = nbNowIso();
  var rec = {
    coupon_id: existing ? existing.coupon_id : nbGenerateId('CPN'),
    code: code,
    discount_type: payload.discountType === 'fixed' ? 'fixed' : 'percent',
    discount_value: Math.max(0, nbToNumber(payload.discountValue, 10)),
    min_order_amount: Math.max(0, nbToNumber(payload.minOrderAmount, 0)),
    max_discount: Math.max(0, nbToNumber(payload.maxDiscount, 0)),
    applicable_product_id: nbSanitizeString(payload.applicableProductId || 'ALL', 120),
    usage_limit: Math.max(0, Math.round(nbToNumber(payload.usageLimit, 0))),
    used_count: existing ? nbToNumber(existing.used_count, 0) : 0,
    expires_at: nbSanitizeString(payload.expiresAt || '', 60),
    is_active: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    created_at: existing ? existing.created_at : now,
    updated_at: now
  };

  if (existing) {
    nbUpdateRowByIndex('Coupons', existing._rowIndex, rec);
  } else {
    nbAppendRow('Coupons', rec);
  }
  nbLogAudit(admin.email, 'admin', 'COUPON_SAVED', 'Coupon', code, rec);
  return { coupon: rec };
}

function nbHandleAdminManageCampaign(token, payload) {
  var admin = nbRequireAdmin(token);
  var op = nbSanitizeString(payload.operation || 'save', 20);
  var campaignId = nbSanitizeString(payload.id || payload.campaignId || '', 120);
  var existing = campaignId ? nbFindRow('Campaigns', function(c) { return String(c.campaign_id) === campaignId; }) : null;

  if (op === 'delete') {
    if (existing) nbDeleteRowByIndex('Campaigns', existing._rowIndex);
    return { deleted: true };
  }

  var now = nbNowIso();
  var rec = {
    campaign_id: existing ? existing.campaign_id : nbGenerateId('CMP'),
    title: nbSanitizeString(payload.title || 'Special Offer', 140),
    subtitle: nbSanitizeString(payload.subtitle || '', 240),
    product_id: nbSanitizeString(payload.productId || 'NB-STATIC-GK-2026', 120),
    offer_price: nbToNumber(payload.offerPrice, 99),
    coupon_code: nbSanitizeString(payload.couponCode || '', 40).toUpperCase(),
    starts_at: nbSanitizeString(payload.startsAt || now, 60),
    expires_at: nbSanitizeString(payload.expiresAt || '', 60),
    is_active: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    created_at: existing ? existing.created_at : now
  };
  if (existing) {
    nbUpdateRowByIndex('Campaigns', existing._rowIndex, rec);
  } else {
    nbAppendRow('Campaigns', rec);
  }
  nbLogAudit(admin.email, 'admin', 'CAMPAIGN_SAVED', 'Campaign', rec.campaign_id, rec.title);
  return { campaign: rec };
}

function nbHandleAdminReplyTicket(token, payload) {
  var admin = nbRequireAdmin(token);
  var ticketId = nbSanitizeString(payload.ticketId || '', 120);
  var reply = nbSanitizeString(payload.adminReply || payload.reply || '', 2000);
  var status = nbSanitizeString(payload.status || 'resolved', 30);

  var row = nbFindRow('SupportTickets', function(t) { return String(t.ticket_id) === ticketId; });
  if (!row) throw new Error('Support ticket not found.');

  nbUpdateRowByIndex('SupportTickets', row._rowIndex, {
    admin_reply: reply,
    status: status,
    updated_at: nbNowIso()
  });

  nbLogAudit(admin.email, 'admin', 'TICKET_REPLIED', 'SupportTicket', ticketId, status);
  return { updated: true, ticketId: ticketId, status: status };
}

function nbHandleGetPublicSettings() {
  var rows = nbReadAllRows('Settings');
  var settings = {};
  for (var i = 0; i < rows.length; i++) {
    if (nbToBoolean(rows[i].is_public)) {
      settings[String(rows[i].setting_key)] = rows[i].setting_value;
    }
  }
  var rzp = nbGetRazorpaySettings();
  settings.razorpay_key = rzp.keyId;
  settings.razorpay_mode = rzp.mode;
  settings.razorpay_configured = rzp.isConfigured;

  // Include active campaign if any
  var nowMs = Date.now();
  var activeCampaign = nbFindRow('Campaigns', function(c) {
    return nbToBoolean(c.is_active) && (!c.expires_at || new Date(c.expires_at).getTime() > nowMs);
  });
  if (activeCampaign) {
    settings.campaign_title = activeCampaign.title;
    settings.campaign_expires_at = activeCampaign.expires_at;
    settings.campaign_product_id = activeCampaign.product_id;
    settings.promo_code = activeCampaign.coupon_code;
  }
  return { settings: settings };
}

function nbHandleAdminSaveSettings(token, payload) {
  var admin = nbRequireAdmin(token);
  var updates = payload.settings || payload;
  var publicKeys = [
    'business_name', 'brand_tagline', 'hero_title', 'hero_subtitle',
    'contact_email', 'contact_phone', 'whatsapp_number', 'office_address',
    'website_url', 'download_limit_default', 'enable_razorpay',
    'announcement_enabled', 'announcement_text', 'campaign_title',
    'campaign_expires_at', 'campaign_product_id', 'promo_code', 'promo_discount_percent'
  ];

  // Never allow secrets to be written to the Settings sheet
  var blockedSecretKeys = ['razorpay_key_secret', 'razorpay_webhook_secret', 'token_signing_secret'];

  var existingRows = nbReadAllRows('Settings');
  var rowMap = {};
  for (var i = 0; i < existingRows.length; i++) {
    rowMap[String(existingRows[i].setting_key)] = existingRows[i];
  }

  var now = nbNowIso();
  var keys = Object.keys(updates || {});
  for (var k = 0; k < keys.length; k++) {
    var key = keys[k];
    if (blockedSecretKeys.indexOf(key.toLowerCase()) !== -1) continue;
    var val = String(updates[key] === undefined || updates[key] === null ? '' : updates[key]);
    var isPub = publicKeys.indexOf(key) !== -1;
    if (rowMap[key]) {
      nbUpdateRowByIndex('Settings', rowMap[key]._rowIndex, {
        setting_value: val,
        is_public: isPub,
        updated_at: now,
        updated_by: admin.email
      });
    } else {
      nbAppendRow('Settings', {
        setting_key: key,
        setting_value: val,
        is_public: isPub,
        updated_at: now,
        updated_by: admin.email
      });
    }
  }

  nbLogAudit(admin.email, 'admin', 'SETTINGS_UPDATED', 'Settings', 'main', keys.join(','));
  return nbHandleGetPublicSettings();
}
