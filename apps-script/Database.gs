/**
 * NotesBazaar – Professional Google Sheets Database & One-Click Initialization (Database.gs)
 *
 * Creates and maintains a complete, production-ready 16-tab Google Spreadsheet:
 *   Tab 1:  Dashboard (Live Executive KPIs, Order Status Summary & Quick Infrastructure Links)
 *   Tabs 2–16: Users, Products, Categories, Orders, Payments, Entitlements, Downloads,
 *              Reviews, Coupons, Campaigns, EmailLogs, SupportTickets, Admins, Settings, AuditLogs
 *
 * Features enabled automatically & idempotently on every run:
 * - Private Google Drive root folder (`NotesBazaar_Private_Products`) + organized subfolders
 * - Color-coded domain tabs, frozen header rows, auto-filters, alternating row banding
 * - Tailored column widths & INR currency formatting (`₹#,##0.00`)
 * - Dropdown data validations on all status/enum columns
 * - Conditional formatting pills (green/amber/red) for operational statuses
 * - Starter categories, flagship product (`NB-STATIC-GK-2026`), full 5-note catalog (`file_pending`),
 *   starter coupon (`WELCOME10`), default settings, and founder admin access records
 */

var NB_SCHEMA = {
  Users: [
    'user_id', 'email', 'display_name', 'password_hash', 'role', 'status',
    'email_verified', 'verification_token', 'verification_expires_at',
    'reset_token', 'reset_expires_at', 'membership_type', 'membership_expiry',
    'referral_code', 'phone', 'created_at', 'updated_at', 'last_login_at'
  ],
  Products: [
    'product_id', 'title', 'category', 'exam_type', 'product_type', 'price',
    'original_price', 'currency', 'description', 'pages_count', 'updated_label',
    'exam_suitability_json', 'key_topics_json', 'preview_images_json',
    'drive_file_id', 'file_name', 'file_size_label', 'file_status',
    'is_enabled', 'is_bestseller', 'is_archived', 'download_limit',
    'rating', 'reviews_count', 'created_at', 'updated_at'
  ],
  Categories: [
    'category_id', 'name', 'slug', 'exam_type', 'description', 'is_active', 'sort_order', 'created_at'
  ],
  Orders: [
    'order_id', 'razorpay_order_id', 'user_id', 'user_email', 'product_id', 'product_title',
    'subtotal', 'discount_amount', 'amount', 'currency', 'coupon_code',
    'status', 'delivery_status', 'payment_id', 'payment_method', 'provider',
    'verified_by_server', 'refund_id', 'refund_reason', 'created_at', 'updated_at'
  ],
  Payments: [
    'payment_record_id', 'order_id', 'razorpay_order_id', 'razorpay_payment_id',
    'razorpay_signature', 'user_email', 'amount_paise', 'amount_inr', 'currency',
    'method', 'status', 'gateway_mode', 'verified_via', 'raw_meta_json',
    'created_at', 'updated_at'
  ],
  Entitlements: [
    'entitlement_id', 'user_id', 'user_email', 'product_id', 'order_id',
    'status', 'download_count', 'download_limit', 'granted_at', 'last_downloaded_at', 'revoked_at'
  ],
  Downloads: [
    'download_id', 'entitlement_id', 'user_id', 'user_email', 'product_id',
    'product_title', 'order_id', 'drive_file_id', 'delivery_method', 'downloaded_at'
  ],
  Reviews: [
    'review_id', 'product_id', 'user_id', 'user_name', 'user_email',
    'rating', 'comment', 'verified_purchase', 'status', 'created_at', 'updated_at'
  ],
  Coupons: [
    'coupon_id', 'code', 'discount_type', 'discount_value', 'min_order_amount',
    'max_discount', 'applicable_product_id', 'usage_limit', 'used_count',
    'expires_at', 'is_active', 'created_at', 'updated_at'
  ],
  Campaigns: [
    'campaign_id', 'title', 'subtitle', 'product_id', 'offer_price',
    'coupon_code', 'starts_at', 'expires_at', 'is_active', 'created_at'
  ],
  EmailLogs: [
    'email_log_id', 'template_key', 'to_email', 'subject', 'status',
    'order_id', 'error_message', 'sent_at'
  ],
  SupportTickets: [
    'ticket_id', 'user_id', 'name', 'email', 'category', 'order_id',
    'subject', 'message', 'status', 'admin_reply', 'created_at', 'updated_at'
  ],
  Admins: [
    'admin_id', 'user_id', 'email', 'role_level', 'is_active', 'granted_by', 'created_at'
  ],
  Settings: [
    'setting_key', 'setting_value', 'is_public', 'updated_at', 'updated_by'
  ],
  AuditLogs: [
    'log_id', 'actor_email', 'actor_role', 'action', 'entity_type', 'entity_id', 'details', 'created_at'
  ]
};

var NB_SHEET_CACHE = null;

/**
 * Returns the bound/configured production Google Spreadsheet, creating it once if absent.
 */
