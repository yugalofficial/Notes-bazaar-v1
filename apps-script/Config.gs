/**
 * NotesBazaar – Configuration, Sheet Styling Metadata & Script Properties (Config.gs)
 *
 * All sensitive credentials (Razorpay secrets, signing secrets, webhook secrets)
 * are stored exclusively in Apps Script PropertiesService (never hardcoded in source).
 */

var NB_CONFIG = {
  APP_NAME: 'NotesBazaar',
  TAGLINE: 'Your Success Partner',
  VERSION: '2.1.0',
  SPREADSHEET_NAME: 'NotesBazaar_Production_Database',
  DASHBOARD_TAB_NAME: 'Dashboard',
  PRIVATE_DRIVE_FOLDER_NAME: 'NotesBazaar_Private_Products',
  PRIVATE_SUBFOLDERS: [
    'NB-STATIC-GK-2026',
    'Catalog_PDFs',
    'Order_Receipts',
    'Database_Backups'
  ],
  SESSION_TTL_HOURS: 24 * 7, // 7 days
  TOKEN_TTL_MINUTES: 30,     // Email verification & password reset token lifetime
  DOWNLOAD_TOKEN_TTL_MINUTES: 15,
  DEFAULT_DOWNLOAD_LIMIT: 5,
  MAX_INLINE_PDF_BYTES: 18 * 1024 * 1024, // Safe Apps Script JSON/base64 ceiling (~18 MB raw)
  DEFAULT_FOUNDER_ADMINS: [
    'yugalofficial63@gmail.com',
    'yugalna28@gmail.com'
  ],
  PROP_KEYS: {
    SPREADSHEET_ID: 'NB_SPREADSHEET_ID',
    DRIVE_FOLDER_ID: 'NB_PRIVATE_DRIVE_FOLDER_ID',
    RAZORPAY_KEY_ID: 'RAZORPAY_KEY_ID',
    RAZORPAY_KEY_SECRET: 'RAZORPAY_KEY_SECRET',
    RAZORPAY_WEBHOOK_SECRET: 'RAZORPAY_WEBHOOK_SECRET',
    RAZORPAY_MODE: 'RAZORPAY_MODE', // 'live' or 'test'
    TOKEN_SIGNING_SECRET: 'NB_TOKEN_SIGNING_SECRET',
    FRONTEND_URL: 'NB_FRONTEND_URL',
    SUPPORT_EMAIL: 'NB_SUPPORT_EMAIL',
    ADMIN_NOTIFY_EMAIL: 'NB_ADMIN_NOTIFY_EMAIL',
    EMAIL_SENDER_NAME: 'NB_EMAIL_SENDER_NAME',
    INITIALIZED_AT: 'NB_INITIALIZED_AT',
    SCHEMA_VERSION: 'NB_SCHEMA_VERSION'
  }
};

/**
 * Visual theme & formatting metadata for all 16 Google Sheets tabs.
 * Tab colors group operational domains cleanly for quick admin navigation.
 */
var NB_SHEET_META = {
  Dashboard:      { color: '#D97706', headerBg: '#0F172A', domain: 'Executive KPIs' },
  Products:       { color: '#1D4ED8', headerBg: '#0F172A', domain: 'Catalog', currencyCols: ['price', 'original_price'], wideCols: ['title', 'description', 'exam_suitability_json', 'key_topics_json', 'preview_images_json'] },
  Categories:     { color: '#2563EB', headerBg: '#0F172A', domain: 'Catalog', wideCols: ['name', 'description'] },
  Orders:         { color: '#059669', headerBg: '#0F172A', domain: 'Commerce', currencyCols: ['subtotal', 'discount_amount', 'amount'], wideCols: ['product_title', 'user_email', 'refund_reason'] },
  Payments:       { color: '#047857', headerBg: '#0F172A', domain: 'Commerce', currencyCols: ['amount_inr'], wideCols: ['razorpay_signature', 'raw_meta_json', 'user_email'] },
  Entitlements:   { color: '#0D9488', headerBg: '#0F172A', domain: 'Delivery', wideCols: ['user_email'] },
  Downloads:      { color: '#0891B2', headerBg: '#0F172A', domain: 'Delivery', wideCols: ['product_title', 'user_email', 'drive_file_id'] },
  Users:          { color: '#4F46E5', headerBg: '#0F172A', domain: 'Accounts', wideCols: ['email', 'display_name', 'password_hash'] },
  Reviews:        { color: '#7C3AED', headerBg: '#0F172A', domain: 'Engagement', wideCols: ['comment', 'user_email'] },
  Coupons:        { color: '#DB2777', headerBg: '#0F172A', domain: 'Marketing', currencyCols: ['min_order_amount', 'max_discount'] },
  Campaigns:      { color: '#E11D48', headerBg: '#0F172A', domain: 'Marketing', currencyCols: ['offer_price'], wideCols: ['title', 'subtitle'] },
  SupportTickets: { color: '#EA580C', headerBg: '#0F172A', domain: 'Support', wideCols: ['subject', 'message', 'admin_reply', 'email'] },
  EmailLogs:      { color: '#64748B', headerBg: '#1E293B', domain: 'Logs', wideCols: ['subject', 'to_email', 'error_message'] },
  Admins:         { color: '#334155', headerBg: '#0F172A', domain: 'Security', wideCols: ['email'] },
  Settings:       { color: '#475569', headerBg: '#0F172A', domain: 'Configuration', wideCols: ['setting_key', 'setting_value'] },
  AuditLogs:      { color: '#1E293B', headerBg: '#0F172A', domain: 'Security', wideCols: ['details', 'actor_email'] }
};

