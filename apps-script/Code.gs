/**
 * NotesBazaar – Google Apps Script Web App Entrypoint & One-Click Setup (Code.gs)
 *
 * RUN DIRECTLY FROM THE APPS SCRIPT EDITOR (or via the "NotesBazaar Admin" Sheet Menu):
 * 1. initializeNotesBazaar()    -> One-click idempotent creation of the 16-tab professional
 *                                  Google Sheet (Executive Dashboard + 15 operational tabs),
 *                                  private Google Drive folder hierarchy, starter catalog & settings.
 * 2. reformatNotesBazaarSheets()-> Re-applies executive styling, KPI formulas, filters, and
 *                                  status formatting without modifying any stored records.
 * 3. testNotesBazaarBackend()   -> Runs initialization + full health & quota verification.
 * 4. getNotesBazaarUrls()       -> Logs the exact Google Sheet & private Drive folder URLs.
 * 5. reconcilePendingOrders()   -> Attach to a 5-minute time-driven trigger to auto-reconcile
 *                                  interrupted UPI/Razorpay payments against Razorpay REST API.
 */

/**
 * One-click idempotent initializer for Google Sheets database & private Drive storage.
 * Safe to run repeatedly — never creates duplicate sheets, folders, or starter records.
 */
function initializeNotesBazaar() {
  return nbRunFullInitialization();
}

/**
 * Re-applies professional sheet styling, live Dashboard KPIs, dropdown validations,
 * and conditional formatting without modifying any customer or order rows.
 */
function reformatNotesBazaarSheets() {
  return nbReformatAllSheets();
}

/**
 * End-to-end backend self-test & health check.
 */
function testNotesBazaarBackend() {
  var init = initializeNotesBazaar();
  var validation = validateNotesBazaarSetup();
  var output = { initialization: init, validation: validation };
  Logger.log('NotesBazaar Backend Verification:\n' + JSON.stringify(output, null, 2));
  return output;
}

/**
 * Prints and returns the live Google Spreadsheet and Private Google Drive Folder URLs.
 */
function getNotesBazaarUrls() {
  var ss = nbGetSpreadsheet();
  var folder = nbEnsurePrivateDriveFolder();
  var urls = {
    spreadsheetUrl: ss.getUrl(),
    spreadsheetId: ss.getId(),
    privateDriveFolderUrl: folder.getUrl(),
    privateDriveFolderId: folder.getId()
  };
  Logger.log(JSON.stringify(urls, null, 2));
  return urls;
}

/**
 * Adds a custom "NotesBazaar Admin" toolbar menu when the spreadsheet is opened directly.
 */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('NotesBazaar Admin')
      .addItem('Initialize / Sync All 16 Sheets & Drive', 'nbMenuInitialize')
      .addItem('Refresh Executive Dashboard & Styling', 'nbMenuReformat')
      .addSeparator()
      .addItem('Validate Backend Health', 'nbMenuValidate')
      .addItem('Show Sheet & Private Drive URLs', 'nbMenuShowUrls')
      .addSeparator()
      .addItem('Reconcile Pending Razorpay Orders', 'nbMenuReconcileOrders')
      .addToUi();
  } catch (e) {}
}

function nbMenuInitialize() {
  var report = initializeNotesBazaar();
  SpreadsheetApp.getUi().alert(
    'NotesBazaar Initialized Successfully',
    'Verified ' + report.totalTabs + ' professional tabs (Dashboard + 15 operational tables).\n\n' +
    'Spreadsheet URL:\n' + report.spreadsheetUrl + '\n\n' +
    'Private Drive Folder:\n' + report.privateDriveFolderUrl,
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function nbMenuReformat() {
  var res = reformatNotesBazaarSheets();
  SpreadsheetApp.getUi().alert(
    'Formatting Refreshed',
    'Refreshed executive styling, KPI formulas, filters, and status validations across ' + res.totalTabsFormatted + ' tabs.',
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function nbMenuValidate() {
  var health = validateNotesBazaarSetup();
  SpreadsheetApp.getUi().alert(
    health.healthy ? 'NotesBazaar Backend Healthy' : 'Attention Needed',
    'Tabs Ready: ' + (health.totalTabs - health.missingTabs.length) + ' / ' + health.totalTabs + '\n' +
    'Razorpay Configured: ' + (health.razorpayConfigured ? 'YES (' + health.razorpayMode + ')' : 'NO (Set Script Properties)') + '\n' +
    'Flagship PDF Attached: ' + (health.flagshipPdfAttached ? 'YES' : 'file_pending') + '\n' +
    'MailApp Remaining Quota: ' + health.mailRemainingDailyQuota,
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function nbMenuShowUrls() {
  var urls = getNotesBazaarUrls();
  SpreadsheetApp.getUi().alert(
    'NotesBazaar Infrastructure URLs',
    'Google Spreadsheet:\n' + urls.spreadsheetUrl + '\n\nPrivate Drive Folder:\n' + urls.privateDriveFolderUrl,
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function nbMenuReconcileOrders() {
  var summary = reconcilePendingOrders();
  SpreadsheetApp.getUi().alert(
    'Razorpay Reconciliation Complete',
    JSON.stringify(summary, null, 2),
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

/**
 * Web App HTTP GET Handler (safe read-only actions only).
 */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = String(params.action || 'health');
  var token = String(params.token || '');

  var allowedGetActions = [
    'health',
    'getProducts',
    'getProduct',
    'getPublicSettings',
    'getReviews'
  ];
  if (allowedGetActions.indexOf(action) === -1) {
    return nbJsonResponse(false, 'Use HTTP POST for action: ' + action, null, 'METHOD_NOT_ALLOWED');
  }
  return nbDispatchApiRequest(action, token, params, '');
}

/**
 * Web App HTTP POST Handler (supports both text/plain and application/json bodies).
 */
function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var parsed = nbParseJsonSafe(rawBody, null);
    if (!parsed || typeof parsed !== 'object') {
      return nbJsonResponse(false, 'Invalid JSON request payload.', null, 'INVALID_JSON');
    }

    var action = String(parsed.action || (e && e.parameter && e.parameter.action) || '');
    var token = String(parsed.token || '');
    var payload = parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : parsed;

    if (!action) {
      return nbJsonResponse(false, 'Missing API action.', null, 'MISSING_ACTION');
    }

    return nbDispatchApiRequest(action, token, payload, rawBody);
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    return nbJsonResponse(false, msg, null, msg);
  }
}