function nbGetSpreadsheet() {
  if (NB_SHEET_CACHE) return NB_SHEET_CACHE;
  var props = nbGetProps();
  var ssId = props.getProperty(NB_CONFIG.PROP_KEYS.SPREADSHEET_ID);
  if (ssId) {
    try {
      NB_SHEET_CACHE = SpreadsheetApp.openById(ssId);
      return NB_SHEET_CACHE;
    } catch (e) {
      Logger.log('Configured spreadsheet ID could not be opened; checking active container or creating fresh: ' + e);
    }
  }

  // If this script is container-bound to a spreadsheet, reuse it cleanly
  try {
    var activeSs = SpreadsheetApp.getActiveSpreadsheet();
    if (activeSs) {
      props.setProperty(NB_CONFIG.PROP_KEYS.SPREADSHEET_ID, activeSs.getId());
      NB_SHEET_CACHE = activeSs;
      return activeSs;
    }
  } catch (e) {}

  var ss = SpreadsheetApp.create(NB_CONFIG.SPREADSHEET_NAME);
  props.setProperty(NB_CONFIG.PROP_KEYS.SPREADSHEET_ID, ss.getId());
  NB_SHEET_CACHE = ss;
  return ss;
}

/**
 * Ensures the private Google Drive root folder and operational subfolders exist
 * with strict PRIVATE sharing (never public links).
 */
function nbEnsurePrivateDriveFolder() {
  var props = nbGetProps();
  var folderId = props.getProperty(NB_CONFIG.PROP_KEYS.DRIVE_FOLDER_ID);
  var folder = null;

  if (folderId) {
    try {
      var existing = DriveApp.getFolderById(folderId);
      if (existing && !existing.isTrashed()) {
        folder = existing;
      }
    } catch (e) {}
  }

  if (!folder) {
    var iter = DriveApp.getFoldersByName(NB_CONFIG.PRIVATE_DRIVE_FOLDER_NAME);
    if (iter.hasNext()) {
      folder = iter.next();
    } else {
      folder = DriveApp.createFolder(NB_CONFIG.PRIVATE_DRIVE_FOLDER_NAME);
    }
  }

  try {
    folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {}

  // Ensure standard private subfolders exist
  var subfolders = NB_CONFIG.PRIVATE_SUBFOLDERS || [];
  for (var i = 0; i < subfolders.length; i++) {
    try {
      var subIter = folder.getFoldersByName(subfolders[i]);
      var subFolder = subIter.hasNext() ? subIter.next() : folder.createFolder(subfolders[i]);
      subFolder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    } catch (e) {}
  }

  props.setProperty(NB_CONFIG.PROP_KEYS.DRIVE_FOLDER_ID, folder.getId());
  return folder;
}

/**
 * Creates or upgrades an operational data sheet tab without ever destroying existing rows.
 */
function nbEnsureSheetTab(ss, tabName, headers) {
  var sheet = ss.getSheetByName(tabName);
  var created = false;
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    created = true;
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    var lastCol = Math.max(sheet.getLastColumn(), 1);
    var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    for (var i = 0; i < headers.length; i++) {
      if (existingHeaders.indexOf(headers[i]) === -1) {
        var nextCol = sheet.getLastColumn() + 1;
        sheet.getRange(1, nextCol).setValue(headers[i]);
      }
    }
  }

  nbFormatOperationalSheet(sheet, tabName, headers);
  return { sheet: sheet, created: created };
}

/**
 * Applies professional executive styling, frozen rows/columns, column widths,
 * currency formatting, zebra banding, and auto-filters idempotently.
 */
function nbFormatOperationalSheet(sheet, tabName, headers) {
  var meta = NB_SHEET_META[tabName] || { color: '#334155', headerBg: '#0F172A' };
  var colCount = Math.max(sheet.getLastColumn(), headers.length);

  try { sheet.setTabColor(meta.color); } catch (e) {}

  // Style header row
  var headerRange = sheet.getRange(1, 1, 1, colCount);
  headerRange
    .setFontFamily('Arial')
    .setFontWeight('bold')
    .setFontSize(10)
    .setBackground(meta.headerBg || '#0F172A')
    .setFontColor('#FFFFFF')
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left')
    .setWrap(true);
  sheet.setRowHeight(1, 34);
  sheet.setFrozenRows(1);
  if (colCount >= 2) {
    sheet.setFrozenColumns(1);
  }

  // Read live header row to match exact column indices
  var actualHeaders = sheet.getRange(1, 1, 1, colCount).getValues()[0];
  var currencyCols = meta.currencyCols || [];
  var wideCols = meta.wideCols || [];

  for (var c = 1; c <= actualHeaders.length; c++) {
    var colName = String(actualHeaders[c - 1] || '');
    var width = 145;
    if (wideCols.indexOf(colName) !== -1) {
      width = 260;
    } else if (colName.indexOf('_json') !== -1) {
      width = 240;
    } else if (colName.indexOf('_at') !== -1 || colName.indexOf('expiry') !== -1) {
      width = 175;
    } else if (colName.indexOf('is_') === 0 || colName === 'rating' || colName === 'currency') {
      width = 105;
    } else if (colName.indexOf('email') !== -1) {
      width = 215;
    }
    try { sheet.setColumnWidth(c, width); } catch (e) {}

    // Apply INR currency formatting on monetary columns
    if (currencyCols.indexOf(colName) !== -1) {
      try {
        sheet.getRange(2, c, Math.max(sheet.getMaxRows() - 1, 100), 1).setNumberFormat('₹#,##0.00');
      } catch (e) {}
    }
  }

  // Apply clean zebra row banding once (never duplicate)
  try {
    if (sheet.getBandings().length === 0) {
      var bandRows = Math.min(Math.max(sheet.getMaxRows(), 200), 1000);
      var banding = sheet.getRange(1, 1, bandRows, colCount).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
      banding.setHeaderRowColor(meta.headerBg || '#0F172A');
      banding.setFirstRowColor('#FFFFFF');
      banding.setSecondRowColor('#F8FAFC');
    }
  } catch (e) {}

  // Ensure header filter is active
  try {
    if (!sheet.getFilter()) {
      sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 2), colCount).createFilter();
    }
  } catch (e) {}
}