function nbGetProps() {
  return PropertiesService.getScriptProperties();
}

function nbGetProp(key, defaultValue) {
  var val = nbGetProps().getProperty(key);
  return val !== null && val !== '' ? val : (defaultValue || '');
}

function nbSetProp(key, value) {
  if (value === null || value === undefined) return;
  nbGetProps().setProperty(key, String(value));
}

function nbEnsureSigningSecret() {
  var existing = nbGetProp(NB_CONFIG.PROP_KEYS.TOKEN_SIGNING_SECRET, '');
  if (existing && existing.length >= 32) {
    return existing;
  }
  var generated = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  nbSetProp(NB_CONFIG.PROP_KEYS.TOKEN_SIGNING_SECRET, generated);
  return generated;
}

function nbGetRazorpaySettings() {
  var keyId = nbGetProp(NB_CONFIG.PROP_KEYS.RAZORPAY_KEY_ID, '').trim();
  var keySecret = nbGetProp(NB_CONFIG.PROP_KEYS.RAZORPAY_KEY_SECRET, '').trim();
  var webhookSecret = nbGetProp(NB_CONFIG.PROP_KEYS.RAZORPAY_WEBHOOK_SECRET, '').trim();
  var modeProp = nbGetProp(NB_CONFIG.PROP_KEYS.RAZORPAY_MODE, '').trim().toLowerCase();
  var inferredMode = keyId.indexOf('rzp_live_') === 0 ? 'live' : 'test';
  var mode = modeProp === 'live' || modeProp === 'test' ? modeProp : inferredMode;
  return {
    keyId: keyId,
    keySecret: keySecret,
    webhookSecret: webhookSecret,
    mode: mode,
    isConfigured: Boolean(keyId && keySecret)
  };
}

function nbGetFrontendUrl() {
  return nbGetProp(NB_CONFIG.PROP_KEYS.FRONTEND_URL, 'https://yugalofficial.github.io/Notes-bazaar-v1').replace(/\/+$/, '');
}

function nbGetSupportEmail() {
  var fallback = '';
  try {
    fallback = Session.getEffectiveUser().getEmail() || 'support@notesbazaar.co';
  } catch (e) {
    fallback = 'support@notesbazaar.co';
  }
  return nbGetProp(NB_CONFIG.PROP_KEYS.SUPPORT_EMAIL, fallback);
}

function nbGetAdminNotifyEmail() {
  return nbGetProp(NB_CONFIG.PROP_KEYS.ADMIN_NOTIFY_EMAIL, nbGetSupportEmail());
}

/**
 * Audits Script Properties without ever exposing secret values.
 */
function nbGetConfigurationChecklist() {
  var rzp = nbGetRazorpaySettings();
  return {
    spreadsheetLinked: Boolean(nbGetProp(NB_CONFIG.PROP_KEYS.SPREADSHEET_ID, '')),
    privateDriveLinked: Boolean(nbGetProp(NB_CONFIG.PROP_KEYS.DRIVE_FOLDER_ID, '')),
    signingSecretReady: nbGetProp(NB_CONFIG.PROP_KEYS.TOKEN_SIGNING_SECRET, '').length >= 32,
    razorpayKeyIdSet: Boolean(rzp.keyId),
    razorpayKeySecretSet: Boolean(rzp.keySecret),
    razorpayWebhookSecretSet: Boolean(rzp.webhookSecret),
    razorpayMode: rzp.mode,
    frontendUrl: nbGetFrontendUrl(),
    supportEmail: nbGetSupportEmail(),
    initializedAt: nbGetProp(NB_CONFIG.PROP_KEYS.INITIALIZED_AT, '')
  };
}
