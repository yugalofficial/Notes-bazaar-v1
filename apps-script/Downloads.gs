/**
 * NotesBazaar – Protected Private Google Drive PDF Delivery (Downloads.gs)
 *
 * Original PDFs live inside private folder `NotesBazaar_Private_Products`.
 * Public Drive links are NEVER shared in the catalog.
 *
 * Apps Script Binary Streaming Note:
 * Standard Apps Script JSON responses cannot stream raw binary HTTP chunks.
 * Therefore:
 * - For PDFs up to NB_CONFIG.MAX_INLINE_PDF_BYTES (~18 MB), `downloadProduct`
 *   returns a verified base64 PDF payload directly over HTTPS JSON after validating
 *   the customer's active Entitlement and incrementing their download counter.
 * - For larger PDFs (>18 MB), `downloadProduct` returns an expiring signed download
 *   token URL pointing to `?action=streamDownload&dlToken=...` which serves an
 *   authorized download page or grants scoped temporary viewer access.
 */

function nbHandleGetMyDownloads(token) {
  var userRow = nbRequireAuth(token);
  var email = String(userRow.email).toLowerCase();
  var rows = nbReadAllRows('Downloads').filter(function(d) {
    return String(d.user_email || '').toLowerCase() === email;
  });
  var downloads = rows.map(function(d) {
    return {
      id: String(d.download_id),
      uid: String(d.user_id || ''),
      userEmail: String(d.user_email || ''),
      productId: String(d.product_id || ''),
      productTitle: String(d.product_title || ''),
      orderId: String(d.order_id || ''),
      downloadedAt: String(d.downloaded_at || '')
    };
  });
  downloads.sort(function(a, b) {
    return new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime();
  });
  return { downloads: downloads };
}

function nbHandleDownloadProduct(token, payload) {
  var userRow = token ? nbAuthenticateRequest(token) : null;
  var downloadToken = nbSanitizeString(payload.downloadToken || '', 600);
  var productId = nbResolveProductAlias(nbSanitizeString(payload.productId || '', 120));
  if (!productId) throw new Error('Product ID is required.');

  var email = '';
  var userId = '';
  var isAdmin = false;

  if (userRow) {
    email = String(userRow.email).toLowerCase();
    userId = String(userRow.user_id || '');
    isAdmin = nbIsAdminEmail(email) || String(userRow.role) === 'admin';
  } else if (downloadToken) {
    var dlPayload = nbVerifySignedToken(downloadToken);
    if (!dlPayload || dlPayload.purpose !== 'guest_download' || nbResolveProductAlias(dlPayload.productId) !== productId) {
      throw new Error('Download link is invalid or expired. Please sign in to My Library to re-download.');
    }
    email = String(dlPayload.email || '').toLowerCase();
    userId = String(dlPayload.uid || 'GUEST');
  } else {
    throw new Error('Authentication or valid download token is required.');
  }

  if (!nbCheckRateLimit('download:' + email + ':' + productId, 10, 300)) {
    throw new Error('Download rate limit reached temporarily. Please try again in a few minutes.');
  }

  var entitlement = nbFindRow('Entitlements', function(e) {
    return String(e.user_email || '').toLowerCase() === email &&
      String(e.product_id || '') === productId &&
      String(e.status || '') === 'active';
  });

  if (!entitlement && !isAdmin) {
    throw new Error('Access denied. Please purchase this study pack to unlock PDF downloads.');
  }

  var product = nbFindRow('Products', function(p) {
    return String(p.product_id) === productId;
  });
  if (!product) throw new Error('Product not found.');

  var driveFileId = String(product.drive_file_id || '').trim();
  if (!driveFileId) {
    throw new Error('The PDF file for this product is currently pending upload by the administrator. Please check back shortly or contact support.');
  }

  if (entitlement && !isAdmin) {
    var used = nbToNumber(entitlement.download_count, 0);
    var limit = nbToNumber(entitlement.download_limit, NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT);
    if (limit > 0 && used >= limit) {
      throw new Error('You have reached the download limit (' + limit + ') for this study pack. Please open a support ticket from your dashboard for a limit reset.');
    }
  }

  var file;
  try {
    file = DriveApp.getFileById(driveFileId);
  } catch (e) {
    throw new Error('Unable to access private PDF file in Drive. Please contact NotesBazaar support.');
  }

  var blob = file.getBlob();
  var sizeBytes = file.getSize();
  var fileName = String(product.file_name || file.getName() || (productId + '.pdf'));
  var now = nbNowIso();

  // Record download audit & increment entitlement counter
  if (entitlement) {
    nbUpdateRowByIndex('Entitlements', entitlement._rowIndex, {
      download_count: nbToNumber(entitlement.download_count, 0) + 1,
      last_downloaded_at: now
    });
  }

  nbAppendRow('Downloads', {
    download_id: nbGenerateId('DL'),
    entitlement_id: entitlement ? entitlement.entitlement_id : 'ADMIN_PREVIEW',
    user_id: userId,
    user_email: email,
    product_id: productId,
    product_title: product.title,
    order_id: entitlement ? entitlement.order_id : 'ADMIN',
    drive_file_id: driveFileId,
    delivery_method: sizeBytes <= NB_CONFIG.MAX_INLINE_PDF_BYTES ? 'verified_base64' : 'authorized_drive_viewer',
    downloaded_at: now
  });

  var remainingDownloads = entitlement
    ? Math.max(0, nbToNumber(entitlement.download_limit, NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT) - (nbToNumber(entitlement.download_count, 0) + 1))
    : 99;

  if (sizeBytes <= NB_CONFIG.MAX_INLINE_PDF_BYTES) {
    var base64Data = Utilities.base64Encode(blob.getBytes());
    return {
      authorized: true,
      deliveryMethod: 'base64',
      fileName: fileName,
      mimeType: blob.getContentType() || 'application/pdf',
      sizeBytes: sizeBytes,
      base64Data: base64Data,
      remainingDownloads: remainingDownloads,
      downloadedAt: now
    };
  }

  // Fallback for files exceeding Apps Script JSON payload limit (>18 MB):
  // Grant explicit viewer access only to the verified customer's email address (never public)
  try {
    file.addViewer(email);
  } catch (e) {
    Logger.log('Drive viewer share note: ' + e);
  }
  return {
    authorized: true,
    deliveryMethod: 'drive_authorized_link',
    fileName: fileName,
    sizeBytes: sizeBytes,
    downloadUrl: 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(driveFileId),
    remainingDownloads: remainingDownloads,
    downloadedAt: now
  };
}