/**
 * Applies dropdown Data Validations and Green/Amber/Red Conditional Formatting
 * across all operational sheets idempotently.
 */
function nbApplyValidationsAndStatusFormatting(ss) {
  var validationSpecs = [
    { tab: 'Users',          col: 'role',            values: ['user', 'admin'] },
    { tab: 'Users',          col: 'status',          values: ['active', 'suspended'] },
    { tab: 'Users',          col: 'membership_type', values: ['none', 'pro', 'vip'] },
    { tab: 'Products',       col: 'exam_type',       values: ['SSC', 'UPSC', 'Banking', 'Railways', 'State PSC', 'Defence', 'Other'] },
    { tab: 'Products',       col: 'file_status',     values: ['ready', 'file_pending'] },
    { tab: 'Orders',         col: 'status',          values: ['pending', 'paid', 'failed', 'refunded'] },
    { tab: 'Orders',         col: 'delivery_status', values: ['pending', 'delivered', 'failed', 'revoked'] },
    { tab: 'Payments',       col: 'status',          values: ['created', 'authorized', 'captured', 'failed', 'refunded'] },
    { tab: 'Payments',       col: 'gateway_mode',    values: ['test', 'live'] },
    { tab: 'Entitlements',   col: 'status',          values: ['active', 'revoked', 'expired'] },
    { tab: 'Reviews',        col: 'status',          values: ['published', 'pending', 'hidden'] },
    { tab: 'Coupons',        col: 'discount_type',   values: ['percent', 'flat'] },
    { tab: 'EmailLogs',      col: 'status',          values: ['sent', 'failed', 'skipped_quota'] },
    { tab: 'SupportTickets', col: 'status',          values: ['open', 'in_progress', 'resolved'] }
  ];

  var positiveTokens = ['paid', 'ready', 'active', 'delivered', 'captured', 'published', 'resolved', 'sent'];
  var warningTokens = ['pending', 'file_pending', 'in_progress', 'authorized', 'open', 'created', 'skipped_quota'];
  var negativeTokens = ['failed', 'refunded', 'revoked', 'suspended', 'hidden', 'expired'];

  var rulesByTab = {};

  for (var i = 0; i < validationSpecs.length; i++) {
    var spec = validationSpecs[i];
    var sheet = ss.getSheetByName(spec.tab);
    if (!sheet) continue;

    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var colIdx = headers.indexOf(spec.col) + 1;
    if (colIdx <= 0) continue;

    var range = sheet.getRange(2, colIdx, 999, 1);
    try {
      var dvRule = SpreadsheetApp.newDataValidation()
        .requireValueInList(spec.values, true)
        .setAllowInvalid(true)
        .build();
      range.setDataValidation(dvRule);
    } catch (e) {}

    if (!rulesByTab[spec.tab]) rulesByTab[spec.tab] = [];

    // Status conditional formatting rules
    for (var v = 0; v < spec.values.length; v++) {
      var val = spec.values[v];
      var bg = null;
      var fg = null;
      if (positiveTokens.indexOf(val) !== -1) {
        bg = '#DCFCE7'; fg = '#166534';
      } else if (warningTokens.indexOf(val) !== -1) {
        bg = '#FEF3C7'; fg = '#92400E';
      } else if (negativeTokens.indexOf(val) !== -1) {
        bg = '#FEE2E2'; fg = '#991B1B';
      }
      if (bg && fg) {
        try {
          rulesByTab[spec.tab].push(
            SpreadsheetApp.newConditionalFormatRule()
              .whenTextEqualTo(val)
              .setBackground(bg)
              .setFontColor(fg)
              .setBold(true)
              .setRanges([range])
              .build()
          );
        } catch (e) {}
      }
    }
  }

  var tabKeys = Object.keys(rulesByTab);
  for (var t = 0; t < tabKeys.length; t++) {
    var targetSheet = ss.getSheetByName(tabKeys[t]);
    if (targetSheet && rulesByTab[tabKeys[t]].length > 0) {
      try {
        targetSheet.clearConditionalFormatRules();
        targetSheet.setConditionalFormatRules(rulesByTab[tabKeys[t]]);
      } catch (e) {}
    }
  }
}

/**
 * Builds or refreshes Tab 1 (`Dashboard`) with live Google Sheets KPI formulas,
 * order breakdown metrics, and direct infrastructure links.
 */
