/**
 * NotesBazaar – Centralized API Router (ApiRouter.gs)
 *
 * Consistent JSON response contract:
 * { success: boolean, message: string, data: any, error: string | null }
 */

function nbDispatchApiRequest(action, token, payload, rawBody) {
  var p = payload || {};
  try {
    switch (action) {
      case 'initialize':
        return nbJsonResponse(true, 'NotesBazaar backend initialized successfully.', initializeNotesBazaar(), null);

      case 'health':
        return nbJsonResponse(true, 'NotesBazaar backend is online.', validateNotesBazaarSetup(), null);

      case 'getProducts':
        return nbJsonResponse(true, 'Products loaded.', nbHandleGetProducts(p), null);

      case 'getProduct':
        return nbJsonResponse(true, 'Product loaded.', nbHandleGetProduct(p), null);

      case 'getPublicSettings':
        return nbJsonResponse(true, 'Public settings loaded.', nbHandleGetPublicSettings(), null);

      case 'getReviews':
        return nbJsonResponse(true, 'Reviews loaded.', { reviews: nbGetProductReviews(p.productId || '') }, null);

      case 'register':
        return nbJsonResponse(true, 'Account created successfully.', nbHandleRegister(p), null);

      case 'login':
        return nbJsonResponse(true, 'Signed in successfully.', nbHandleLogin(p), null);

      case 'logout':
        return nbJsonResponse(true, 'Signed out successfully.', nbHandleLogout(token), null);

      case 'getMe': {
        var me = nbRequireAuth(token);
        return nbJsonResponse(true, 'Session verified.', { user: nbSerializeUser(me) }, null);
      }

      case 'verifyEmail':
        return nbJsonResponse(true, 'Email verified successfully.', nbHandleVerifyEmail(p), null);

      case 'requestPasswordReset':
        return nbJsonResponse(true, 'Password reset request processed.', nbHandleRequestPasswordReset(p), null);

      case 'resetPassword':
        return nbJsonResponse(true, 'Password updated successfully.', nbHandleResetPassword(p), null);

      case 'updateProfile':
        return nbJsonResponse(true, 'Profile updated successfully.', nbHandleUpdateProfile(token, p), null);

      case 'validateCoupon':
        return nbJsonResponse(true, 'Coupon applied.', nbHandleValidateCoupon(p), null);

      case 'createOrder':
        return nbJsonResponse(true, 'Order initiated.', nbHandleCreateOrder(token, p), null);

      case 'verifyPayment':
        return nbJsonResponse(true, 'Payment verified and access unlocked.', nbHandleVerifyPayment(token, p), null);

      case 'reconcilePayment':
        return nbJsonResponse(true, 'Order reconciliation checked.', nbHandleReconcilePayment(token, p), null);

      case 'webhook':
        return nbJsonResponse(true, 'Webhook processed.', nbHandleRazorpayWebhook(p.rawBody || rawBody || '', p.signature || ''), null);

      case 'getMyLibrary':
        return nbJsonResponse(true, 'Library loaded.', nbHandleGetMyLibrary(token), null);

      case 'getMyOrders':
        return nbJsonResponse(true, 'Orders loaded.', nbHandleGetMyOrders(token), null);

      case 'getMyDownloads':
        return nbJsonResponse(true, 'Downloads loaded.', nbHandleGetMyDownloads(token), null);

      case 'getMyTickets':
        return nbJsonResponse(true, 'Support tickets loaded.', nbHandleGetMyTickets(token), null);

      case 'downloadProduct':
        return nbJsonResponse(true, 'Download authorized.', nbHandleDownloadProduct(token, p), null);

      case 'createSupportTicket':
        return nbJsonResponse(true, 'Support ticket submitted.', nbHandleCreateSupportTicket(token, p), null);

      case 'saveReview':
        return nbJsonResponse(true, 'Review saved.', nbHandleSaveReview(token, p), null);

      case 'deleteReview':
        return nbJsonResponse(true, 'Review deleted.', nbHandleDeleteReview(token, p), null);

      // Admin Endpoints
      case 'getAdminDashboard':
        return nbJsonResponse(true, 'Admin dashboard loaded.', nbHandleGetAdminDashboard(token), null);

      case 'adminGetProducts':
        return nbJsonResponse(true, 'Admin products loaded.', nbHandleAdminGetProducts(token), null);

      case 'adminSaveProduct':
        return nbJsonResponse(true, 'Product saved.', nbHandleAdminSaveProduct(token, p), null);

      case 'adminDeleteProduct':
        return nbJsonResponse(true, 'Product updated.', nbHandleAdminDeleteProduct(token, p), null);

      case 'adminUploadProduct':
        return nbJsonResponse(true, 'Product PDF saved to private Drive.', nbHandleAdminUploadProduct(token, p), null);

      case 'adminUpdateOrder':
        return nbJsonResponse(true, 'Order updated.', nbHandleAdminUpdateOrder(token, p), null);

      case 'adminGetCustomers':
        return nbJsonResponse(true, 'Customers loaded.', nbHandleAdminGetCustomers(token), null);

      case 'adminUpdateCustomer':
        return nbJsonResponse(true, 'Customer updated.', nbHandleAdminUpdateCustomer(token, p), null);

      case 'adminManageCoupon':
        return nbJsonResponse(true, 'Coupon saved.', nbHandleAdminManageCoupon(token, p), null);

      case 'adminManageCampaign':
        return nbJsonResponse(true, 'Campaign saved.', nbHandleAdminManageCampaign(token, p), null);

      case 'adminReplyTicket':
        return nbJsonResponse(true, 'Ticket updated.', nbHandleAdminReplyTicket(token, p), null);

      case 'adminSaveSettings':
        return nbJsonResponse(true, 'Settings saved.', nbHandleAdminSaveSettings(token, p), null);

      default:
        return nbJsonResponse(false, 'Unknown API action: ' + action, null, 'UNKNOWN_ACTION');
    }
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    return nbJsonResponse(false, msg, null, msg);
  }
}
