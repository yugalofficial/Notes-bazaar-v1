/**
 * NotesBazaar – Entitlements & Customer Library Service (Entitlements.gs)
 */

function nbGrantEntitlement(userId, userEmail, productId, orderId, downloadLimit) {
  var email = nbSanitizeEmail(userEmail);
  var resolvedProductId = nbResolveProductAlias(productId);
  var existing = nbFindRow('Entitlements', function(e) {
    return String(e.user_email || '').toLowerCase() === email &&
      String(e.product_id || '') === resolvedProductId &&
      String(e.status || '') === 'active';
  });
  if (existing) {
    return existing;
  }

  var now = nbNowIso();
  return nbAppendRow('Entitlements', {
    entitlement_id: nbGenerateId('ENT'),
    user_id: userId || '',
    user_email: email,
    product_id: resolvedProductId,
    order_id: orderId || '',
    status: 'active',
    download_count: 0,
    download_limit: nbToNumber(downloadLimit, NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT),
    granted_at: now,
    last_downloaded_at: '',
    revoked_at: ''
  });
}

function nbRevokeEntitlementByOrder(orderId) {
  var ent = nbFindRow('Entitlements', function(e) {
    return String(e.order_id || '') === String(orderId) && String(e.status) === 'active';
  });
  if (ent) {
    nbUpdateRowByIndex('Entitlements', ent._rowIndex, {
      status: 'revoked',
      revoked_at: nbNowIso()
    });
  }
}

function nbHandleGetMyLibrary(token) {
  var userRow = nbRequireAuth(token);
  var email = String(userRow.email).toLowerCase();
  var entitlements = nbReadAllRows('Entitlements').filter(function(e) {
    return String(e.user_email || '').toLowerCase() === email && String(e.status || '') === 'active';
  });
  var products = nbReadAllRows('Products');
  var prodMap = {};
  for (var i = 0; i < products.length; i++) {
    prodMap[String(products[i].product_id)] = products[i];
  }

  var library = [];
  for (var j = 0; j < entitlements.length; j++) {
    var ent = entitlements[j];
    var prodRow = prodMap[String(ent.product_id)];
    if (!prodRow) continue;
    var serializedProd = nbSerializeProduct(prodRow, false);
    library.push({
      entitlementId: String(ent.entitlement_id),
      orderId: String(ent.order_id || ''),
      grantedAt: String(ent.granted_at || ''),
      downloadCount: nbToNumber(ent.download_count, 0),
      downloadLimit: nbToNumber(ent.download_limit, serializedProd.downloadLimit || NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT),
      lastDownloadedAt: String(ent.last_downloaded_at || ''),
      product: serializedProd
    });
  }

  library.sort(function(a, b) {
    return new Date(b.grantedAt).getTime() - new Date(a.grantedAt).getTime();
  });

  return { library: library };
}