function nbBuildExecutiveDashboardTab(ss, folder) {
  var tabName = NB_CONFIG.DASHBOARD_TAB_NAME || 'Dashboard';
  var dash = ss.getSheetByName(tabName);
  if (!dash) {
    dash = ss.insertSheet(tabName, 0);
  } else {
    dash.clear();
  }

  try {
    dash.setTabColor('#D97706');
    dash.setHiddenGridlines(true);
    ss.setActiveSheet(dash);
    ss.moveActiveSheet(1);
  } catch (e) {}

  // Column widths for balanced executive card grid
  var colWidths = [24, 210, 150, 24, 210, 150, 24, 210, 150, 24];
  for (var c = 0; c < colWidths.length; c++) {
    try { dash.setColumnWidth(c + 1, colWidths[c]); } catch (e) {}
  }

  // Hero Title Banner
  dash.getRange('B2:I3').merge()
    .setValue('NOTESBAZAAR — PRODUCTION COMMERCE & OPERATIONS CONTROL CENTER')
    .setBackground('#0F172A')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontSize(14)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('left');
  dash.setRowHeight(2, 28);
  dash.setRowHeight(3, 24);

  dash.getRange('B4:I4').merge()
    .setValue('Live Google Sheets Database · Zero-Firebase Architecture · Auto-Synced with Razorpay & Private Google Drive')
    .setBackground('#1E293B')
    .setFontColor('#CBD5E1')
    .setFontSize(10)
    .setVerticalAlignment('middle');
  dash.setRowHeight(4, 26);

  // Section 1: Live KPI Cards (3x4 grid using real Google Sheets formulas)
  dash.getRange('B6:I6').merge()
    .setValue('LIVE STOREFRONT & REVENUE METRICS (AUTO-CALCULATED)')
    .setFontWeight('bold')
    .setFontSize(10)
    .setFontColor('#0F172A')
    .setBackground('#E2E8F0')
    .setVerticalAlignment('middle');
  dash.setRowHeight(6, 26);

  var kpiCards = [
    // Row 8-9
    { r: 8,  c: 2, label: 'Total Verified Revenue (INR)', formula: '=SUMIF(Orders!L2:L,"paid",Orders!I2:I)', fmt: '₹#,##0.00', accent: '#059669' },
    { r: 8,  c: 5, label: 'Paid Orders',                  formula: '=COUNTIF(Orders!L2:L,"paid")',            fmt: '#,##0',     accent: '#1D4ED8' },
    { r: 8,  c: 8, label: 'Registered Customers',         formula: '=COUNTA(Users!A2:A)',                     fmt: '#,##0',     accent: '#4F46E5' },
    // Row 11-12
    { r: 11, c: 2, label: 'Active Study Packs',           formula: '=COUNTIF(Products!S2:S,TRUE)',            fmt: '#,##0',     accent: '#2563EB' },
    { r: 11, c: 5, label: 'Products Awaiting PDF Upload', formula: '=COUNTIF(Products!R2:R,"file_pending")',  fmt: '#,##0',     accent: '#D97706' },
    { r: 11, c: 8, label: 'Verified PDF Downloads',       formula: '=COUNTA(Downloads!A2:A)',                 fmt: '#,##0',     accent: '#0891B2' },
    // Row 14-15
    { r: 14, c: 2, label: 'Active Customer Entitlements', formula: '=COUNTIF(Entitlements!F2:F,"active")',    fmt: '#,##0',     accent: '#0D9488' },
    { r: 14, c: 5, label: 'Open Support Tickets',         formula: '=COUNTIF(SupportTickets!I2:I,"open")+COUNTIF(SupportTickets!I2:I,"in_progress")', fmt: '#,##0', accent: '#EA580C' },
    { r: 14, c: 8, label: 'Average Verified Rating',      formula: '=IFERROR(AVERAGE(Reviews!F2:F),0)',       fmt: '0.00',      accent: '#7C3AED' },
    // Row 17-18
    { r: 17, c: 2, label: 'Pending Razorpay Orders',      formula: '=COUNTIF(Orders!L2:L,"pending")',         fmt: '#,##0',     accent: '#B45309' },
    { r: 17, c: 5, label: 'Active Discount Coupons',      formula: '=COUNTIF(Coupons!K2:K,TRUE)',             fmt: '#,##0',     accent: '#DB2777' },
    { r: 17, c: 8, label: 'Automated Emails Sent',        formula: '=COUNTIF(EmailLogs!E2:E,"sent")',         fmt: '#,##0',     accent: '#334155' }
  ];

  for (var k = 0; k < kpiCards.length; k++) {
    var card = kpiCards[k];
    var labelCell = dash.getRange(card.r, card.c, 1, 2).merge();
    labelCell
      .setValue(card.label)
      .setBackground('#F8FAFC')
      .setFontColor('#475569')
      .setFontWeight('bold')
      .setFontSize(9)
      .setBorder(true, true, false, true, false, false, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    var valCell = dash.getRange(card.r + 1, card.c, 1, 2).merge();
    valCell
      .setFormula(card.formula)
      .setNumberFormat(card.fmt)
      .setBackground('#FFFFFF')
      .setFontColor(card.accent)
      .setFontWeight('bold')
      .setFontSize(18)
      .setVerticalAlignment('middle')
      .setBorder(false, true, true, true, false, false, '#CBD5E1', SpreadsheetApp.BorderStyle.SOLID);

    dash.setRowHeight(card.r, 22);
    dash.setRowHeight(card.r + 1, 36);
  }

  // Section 2: Order Pipeline Summary Table
  dash.getRange('B20:E20').merge()
    .setValue('ORDER PIPELINE BREAKDOWN')
    .setFontWeight('bold')
    .setFontSize(10)
    .setBackground('#0F172A')
    .setFontColor('#FFFFFF');
  dash.getRange('B21:C21').setValues([['Order Status', 'Order Count']])
    .setFontWeight('bold').setBackground('#F1F5F9');
  dash.getRange('E21').setValue('Amount (INR)').setFontWeight('bold').setBackground('#F1F5F9');

  var pipelineRows = [
    ['paid',     '=COUNTIF(Orders!L2:L,"paid")',     '=SUMIF(Orders!L2:L,"paid",Orders!I2:I)'],
    ['pending',  '=COUNTIF(Orders!L2:L,"pending")',  '=SUMIF(Orders!L2:L,"pending",Orders!I2:I)'],
    ['failed',   '=COUNTIF(Orders!L2:L,"failed")',   '=SUMIF(Orders!L2:L,"failed",Orders!I2:I)'],
    ['refunded', '=COUNTIF(Orders!L2:L,"refunded")', '=SUMIF(Orders!L2:L,"refunded",Orders!I2:I)']
  ];
  for (var p = 0; p < pipelineRows.length; p++) {
    var rowIdx = 22 + p;
    dash.getRange(rowIdx, 2).setValue(pipelineRows[p][0]).setFontWeight('bold');
    dash.getRange(rowIdx, 3).setFormula(pipelineRows[p][1]).setNumberFormat('#,##0');
    dash.getRange(rowIdx, 5).setFormula(pipelineRows[p][2]).setNumberFormat('₹#,##0.00');
  }
  dash.getRange('B21:E25').setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);

  // Section 3: Infrastructure & Configuration Snapshot
  var rzp = nbGetRazorpaySettings();
  dash.getRange('G20:I20').merge()
    .setValue('SYSTEM INFRASTRUCTURE STATUS')
    .setFontWeight('bold')
    .setFontSize(10)
    .setBackground('#0F172A')
    .setFontColor('#FFFFFF');

  var infraRows = [
    ['Spreadsheet ID',      ss.getId()],
    ['Private Drive Folder', folder ? folder.getUrl() : 'Not Initialized'],
    ['Razorpay Status',     rzp.isConfigured ? ('Configured (' + rzp.mode.toUpperCase() + ')') : 'Pending Script Properties'],
    ['Schema Version',      NB_CONFIG.VERSION + ' (16 Tabs)'],
    ['Last Initialized',    nbNowIso()]
  ];
  for (var ir = 0; ir < infraRows.length; ir++) {
    var iRow = 21 + ir;
    dash.getRange(iRow, 7).setValue(infraRows[ir][0]).setFontWeight('bold').setBackground('#F8FAFC');
    dash.getRange(iRow, 8, 1, 2).merge().setValue(infraRows[ir][1]).setBackground('#FFFFFF').setWrap(true);
  }
  dash.getRange('G21:I25').setBorder(true, true, true, true, true, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);
}

