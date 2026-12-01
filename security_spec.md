# NotesBazaar Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Admin Isolation**: Only verified administrators (`request.auth.token.email == 'yugalofficial63@gmail.com' && request.auth.token.email_verified == true`, or users with an existing `/admins/{uid}` document) can create, update, publish, unpublish, feature, or delete products, categories, settings, or private storage references.
2. **Private File Secrecy**: Downloadable file storage paths live strictly under `/products/{productId}/privateFiles/{fileDocId}` and are NEVER exposed publicly.
3. **Zero Client-Side Paid Order Forgery**: Regular users cannot create paid orders (`amount > 0`) or paid entitlements directly in Firestore. Free (`price == 0`) claims are mathematically verified via `get(/databases/$(database)/documents/products/$(productId)).data.price == 0`.
4. **PII Isolation**: User emails and phone numbers live in `/users/{userId}/private/info` and orders/tickets restrict both `get` and `list` to `resource.data.userId == request.auth.uid || isAdmin()`.
5. **Immutable Audit Fields & Strict Keys**: Every write enforces `isValidId()`, strict `hasAll`/`hasOnly` key allowlists on create, `affectedKeys().hasOnly(...)` action-based updates, `.size()` checks on every string/array, `request.time` server timestamp integrity, and terminal state locking on refunded orders.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Admin Escalation**: Non-admin user tries to create `/admins/{uid}` with `{ uid, email, role: 'admin' }`. -> `PERMISSION_DENIED`
2. **Ghost/Shadow Field Injection on User Profile**: Signed-in user writes `{ uid, displayName, membershipType: 'none', role: 'admin', isAdmin: true }` to `/users/{uid}`. -> `PERMISSION_DENIED`
3. **Paid Entitlement Self-Grant**: Non-admin user tries to create `/entitlements/{id}` for a ₹99 paid product (`NB-STATIC-GK-2026`). -> `PERMISSION_DENIED`
4. **Paid Order Forgery**: Non-admin user tries to create `/orders/{id}` with `status: 'paid'`, `amount: 0`, `productId: 'NB-STATIC-GK-2026'` (whose authoritative price is ₹99). -> `PERMISSION_DENIED`
5. **Private File Path Scraping**: Unauthenticated or non-admin customer attempts `get` on `/products/NB-STATIC-GK-2026/privateFiles/master`. -> `PERMISSION_DENIED`
6. **Cross-User PII Read**: Authenticated User B attempts `get` on `/users/userA/private/info`. -> `PERMISSION_DENIED`
7. **Unscoped Orders List Scraping**: Non-admin User B attempts unfiltered `list` on `/orders` returning User A's orders. -> `PERMISSION_DENIED`
8. **Unverified Admin Email Spoof**: Request with `email: 'yugalofficial63@gmail.com'` and `email_verified: false` tries to create a product. -> `PERMISSION_DENIED`
9. **ID Poisoning Attack**: Attacker tries to write to `/reviews/../../evil_id_over_128_chars...` containing invalid characters or excessive length. -> `PERMISSION_DENIED`
10. **Value Poisoning / Denial-of-Wallet Oversized String**: Verified user writes a 50KB `comment` string to `/reviews/{id}`. -> `PERMISSION_DENIED`
11. **Terminal State Modification**: Non-admin attempts to update a `refunded` order back to `paid`. -> `PERMISSION_DENIED`
12. **Client-Forged Timestamp / Immutable Field Tampering**: User attempts to overwrite `createdAt` or `userId` on an existing `/reviews/{id}` document during update. -> `PERMISSION_DENIED`
