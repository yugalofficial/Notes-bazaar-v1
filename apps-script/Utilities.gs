/**
 * NotesBazaar – Shared Utilities (Utilities.gs)
 */

function nbNowIso() {
  return new Date().toISOString();
}

function nbGenerateId(prefix) {
  var rand = Utilities.getUuid().replace(/-/g, '').substring(0, 10).toUpperCase();
  return (prefix || 'NB') + '-' + Date.now().toString(36).toUpperCase() + '-' + rand.substring(0, 6);
}

function nbJsonResponse(success, message, data, error) {
  var body = {
    success: Boolean(success),
    message: message || '',
    data: data !== undefined ? data : null,
    error: error !== undefined ? error : (success ? null : (message || 'Request failed'))
  };
  return ContentService
    .createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
}

function nbSanitizeString(val, maxLen) {
  if (val === null || val === undefined) return '';
  var str = String(val).replace(/[<>]/g, '').trim();
  if (maxLen && str.length > maxLen) {
    return str.substring(0, maxLen);
  }
  return str;
}

function nbSanitizeEmail(email) {
  var cleaned = nbSanitizeString(email, 160).toLowerCase();
  var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(cleaned) ? cleaned : '';
}

function nbParseJsonSafe(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch (e) {
    return fallback;
  }
}

function nbToBoolean(val) {
  if (typeof val === 'boolean') return val;
  var s = String(val || '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function nbToNumber(val, fallback) {
  var n = Number(val);
  return isNaN(n) ? (fallback || 0) : n;
}

function nbEscapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nbFormatInr(amount) {
  return '₹' + Math.round(nbToNumber(amount, 0)).toLocaleString('en-IN');
}

function nbResolveProductAlias(productId) {
  var id = String(productId || '').trim();
  if (id === 'prod_static_gk_2026' || id === 'static-gk-2026') {
    return 'NB-STATIC-GK-2026';
  }
  return id;
}

function nbBytesToHex(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0) b += 256;
    var h = b.toString(16);
    if (h.length === 1) h = '0' + h;
    hex.push(h);
  }
  return hex.join('');
}