/**
 * Generic Sheet ORM helpers (Lock-protected for concurrent writes).
 */
function nbReadAllRows(tabName) {
  var ss = nbGetSpreadsheet();
  var sheet = ss.getSheetByName(tabName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  var results = [];
  for (var r = 1; r < values.length; r++) {
    var rowObj = { _rowIndex: r + 1 };
    var hasValue = false;
    for (var c = 0; c < headers.length; c++) {
      var key = String(headers[c] || '').trim();
      if (!key) continue;
      rowObj[key] = values[r][c];
      if (values[r][c] !== '' && values[r][c] !== null && values[r][c] !== undefined) {
        hasValue = true;
      }
    }
    if (hasValue) results.push(rowObj);
  }
  return results;
}

function nbFindRow(tabName, predicateFn) {
  var rows = nbReadAllRows(tabName);
  for (var i = 0; i < rows.length; i++) {
    if (predicateFn(rows[i])) return rows[i];
  }
  return null;
}

function nbAppendRow(tabName, dataObj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = nbGetSpreadsheet();
    var sheet = ss.getSheetByName(tabName);
    if (!sheet) {
      nbEnsureSheetTab(ss, tabName, NB_SCHEMA[tabName] || Object.keys(dataObj));
      sheet = ss.getSheetByName(tabName);
    }
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var rowValues = headers.map(function(h) {
      var val = dataObj[h];
      return val === undefined || val === null ? '' : val;
    });
    sheet.appendRow(rowValues);
    return Object.assign({ _rowIndex: sheet.getLastRow() }, dataObj);
  } finally {
    lock.releaseLock();
  }
}

function nbUpdateRowByIndex(tabName, rowIndex, patchObj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = nbGetSpreadsheet();
    var sheet = ss.getSheetByName(tabName);
    if (!sheet) throw new Error('Sheet not found: ' + tabName);
    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var currentRow = sheet.getRange(rowIndex, 1, 1, lastCol).getValues()[0];
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (Object.prototype.hasOwnProperty.call(patchObj, key) && patchObj[key] !== undefined) {
        currentRow[c] = patchObj[key] === null ? '' : patchObj[key];
      }
    }
    sheet.getRange(rowIndex, 1, 1, lastCol).setValues([currentRow]);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function nbDeleteRowByIndex(tabName, rowIndex) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = nbGetSpreadsheet();
    var sheet = ss.getSheetByName(tabName);
    if (!sheet) return false;
    sheet.deleteRow(rowIndex);
    return true;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Core idempotent one-click initialization engine called by initializeNotesBazaar().
 * Safe to run repeatedly — never creates duplicate tabs, products, coupons, or settings.
 */
