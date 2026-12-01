/**
 * NotesBazaar – Automated Responsive HTML Email System (EmailService.gs)
 *
 * Implements Templates A–H with quota checks and EmailLogs persistence:
 * A. Welcome & Account Verification Email
 * B. Payment Confirmation & Download Ready Email
 * C. PDF Delivery Instructions Email
 * D. Payment Pending Email
 * E. Payment Failure Email
 * F. Password Reset Email
 * G. Admin New-Order Notification Email
 * H. Refund Status Notification Email
 */

function nbWrapEmailLayout(title, preheader, bodyHtml) {
  var supportEmail = nbGetSupportEmail();
  var frontendUrl = nbGetFrontendUrl();
  return '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">' +
    '<title>' + nbEscapeHtml(title) + '</title></head>' +
    '<body style="margin:0;padding:24px 12px;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">' +
    '<div style="display:none;max-height:0;overflow:hidden;">' + nbEscapeHtml(preheader || '') + '</div>' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">' +
    '<tr><td style="background:#0B1F3A;padding:28px 32px;text-align:left;">' +
    '<div style="font-size:22px;font-weight:800;color:#FFFFFF;letter-spacing:-0.3px;">Notes<span style="color:#38BDF8;">Bazaar</span></div>' +
    '<div style="font-size:12px;color:#94A3B8;margin-top:4px;">Your Success Partner &middot; Verified Digital Study Material</div>' +
    '</td></tr>' +
    '<tr><td style="padding:32px;font-size:15px;line-height:1.65;color:#334155;">' + bodyHtml + '</td></tr>' +
    '<tr><td style="background:#F8FAFC;padding:20px 32px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;">' +
    '<p style="margin:0 0 6px;">Need help with your order or download? Write to <a href="mailto:' + nbEscapeHtml(supportEmail) + '" style="color:#1D4ED8;text-decoration:none;font-weight:600;">' + nbEscapeHtml(supportEmail) + '</a></p>' +
    '<p style="margin:0;">&copy; ' + new Date().getFullYear() + ' NotesBazaar &middot; <a href="' + nbEscapeHtml(frontendUrl) + '" style="color:#64748B;">' + nbEscapeHtml(frontendUrl) + '</a></p>' +
    '</td></tr></table></body></html>';
}

function nbSendLoggedEmail(templateKey, toEmail, subject, plainText, htmlBody, orderId, attachments) {
  var cleanTo = nbSanitizeEmail(toEmail);
  if (!cleanTo) return { sent: false, reason: 'Invalid recipient email', attachedPdf: false };

  var senderName = nbGetProp(NB_CONFIG.PROP_KEYS.EMAIL_SENDER_NAME, 'NotesBazaar Study Material');
  var status = 'sent';
  var errMsg = '';
  var attachedPdf = false;

  try {
    var remaining = MailApp.getRemainingDailyQuota();
    if (remaining <= 0) {
      throw new Error('Daily Google Apps Script MailApp sending quota reached (0 remaining).');
    }
    var mailOptions = {
      to: cleanTo,
      subject: subject,
      body: plainText,
      htmlBody: htmlBody,
      name: senderName,
      replyTo: nbGetSupportEmail()
    };
    if (attachments && attachments.length > 0) {
      mailOptions.attachments = attachments;
      attachedPdf = true;
    }
    MailApp.sendEmail(mailOptions);
  } catch (err) {
    status = 'failed';
    errMsg = String(err);
    Logger.log('Email send failed [' + templateKey + ']: ' + errMsg);
  }

  try {
    nbAppendRow('EmailLogs', {
      email_log_id: nbGenerateId('EML'),
      template_key: templateKey,
      to_email: cleanTo,
      subject: subject,
      status: status,
      order_id: orderId || '',
      error_message: errMsg,
      sent_at: nbNowIso()
    });
  } catch (e) {}

  return { sent: status === 'sent', error: errMsg, attachedPdf: attachedPdf };
}

