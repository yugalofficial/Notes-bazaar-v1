# NotesBazaar – Google Apps Script + Professional Google Sheets + Google Drive + Razorpay Backend

This folder contains the complete, modular, zero-Firebase backend for **NotesBazaar**.

## Architecture Overview
- **Backend Runtime**: Google Apps Script (V8) Web App (`Code.gs`, `Config.gs`, `Database.gs` + 14 service modules)
- **Professional Google Sheets Database (`NotesBazaar_Production_Database`) — 16 Auto-Configured Tabs**:
  1. **`Dashboard`** — Executive KPI Control Center with live `SUMIF`, `COUNTIF`, `COUNTA`, and `AVERAGE` formulas, Order Pipeline Breakdown, and Infrastructure Status.
  2. **`Products`** — Digital PDF catalog with INR formatting, `file_status` (`ready` / `file_pending`) validation, and private Drive file mapping.
  3. **`Categories`** — Exam & subject taxonomy.
  4. **`Orders`** — Full order lifecycle with Razorpay Order IDs, coupons, currency formatting, and status pills.
  5. **`Payments`** — Verified Razorpay payment & signature audit records.
  6. **`Entitlements`** — Per-customer ownership and download-limit enforcement.
  7. **`Downloads`** — Download activity logs.
  8. **`Users`** — Salted SHA-256 customer accounts, verification & password reset tokens, roles, and status.
  9. **`Reviews`** — Verified buyer reviews and ratings.
  10. **`Coupons`** — Percent/flat discount codes (`WELCOME10` pre-seeded).
  11. **`Campaigns`** — Limited-time promotional banners & offers.
  12. **`SupportTickets`** — Customer support queue with admin replies & status pills.
  13. **`EmailLogs`** — Automated transactional email audit trail.
  14. **`Admins`** — Super-admin role registry.
  15. **`Settings`** — Public storefront & operational settings.
  16. **`AuditLogs`** — Immutable security & admin operations trail.
- **File Storage**: Private Google Drive root folder (`NotesBazaar_Private_Products`) with private subfolders (`NB-STATIC-GK-2026`, `Catalog_PDFs`, `Order_Receipts`, `Database_Backups`) — strictly `PRIVATE`, never publicly shared.
- **Payments**: Official Razorpay Orders, Payments, Signature Verification, and Refunds REST APIs (Test & Live modes).
- **Email Delivery**: Google Apps Script `MailApp` with responsive HTML templates (Templates A–H) and quota-checked `EmailLogs`.

## One-Click Deployment Steps

1. Open [https://script.google.com](https://script.google.com) and click **New project** (name it `NotesBazaar Backend`).
2. Add the `.gs` files from this folder (`Code.gs`, `Config.gs`, `Database.gs`, `Utilities.gs`, `Security.gs`, `Authentication.gs`, `Products.gs`, `Razorpay.gs`, `Payments.gs`, `Webhooks.gs`, `Orders.gs`, `Entitlements.gs`, `Downloads.gs`, `EmailService.gs`, `AdminService.gs`, `Analytics.gs`, `ApiRouter.gs`) — or use the **Download Ready-to-Paste All-in-One Script** button inside **NotesBazaar Admin Panel → Apps Script & Logs**.
3. Open **Project Settings → Script Properties** and configure:
   - `RAZORPAY_KEY_ID` — Your Razorpay Key ID (`rzp_test_...` or `rzp_live_...`)
   - `RAZORPAY_KEY_SECRET` — Your Razorpay Key Secret (never put this in frontend code!)
   - `RAZORPAY_WEBHOOK_SECRET` — Your Razorpay Webhook Secret (optional if using edge proxy)
   - `RAZORPAY_MODE` — `test` or `live`
   - `NB_FRONTEND_URL` — Your live frontend URL (e.g., `https://yugalofficial.github.io/Notes-bazaar-v1`)
   - `NB_SUPPORT_EMAIL` — Your customer support email
   - `NB_ADMIN_NOTIFY_EMAIL` — Email to receive new order alerts
4. In the Apps Script editor, select **`initializeNotesBazaar`** and click **Run** (approve Google Sheets, Drive & Mail permissions once).
   - Automatically creates the **16-tab professional Google Sheet** (with live KPI Dashboard, color-coded tabs, frozen headers, auto-filters, zebra banding, INR currency formatting, dropdown validations, and status color pills), the **private Drive folder hierarchy**, founder admin records, `WELCOME10` coupon, and the 5-note starter catalog including flagship **`NB-STATIC-GK-2026`** (`file_status: file_pending` until you upload your real PDF in Admin Panel).
   - Check **Execution Log** for your exact Spreadsheet URL and Drive Folder URL (or run `getNotesBazaarUrls()`).
5. Run **`testNotesBazaarBackend`** to verify all 16 tabs, Drive folder, Razorpay credentials, and MailApp daily quota.
6. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
   - Copy the deployed Web App URL ending in `/exec`.
7. Paste the `/exec` URL into `.env` (`VITE_NOTESBAZAAR_API_URL`) or inside **NotesBazaar Admin Panel → Apps Script & Logs**.
8. *(Recommended for Payment Reliability)*: Under Apps Script **Triggers**, add a Time-driven trigger for **`reconcilePendingOrders`** running every **5 minutes**.