function nbRunFullInitialization() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = nbGetSpreadsheet();
    var folder = nbEnsurePrivateDriveFolder();
    nbEnsureSigningSecret();

    var tabsSummary = [];
    var tabNames = Object.keys(NB_SCHEMA);
    for (var i = 0; i < tabNames.length; i++) {
      var name = tabNames[i];
      var res = nbEnsureSheetTab(ss, name, NB_SCHEMA[name]);
      tabsSummary.push({ name: name, created: res.created });
    }

    // Build Executive KPI Dashboard Tab as Tab #1
    nbBuildExecutiveDashboardTab(ss, folder);

    // Remove default empty Sheet1 if operational tabs exist
    var defaultSheet = ss.getSheetByName('Sheet1');
    if (defaultSheet && ss.getSheets().length > 1) {
      try { ss.deleteSheet(defaultSheet); } catch (e) {}
    }

    // Apply dropdown validations & green/amber/red status formatting
    nbApplyValidationsAndStatusFormatting(ss);

    // Seed starter operational data idempotently
    nbSeedDefaultCategories();
    nbSeedDefaultCatalogProducts(folder);
    nbSeedDefaultCoupons();
    nbSeedDefaultSettings();
    nbSeedDefaultFounderAdmins();

    var initializedAt = nbNowIso();
    nbSetProp(NB_CONFIG.PROP_KEYS.INITIALIZED_AT, initializedAt);
    nbSetProp(NB_CONFIG.PROP_KEYS.SCHEMA_VERSION, NB_CONFIG.VERSION);

    nbLogAudit('system', 'system', 'INITIALIZE_BACKEND', 'System', ss.getId(), {
      totalTabs: tabNames.length + 1,
      driveFolderId: folder.getId(),
      schemaVersion: NB_CONFIG.VERSION
    });

    var report = {
      initializedAt: initializedAt,
      schemaVersion: NB_CONFIG.VERSION,
      spreadsheetId: ss.getId(),
      spreadsheetUrl: ss.getUrl(),
      privateDriveFolderId: folder.getId(),
      privateDriveFolderUrl: folder.getUrl(),
      totalTabs: tabNames.length + 1,
      dashboardTab: NB_CONFIG.DASHBOARD_TAB_NAME,
      tabsVerified: [NB_CONFIG.DASHBOARD_TAB_NAME].concat(tabNames),
      tabsSummary: tabsSummary,
      defaultProductId: 'NB-STATIC-GK-2026'
    };
    Logger.log('NotesBazaar Initialized:\n' + JSON.stringify(report, null, 2));
    return report;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Re-applies professional formatting, Dashboard formulas, validations, and tab colors
 * without touching any existing customer, order, or product rows.
 */
function nbReformatAllSheets() {
  var ss = nbGetSpreadsheet();
  var folder = nbEnsurePrivateDriveFolder();
  var tabNames = Object.keys(NB_SCHEMA);
  for (var i = 0; i < tabNames.length; i++) {
    var sheet = ss.getSheetByName(tabNames[i]);
    if (sheet) {
      nbFormatOperationalSheet(sheet, tabNames[i], NB_SCHEMA[tabNames[i]]);
    }
  }
  nbBuildExecutiveDashboardTab(ss, folder);
  nbApplyValidationsAndStatusFormatting(ss);
  return {
    formattedAt: nbNowIso(),
    spreadsheetUrl: ss.getUrl(),
    totalTabsFormatted: tabNames.length + 1
  };
}

function nbSeedDefaultCategories() {
  var existing = nbReadAllRows('Categories');
  var existingSlugs = existing.map(function(r) { return String(r.slug); });
  var defaults = [
    { id: 'CAT-STATIC-GK', name: 'Static GK & General Awareness', slug: 'static-gk', exam: 'SSC', order: 1 },
    { id: 'CAT-QUANT', name: 'Quantitative Aptitude', slug: 'quantitative-aptitude', exam: 'SSC', order: 2 },
    { id: 'CAT-HISTORY', name: 'History & Polity', slug: 'history-polity', exam: 'UPSC', order: 3 },
    { id: 'CAT-REASONING', name: 'Reasoning & Economy', slug: 'reasoning-economy', exam: 'Banking', order: 4 },
    { id: 'CAT-SCIENCE', name: 'General Science', slug: 'general-science', exam: 'Railways', order: 5 }
  ];
  for (var i = 0; i < defaults.length; i++) {
    var d = defaults[i];
    if (existingSlugs.indexOf(d.slug) === -1) {
      nbAppendRow('Categories', {
        category_id: d.id,
        name: d.name,
        slug: d.slug,
        exam_type: d.exam,
        description: d.name + ' digital exam study material',
        is_active: true,
        sort_order: d.order,
        created_at: nbNowIso()
      });
    }
  }
}

/**
 * Seeds the flagship NotesBazaar Static GK 2026 product plus the core 4 exam study packs
 * idempotently. All seeded products start as `file_status: 'file_pending'` with an empty
 * `drive_file_id` until the administrator uploads the real PDF via Admin Panel.
 */