// Template A: Welcome & Email Verification
function nbSendWelcomeEmail(toEmail, toName, verificationToken) {
  var url = nbGetFrontendUrl() + '/#/login?verifyToken=' + encodeURIComponent(verificationToken);
  var body = '<h2 style="margin:0 0 12px;color:#0F172A;font-size:20px;">Welcome to NotesBazaar, ' + nbEscapeHtml(toName) + '!</h2>' +
    '<p>Your student account is ready. Access exam-oriented digital PDF notes for SSC, Railways, Banking, and State PSC directly in your library.</p>' +
    '<p style="margin:24px 0;"><a href="' + nbEscapeHtml(url) + '" style="display:inline-block;background:#6D28D9;color:#FFFFFF;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:700;">Verify Your Email Address</a></p>' +
    '<p style="font-size:13px;color:#64748B;">This verification link expires in ' + NB_CONFIG.TOKEN_TTL_MINUTES + ' minutes. You can also verify using code: <strong>' + nbEscapeHtml(verificationToken) + '</strong></p>';
  return nbSendLoggedEmail(
    'WELCOME_VERIFICATION',
    toEmail,
    'Welcome to NotesBazaar – Verify Your Account',
    'Welcome to NotesBazaar! Verify your email: ' + url,
    nbWrapEmailLayout('Welcome to NotesBazaar', 'Verify your NotesBazaar student account', body),
    ''
  );
}

// Template B & C: Payment Confirmation + Instant Free Email PDF Delivery
function nbSendOrderConfirmationEmail(info) {
  var libraryUrl = nbGetFrontendUrl() + '/#/dashboard/library';
  var instantLinkUrl = info.guestDownloadToken
    ? (nbGetFrontendUrl() + '/#/thank-you?orderId=' + encodeURIComponent(info.orderId) +
       '&productId=' + encodeURIComponent(info.productId) +
       '&dlToken=' + encodeURIComponent(info.guestDownloadToken))
    : libraryUrl;

  var attachments = [];
  var deliveryMode = 'library_link';
  var driveDirectNote = '';

  // Attach private Drive PDF directly if <= 15 MB (100% free Google Apps Script MailApp delivery)
  if (info.pdfReady && info.driveFileId) {
    try {
      var driveFile = DriveApp.getFileById(String(info.driveFileId));
      var sizeBytes = driveFile.getSize();
      if (sizeBytes > 0 && sizeBytes <= 15 * 1024 * 1024) {
        attachments.push(driveFile.getBlob().setName(info.fileName || (info.productId + '.pdf')));
        deliveryMode = 'email_pdf_attachment';
      } else {
        try { driveFile.addViewer(String(info.toEmail)); } catch (shareErr) {}
        deliveryMode = 'private_drive_viewer_link';
        driveDirectNote = '<p style="font-size:13px;color:#334155;">Because this high-resolution PDF exceeds email attachment limits, we have granted private access strictly to <strong>' +
          nbEscapeHtml(info.toEmail) + '</strong>. Use the button below to download securely.</p>';
      }
    } catch (fileErr) {
      Logger.log('PDF attachment preparation note: ' + fileErr);
    }
  }

  var deliveryNote = deliveryMode === 'email_pdf_attachment'
    ? 'Your verified PDF study pack is attached directly to this email AND unlocked in your NotesBazaar Library.'
    : (info.pdfReady
      ? 'Your verified PDF study pack is unlocked and ready for secure download via the link below or inside your My Library dashboard.'
      : 'Your payment is confirmed and your entitlement is active. The PDF file for this edition is currently being finalized by our team and will be delivered automatically inside your My Library dashboard.');

  var body = '<div style="display:inline-block;background:#ECFDF5;color:#047857;padding:4px 12px;border-radius:6px;font-size:12px;font-weight:700;margin-bottom:16px;">PAYMENT VERIFIED</div>' +
    '<h2 style="margin:0 0 12px;color:#0F172A;font-size:20px;">Hello ' + nbEscapeHtml(info.toName) + ', your notes are ready!</h2>' +
    '<p>Thank you for choosing NotesBazaar. Your payment has been verified on our server and digital access has been granted to <strong>' + nbEscapeHtml(info.toEmail) + '</strong>.</p>' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;margin:20px 0;font-size:14px;">' +
    '<tr><td style="color:#64748B;">Product</td><td style="font-weight:700;color:#0F172A;text-align:right;">' + nbEscapeHtml(info.productTitle) + '</td></tr>' +
    '<tr><td style="color:#64748B;">Order ID</td><td style="font-family:monospace;text-align:right;">' + nbEscapeHtml(info.orderId) + '</td></tr>' +
    '<tr><td style="color:#64748B;">Payment ID</td><td style="font-family:monospace;text-align:right;">' + nbEscapeHtml(info.paymentId) + '</td></tr>' +
    '<tr><td style="color:#64748B;">Amount Paid</td><td style="font-weight:800;color:#047857;text-align:right;">' + nbFormatInr(info.amountInr) + '</td></tr>' +
    '</table>' +
    '<p style="font-size:14px;">' + nbEscapeHtml(deliveryNote) + '</p>' +
    driveDirectNote +
    '<p style="margin:24px 0;"><a href="' + nbEscapeHtml(instantLinkUrl) + '" style="display:inline-block;background:#6D28D9;color:#FFFFFF;padding:13px 26px;border-radius:10px;text-decoration:none;font-weight:700;">Download Your Verified PDF</a></p>' +
    '<div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:14px 16px;font-size:13px;color:#92400E;">' +
    '<strong>Delivery &amp; Backup Tip:</strong> Sign in or create an account anytime with <strong>' + nbEscapeHtml(info.toEmail) + '</strong> to re-download your notes from My Library.</div>';

  var res = nbSendLoggedEmail(
    'ORDER_CONFIRMED_DELIVERY',
    info.toEmail,
    'Your NotesBazaar Order is Confirmed – Download Your Notes',
    'Your order ' + info.orderId + ' for ' + info.productTitle + ' (' + nbFormatInr(info.amountInr) + ') is confirmed. Download here: ' + instantLinkUrl,
    nbWrapEmailLayout('Order Confirmed', 'Your NotesBazaar order is confirmed and ready to download', body),
    info.orderId,
    attachments
  );
  res.deliveryMode = deliveryMode;
  return res;
}

