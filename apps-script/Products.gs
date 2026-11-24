/**
 * NotesBazaar – Products & Reviews Service (Products.gs)
 */

function nbSerializeProduct(row, includePrivateDriveId) {
  var hasDriveFile = Boolean(String(row.drive_file_id || '').trim());
  var fileStatus = hasDriveFile ? 'ready' : (String(row.file_status || '') || 'file_pending');
  var serialized = {
    id: String(row.product_id),
    title: String(row.title || ''),
    category: String(row.category || 'General'),
    examType: String(row.exam_type || 'General'),
    productType: String(row.product_type || 'Digital PDF'),
    price: nbToNumber(row.price, 0),
    originalPrice: nbToNumber(row.original_price, 0) || undefined,
    currency: String(row.currency || 'INR'),
    description: String(row.description || ''),
    pagesCount: String(row.pages_count || ''),
    updatedLabel: String(row.updated_label || ''),
    examSuitability: nbParseJsonSafe(row.exam_suitability_json, []),
    keyTopics: nbParseJsonSafe(row.key_topics_json, []),
    previewImages: nbParseJsonSafe(row.preview_images_json, []),
    fileName: String(row.file_name || ''),
    fileSizeLabel: String(row.file_size_label || ''),
    fileStatus: fileStatus,
    fileUrl: '', // Never expose raw private Drive links publicly; downloads go through authorized endpoint
    isEnabled: row.is_enabled === '' ? true : nbToBoolean(row.is_enabled),
    isBestseller: nbToBoolean(row.is_bestseller),
    isArchived: nbToBoolean(row.is_archived),
    downloadLimit: nbToNumber(row.download_limit, NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT),
    rating: nbToNumber(row.rating, 0),
    reviewsCount: nbToNumber(row.reviews_count, 0),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || '')
  };
  if (includePrivateDriveId) {
    serialized.driveFileId = String(row.drive_file_id || '');
  }
  return serialized;
}

function nbHandleGetProducts(payload) {
  var rows = nbReadAllRows('Products');
  var includeDisabled = Boolean(payload && payload.includeDisabled);
  var products = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    var isArchived = nbToBoolean(row.is_archived);
    var isEnabled = row.is_enabled === '' ? true : nbToBoolean(row.is_enabled);
    if (!includeDisabled && (isArchived || !isEnabled)) continue;
    products.push(nbSerializeProduct(row, false));
  }
  return { products: products };
}

function nbHandleGetProduct(payload) {
  var rawId = nbSanitizeString(payload.productId || payload.id || '', 120);
  if (!rawId) throw new Error('Product ID is required.');
  var resolvedId = nbResolveProductAlias(rawId);

  var row = nbFindRow('Products', function(r) {
    return String(r.product_id) === resolvedId || String(r.product_id) === rawId;
  });
  if (!row) throw new Error('Product not found.');

  var reviews = nbGetProductReviews(String(row.product_id));
  return {
    product: nbSerializeProduct(row, false),
    reviews: reviews
  };
}

function nbGetProductReviews(productId) {
  var resolvedId = nbResolveProductAlias(productId);
  var rows = nbReadAllRows('Reviews');
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r.product_id) === resolvedId && String(r.status || 'approved') !== 'hidden') {
      out.push({
        id: String(r.review_id),
        uid: String(r.user_id),
        userName: String(r.user_name || 'Aspirant'),
        userEmail: String(r.user_email || ''),
        productId: String(r.product_id),
        rating: nbToNumber(r.rating, 5),
        comment: String(r.comment || ''),
        verifiedPurchase: nbToBoolean(r.verified_purchase),
        createdAt: String(r.created_at || ''),
        updatedAt: String(r.updated_at || '')
      });
    }
  }
  out.sort(function(a, b) {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  return out;
}

function nbRecalculateProductRating(productId) {
  var reviews = nbGetProductReviews(productId);
  var count = reviews.length;
  var avg = 0;
  if (count > 0) {
    var sum = 0;
    for (var i = 0; i < count; i++) sum += reviews[i].rating;
    avg = Math.round((sum / count) * 10) / 10;
  }
  var prod = nbFindRow('Products', function(r) { return String(r.product_id) === productId; });
  if (prod) {
    nbUpdateRowByIndex('Products', prod._rowIndex, {
      rating: avg,
      reviews_count: count,
      updated_at: nbNowIso()
    });
  }
  return { rating: avg, reviewsCount: count };
}

function nbHandleSaveReview(token, payload) {
  var userRow = nbRequireAuth(token);
  var productId = nbResolveProductAlias(nbSanitizeString(payload.productId || '', 120));
  var rating = Math.max(1, Math.min(5, Math.round(nbToNumber(payload.rating, 5))));
  var comment = nbSanitizeString(payload.comment || '', 800);

  if (!productId) throw new Error('Product ID is required.');
  if (comment.length < 5) throw new Error('Please write at least 5 characters for your review.');

  var entitlement = nbFindRow('Entitlements', function(e) {
    return String(e.user_email).toLowerCase() === String(userRow.email).toLowerCase() &&
      String(e.product_id) === productId &&
      String(e.status) === 'active';
  });

  var existing = nbFindRow('Reviews', function(r) {
    return String(r.product_id) === productId &&
      String(r.user_email).toLowerCase() === String(userRow.email).toLowerCase();
  });

  var now = nbNowIso();
  var reviewId;
  if (existing) {
    reviewId = String(existing.review_id);
    nbUpdateRowByIndex('Reviews', existing._rowIndex, {
      rating: rating,
      comment: comment,
      verified_purchase: Boolean(entitlement),
      updated_at: now
    });
  } else {
    reviewId = nbGenerateId('REV');
    nbAppendRow('Reviews', {
      review_id: reviewId,
      product_id: productId,
      user_id: userRow.user_id,
      user_name: userRow.display_name || userRow.email.split('@')[0],
      user_email: userRow.email,
      rating: rating,
      comment: comment,
      verified_purchase: Boolean(entitlement),
      status: 'approved',
      created_at: now,
      updated_at: now
    });
  }

  var stats = nbRecalculateProductRating(productId);
  return {
    reviewId: reviewId,
    stats: stats,
    reviews: nbGetProductReviews(productId)
  };
}

function nbHandleDeleteReview(token, payload) {
  var userRow = nbRequireAuth(token);
  var reviewId = nbSanitizeString(payload.reviewId || '', 120);
  var row = nbFindRow('Reviews', function(r) { return String(r.review_id) === reviewId; });
  if (!row) throw new Error('Review not found.');

  var isAdmin = nbIsAdminEmail(userRow.email) || String(userRow.role) === 'admin';
  if (!isAdmin && String(row.user_email).toLowerCase() !== String(userRow.email).toLowerCase()) {
    throw new Error('You can only delete your own review.');
  }

  var productId = String(row.product_id);
  nbDeleteRowByIndex('Reviews', row._rowIndex);
  var stats = nbRecalculateProductRating(productId);
  return { deleted: true, stats: stats };
}