function nbSeedDefaultCatalogProducts(rootFolder) {
  var existingRows = nbReadAllRows('Products');
  var existingIds = existingRows.map(function(r) { return String(r.product_id); });
  var now = nbNowIso();

  var catalog = [
    {
      product_id: 'NB-STATIC-GK-2026',
      title: 'NotesBazaar – Static GK 2026',
      category: 'Static GK & General Awareness',
      exam_type: 'SSC',
      product_type: 'Digital PDF',
      price: 99,
      original_price: 699,
      description: 'Comprehensive 170+ pages exam-oriented Static GK digital PDF notes covering Nobel Prizes & major awards, national parks, tiger reserves, rivers, dams, Indian classical & folk dances, art & culture, important days, sports cups & trophies, superlatives, and key government facts for SSC, Railways, Banking, State PSC, and government exams.',
      pages_count: '170+ Pages',
      updated_label: 'Updated up to December 2025',
      exam_suitability: ['SSC CGL / CHSL / MTS / CPO', 'Railways RRB NTPC / Group D', 'Banking IBPS / SBI / RBI', 'State PSC & Defence Exams'],
      key_topics: [
        '170+ comprehensive exam-ready pages',
        'Nobel Prizes & major national/international awards',
        'National parks, tiger reserves & wildlife sanctuaries',
        'Rivers, dams, multipurpose projects & waterfalls',
        'Indian classical and folk dances',
        'Indian art, heritage sites & culture',
        'India and World superlatives',
        'Important national/international days and themes',
        'Sports terminology, cups and trophies',
        'Major ports, airports and power plants',
        'Government schemes and key appointments'
      ],
      file_name: 'NotesBazaar_Static_GK_2026.pdf',
      is_bestseller: true
    },
    {
      product_id: 'prod_ssc_math_01',
      title: 'Complete SSC Mathematics Topper Notes',
      category: 'Quantitative Aptitude',
      exam_type: 'SSC',
      product_type: 'Digital PDF',
      price: 299,
      original_price: 999,
      description: 'Structured Arithmetic and Advance Maths revision notes with proven shortcut methods, geometry diagrams, trigonometry identities, and exam-tested formula sheets.',
      pages_count: '210+ Pages',
      updated_label: '2026 Exam Edition',
      exam_suitability: ['SSC CGL Tier 1 & 2', 'SSC CHSL', 'SSC CPO', 'CDS'],
      key_topics: [
        'Algebra & Reciprocal Identities Shortcuts',
        'Geometry Theorems with Visual Diagrams',
        'Trigonometry Maxima & Minima Charts',
        'Ratio, Percentage & Profit-Loss Multipliers',
        'Time, Speed, Distance & Boat Problems'
      ],
      file_name: 'NotesBazaar_SSC_Mathematics.pdf',
      is_bestseller: true
    },
    {
      product_id: 'prod_upsc_hist_02',
      title: 'UPSC GS Paper 1: Modern Indian History (1757–1947)',
      category: 'History & Polity',
      exam_type: 'UPSC',
      product_type: 'Digital PDF',
      price: 499,
      original_price: 1499,
      description: 'Chronological timeline charts, Governor-Generals matrix, freedom struggle milestones, constitutional acts, and concise Prelims + Mains revision pointers.',
      pages_count: '240+ Pages',
      updated_label: 'Prelims + Mains Ready',
      exam_suitability: ['UPSC CSE Prelims & Mains', 'State PSC', 'CAPF AC'],
      key_topics: [
        'Constitutional Acts (1773 – 1947)',
        'Socio-Religious Reform Movements Matrix',
        'Gandhian Mass Movements Flowcharts',
        'Parallel Governments & Revolutionary Phase',
        'Important Congress Sessions & Newspapers'
      ],
      file_name: 'NotesBazaar_Modern_History_UPSC.pdf',
      is_bestseller: true
    },
    {
      product_id: 'prod_bank_reason_03',
      title: 'Banking & Insurance Reasoning & Puzzles Mastery',
      category: 'Reasoning & Economy',
      exam_type: 'Banking',
      product_type: 'Digital PDF',
      price: 349,
      original_price: 899,
      description: 'Step-by-step decoding methods for seating arrangements, circular and floor puzzles, syllogism rules, machine input-output, and RBI monetary policy notes.',
      pages_count: '150+ Pages',
      updated_label: 'IBPS & SBI Mains Edition',
      exam_suitability: ['IBPS PO / Clerk', 'SBI PO / Clerk', 'RBI Assistant', 'LIC AAO'],
      key_topics: [
        'Syllogism "Only a Few" Rules',
        'Circular, Linear & Floor-Flat Puzzles',
        'Machine Input-Output & Coded Inequality',
        'RBI Monetary Policy & Basel III Notes'
      ],
      file_name: 'NotesBazaar_Banking_Reasoning.pdf',
      is_bestseller: false
    },
    {
      product_id: 'prod_railway_gs_04',
      title: 'Railways RRB NTPC General Science & Tech Capsule',
      category: 'General Science',
      exam_type: 'Railways',
      product_type: 'Digital PDF',
      price: 199,
      original_price: 599,
      description: 'High-yield Physics, Chemistry, and Biology revision summary covering SI units, optics, alloys, ores, human biology, vitamins, diseases, and ISRO missions.',
      pages_count: '140+ Pages',
      updated_label: 'RRB NTPC & Group D Edition',
      exam_suitability: ['RRB NTPC CBT 1 & 2', 'RRB Group D', 'RRB ALP'],
      key_topics: [
        'Physics Optics, Electricity & SI Units',
        'Chemistry Alloys, Ores & pH Scale',
        'Human Biology, Vitamins & Diseases',
        'ISRO Missions & Defence Technology'
      ],
      file_name: 'NotesBazaar_Railways_General_Science.pdf',
      is_bestseller: false
    }
  ];

  for (var i = 0; i < catalog.length; i++) {
    var item = catalog[i];
    if (existingIds.indexOf(item.product_id) !== -1) continue;

    // Ensure dedicated private subfolder exists for flagship product
    if (item.product_id === 'NB-STATIC-GK-2026' && rootFolder) {
      try {
        var subIter = rootFolder.getFoldersByName('NB-STATIC-GK-2026');
        if (!subIter.hasNext()) {
          rootFolder.createFolder('NB-STATIC-GK-2026');
        }
      } catch (e) {}
    }

    nbAppendRow('Products', {
      product_id: item.product_id,
      title: item.title,
      category: item.category,
      exam_type: item.exam_type,
      product_type: item.product_type,
      price: item.price,
      original_price: item.original_price,
      currency: 'INR',
      description: item.description,
      pages_count: item.pages_count,
      updated_label: item.updated_label,
      exam_suitability_json: JSON.stringify(item.exam_suitability),
      key_topics_json: JSON.stringify(item.key_topics),
      preview_images_json: JSON.stringify([]),
      drive_file_id: '', // Admin attaches real Drive PDF via Admin Panel (never fabricated)
      file_name: item.file_name,
      file_size_label: 'Awaiting PDF upload',
      file_status: 'file_pending',
      is_enabled: true,
      is_bestseller: item.is_bestseller,
      is_archived: false,
      download_limit: NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT,
      rating: 0,
      reviews_count: 0,
      created_at: now,
      updated_at: now
    });
  }
}