// Template D: Payment Pending
function nbSendPaymentPendingEmail(toEmail, toName, productTitle, orderId) {
  var ordersUrl = nbGetFrontendUrl() + '/#/dashboard/orders';
  var body = '<h2 style="margin:0 0 12px;color:#0F172A;font-size:20px;">Payment Confirmation Pending</h2>' +
    '<p>Hello ' + nbEscapeHtml(toName) + ', we noticed your payment for <strong>' + nbEscapeHtml(productTitle) + '</strong> (Order: <code>' + nbEscapeHtml(orderId) + '</code>) is still being confirmed by your bank/UPI provider.</p>' +
    '<p>Once Razorpay confirms settlement, your notes will unlock automatically in your dashboard and we will send a confirmation email. You can also click "Check Status" under My Orders.</p>' +
    '<p style="margin:24px 0;"><a href="' + nbEscapeHtml(ordersUrl) + '" style="display:inline-block;background:#0F172A;color:#FFFFFF;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700;">View My Orders</a></p>';
  return nbSendLoggedEmail(
    'PAYMENT_PENDING',
    toEmail,
    'NotesBazaar – Payment Confirmation Pending (' + orderId + ')',
    'Your payment for ' + productTitle + ' (' + orderId + ') is pending confirmation.',
    nbWrapEmailLayout('Payment Pending', 'We are verifying your payment status', body),
    orderId
  );
}

// Template E: Payment Failed
function nbSendPaymentFailedEmail(toEmail, toName, productTitle, orderId, reason) {
  var shopUrl = nbGetFrontendUrl() + '/#/shop';
  var body = '<h2 style="margin:0 0 12px;color:#991B1B;font-size:20px;">Payment Could Not Be Completed</h2>' +
    '<p>Hello ' + nbEscapeHtml(toName) + ', your payment attempt for <strong>' + nbEscapeHtml(productTitle) + '</strong> (Order: <code>' + nbEscapeHtml(orderId) + '</code>) did not succeed.</p>' +
    '<p style="font-size:13px;color:#64748B;">Reason: ' + nbEscapeHtml(reason || 'Bank/UPI declined or cancelled') + '</p>' +
    '<p>If any amount was debited from your bank account, Razorpay/your bank typically auto-refunds failed transactions within 5–7 business days. You can retry checkout anytime.</p>' +
    '<p style="margin:24px 0;"><a href="' + nbEscapeHtml(shopUrl) + '" style="display:inline-block;background:#1D4ED8;color:#FFFFFF;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700;">Retry Purchase</a></p>';
  return nbSendLoggedEmail(
    'PAYMENT_FAILED',
    toEmail,
    'NotesBazaar – Payment Failed for ' + productTitle,
    'Your payment for ' + productTitle + ' (' + orderId + ') failed.',
    nbWrapEmailLayout('Payment Failed', 'Retry your NotesBazaar checkout safely', body),
    orderId
  );
}