function nbSeedDefaultCoupons() {
  var existing = nbReadAllRows('Coupons');
  var codes = existing.map(function(r) { return String(r.code).toUpperCase(); });
  if (codes.indexOf('WELCOME10') === -1) {
    var now = nbNowIso();
    nbAppendRow('Coupons', {
      coupon_id: 'CPN-WELCOME10',
      code: 'WELCOME10',
      discount_type: 'percent',
      discount_value: 10,
      min_order_amount: 99,
      max_discount: 100,
      applicable_product_id: 'ALL',
      usage_limit: 500,
      used_count: 0,
      expires_at: '',
      is_active: true,
      created_at: now,
      updated_at: now
    });
  }
}

function nbSeedDefaultSettings() {
  var existing = nbReadAllRows('Settings');
  var keys = existing.map(function(r) { return String(r.setting_key); });
  var defaults = [
    ['business_name', 'NotesBazaar', true],
    ['brand_tagline', 'Your Success Partner', true],
    ['hero_title', 'Exam-Ready Digital Notes Built for Faster Revision', true],
    ['hero_subtitle', 'Structured, concise, exam-oriented PDF study packs for SSC, Railways, Banking, and State PSC aspirants.', true],
    ['contact_email', nbGetSupportEmail(), true],
    ['website_url', nbGetFrontendUrl(), true],
    ['download_limit_default', String(NB_CONFIG.DEFAULT_DOWNLOAD_LIMIT), true],
    ['enable_razorpay', 'true', true],
    ['announcement_enabled', 'true', true],
    ['announcement_text', 'Static GK 2026 (170+ Pages) available at ₹99 introductory offer', true],
    ['email_sender_name', 'NotesBazaar Study Material', false]
  ];
  for (var i = 0; i < defaults.length; i++) {
    if (keys.indexOf(defaults[i][0]) === -1) {
      nbAppendRow('Settings', {
        setting_key: defaults[i][0],
        setting_value: defaults[i][1],
        is_public: defaults[i][2],
        updated_at: nbNowIso(),
        updated_by: 'system'
      });
    }
  }
}

function nbSeedDefaultFounderAdmins() {
  var existingAdmins = nbReadAllRows('Admins');
  var existingEmails = existingAdmins.map(function(r) { return String(r.email).toLowerCase(); });
  var deployerEmail = '';
  try {
    deployerEmail = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  } catch (e) {}

  var candidates = NB_CONFIG.DEFAULT_FOUNDER_ADMINS.slice();
  if (deployerEmail && candidates.indexOf(deployerEmail) === -1) {
    candidates.push(deployerEmail);
  }

  for (var i = 0; i < candidates.length; i++) {
    var email = candidates[i];
    if (existingEmails.indexOf(email) === -1) {
      nbAppendRow('Admins', {
        admin_id: nbGenerateId('ADM'),
        user_id: '',
        email: email,
        role_level: 'super_admin',
        is_active: true,
        granted_by: 'system_init',
        created_at: nbNowIso()
      });
    }
  }
}

function validateNotesBazaarSetup() {
  var ss = nbGetSpreadsheet();
  var missingTabs = [];
  var expectedTabs = [NB_CONFIG.DASHBOARD_TAB_NAME].concat(Object.keys(NB_SCHEMA));
  for (var i = 0; i < expectedTabs.length; i++) {
    if (!ss.getSheetByName(expectedTabs[i])) missingTabs.push(expectedTabs[i]);
  }
  var folder = nbEnsurePrivateDriveFolder();
  var rzp = nbGetRazorpaySettings();
  var flagship = nbFindRow('Products', function(r) { return String(r.product_id) === 'NB-STATIC-GK-2026'; });
  var remainingEmails = 0;
  try { remainingEmails = MailApp.getRemainingDailyQuota(); } catch (e) {}

  return {
    healthy: missingTabs.length === 0,
    schemaVersion: NB_CONFIG.VERSION,
    spreadsheetUrl: ss.getUrl(),
    privateDriveFolderUrl: folder.getUrl(),
    missingTabs: missingTabs,
    totalTabs: expectedTabs.length,
    razorpayConfigured: rzp.isConfigured,
    razorpayMode: rzp.mode,
    flagshipProductReady: Boolean(flagship),
    flagshipPdfAttached: Boolean(flagship && flagship.drive_file_id),
    mailRemainingDailyQuota: remainingEmails,
    configChecklist: nbGetConfigurationChecklist(),
    checkedAt: nbNowIso()
  };
}