// Template F: Password Reset
function nbSendPasswordResetEmail(toEmail, toName, resetToken) {
  var resetUrl = nbGetFrontendUrl() + '/#/login?resetEmail=' + encodeURIComponent(toEmail) + '&resetToken=' + encodeURIComponent(resetToken);
  var body = '<h2 style="margin:0 0 12px;color:#0F172A;font-size:20px;">Reset Your NotesBazaar Password</h2>' +
    '<p>Hello ' + nbEscapeHtml(toName) + ', use the one-time security token below to reset your password:</p>' +
    '<div style="background:#F1F5F9;border:1px dashed #94A3B8;border-radius:10px;padding:16px;text-align:center;font-family:monospace;font-size:22px;font-weight:800;letter-spacing:3px;color:#0F172A;margin:20px 0;">' + nbEscapeHtml(resetToken) + '</div>' +
    '<p style="margin:20px 0;"><a href="' + nbEscapeHtml(resetUrl) + '" style="display:inline-block;background:#1D4ED8;color:#FFFFFF;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:700;">Reset Password Now</a></p>' +
    '<p style="font-size:13px;color:#64748B;">This token expires in ' + NB_CONFIG.TOKEN_TTL_MINUTES + ' minutes. If you did not request this, you can safely ignore this email.</p>';
  return nbSendLoggedEmail(
    'PASSWORD_RESET',
    toEmail,
    'NotesBazaar – Password Reset Code',
    'Your NotesBazaar password reset token is: ' + resetToken + ' (expires in ' + NB_CONFIG.TOKEN_TTL_MINUTES + ' minutes).',
    nbWrapEmailLayout('Password Reset', 'Your one-time NotesBazaar password reset code', body),
    ''
  );
}

// Template G: Admin New Order Alert
function nbSendAdminNewOrderEmail(info) {
  var adminEmail = nbGetAdminNotifyEmail();
  if (!adminEmail) return;
  var body = '<h2 style="margin:0 0 12px;color:#0F172A;font-size:18px;">New Verified Order Received</h2>' +
    '<p><strong>Product:</strong> ' + nbEscapeHtml(info.productTitle) + '<br>' +
    '<strong>Customer:</strong> ' + nbEscapeHtml(info.customerEmail) + '<br>' +
    '<strong>Amount:</strong> ' + nbFormatInr(info.amountInr) + '<br>' +
    '<strong>Order ID:</strong> ' + nbEscapeHtml(info.orderId) + '<br>' +
    '<strong>Payment ID:</strong> ' + nbEscapeHtml(info.paymentId) + '<br>' +
    '<strong>Method:</strong> ' + nbEscapeHtml(info.method || 'Razorpay') + '</p>';
  return nbSendLoggedEmail(
    'ADMIN_NEW_ORDER',
    adminEmail,
    '[NotesBazaar Sale] ' + nbFormatInr(info.amountInr) + ' – ' + info.productTitle,
    'New verified order ' + info.orderId + ' from ' + info.customerEmail + ' for ' + nbFormatInr(info.amountInr),
    nbWrapEmailLayout('New Order Notification', 'New verified sale on NotesBazaar', body),
    info.orderId
  );
}

// Template H: Refund Status Notification
function nbSendRefundStatusEmail(toEmail, toName, productTitle, orderId, refundId, amountInr, reason) {
  var body = '<h2 style="margin:0 0 12px;color:#0F172A;font-size:20px;">Refund Processed</h2>' +
    '<p>Hello ' + nbEscapeHtml(toName) + ', a refund of <strong>' + nbFormatInr(amountInr) + '</strong> has been initiated for <strong>' + nbEscapeHtml(productTitle) + '</strong>.</p>' +
    '<p style="font-size:14px;"><strong>Order ID:</strong> ' + nbEscapeHtml(orderId) + '<br>' +
    '<strong>Refund Reference:</strong> ' + nbEscapeHtml(refundId) + '<br>' +
    '<strong>Reason:</strong> ' + nbEscapeHtml(reason || 'Customer support request') + '</p>' +
    '<p style="font-size:13px;color:#64748B;">Refunds typically reflect in your original payment method within 5–7 business days.</p>';
  return nbSendLoggedEmail(
    'REFUND_STATUS',
    toEmail,
    'NotesBazaar – Refund Initiated for Order ' + orderId,
    'Refund ' + refundId + ' for ' + nbFormatInr(amountInr) + ' initiated on order ' + orderId,
    nbWrapEmailLayout('Refund Status Update', 'Your NotesBazaar refund has been initiated', body),
    orderId
  );
}
