/**
 * Phase 0 Security TDD Test Suite for NotesBazaar Firestore Security Rules
 *
 * Documents and verifies all 12 "Dirty Dozen" attack vectors against firestore.rules.
 * Run against the Firebase Emulator Suite (`@firebase/rules-unit-testing`) when validating locally.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: 'anonymous' | 'userA' | 'userB' | 'unverifiedAdminSpoof' | 'admin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_SECURITY_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Assigned Admin Escalation',
    actor: 'userA',
    operation: 'create',
    path: '/admins/userA',
    payload: { uid: 'userA', email: 'attacker@example.com', role: 'admin', createdAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Role Injection on User Profile',
    actor: 'userA',
    operation: 'create',
    path: '/users/userA',
    payload: {
      uid: 'userA',
      displayName: 'Attacker',
      membershipType: 'none',
      role: 'admin',
      isAdmin: true,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Paid Entitlement Self-Grant Bypass',
    actor: 'userA',
    operation: 'create',
    path: '/entitlements/ent_forged_1',
    payload: {
      id: 'ent_forged_1',
      userId: 'userA',
      userEmail: 'usera@example.com',
      productId: 'NB-STATIC-GK-2026',
      orderId: 'ord_fake_1',
      status: 'active',
      downloadCount: 0,
      downloadLimit: 5,
      grantedAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Paid Order Price-Zero Forgery',
    actor: 'userA',
    operation: 'create',
    path: '/orders/ord_forged_1',
    payload: {
      id: 'ord_forged_1',
      userId: 'userA',
      customerEmail: 'usera@example.com',
      customerName: 'User A',
      productId: 'NB-STATIC-GK-2026',
      productTitle: 'NotesBazaar – Static GK 2026',
      planId: 'standard',
      amount: 0,
      subtotal: 0,
      discountAmount: 0,
      tipAmount: 0,
      currency: 'INR',
      status: 'paid',
      deliveryStatus: 'delivered',
      verifiedByServer: true,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Private Product File Path Exfiltration',
    actor: 'userA',
    operation: 'get',
    path: '/products/NB-STATIC-GK-2026/privateFiles/master',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Cross-User PII Read Attempt',
    actor: 'userB',
    operation: 'get',
    path: '/users/userA/private/info',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unscoped Orders Collection Scraping',
    actor: 'userB',
    operation: 'list',
    path: '/orders',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unverified Admin Email Spoof Attack',
    actor: 'unverifiedAdminSpoof',
    operation: 'create',
    path: '/products/spoof_prod_1',
    payload: { id: 'spoof_prod_1', title: 'Spoofed Note', price: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Document ID Poisoning (Invalid Chars / >128 Chars)',
    actor: 'userA',
    operation: 'create',
    path: '/reviews/' + 'x'.repeat(180),
    payload: { id: 'x'.repeat(180), productId: 'NB-STATIC-GK-2026', userId: 'userA', rating: 5, comment: 'Good' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Oversized Review Comment Payload (Value Poisoning)',
    actor: 'userA',
    operation: 'create',
    path: '/reviews/rev_oversize_1',
    payload: {
      id: 'rev_oversize_1',
      productId: 'NB-STATIC-GK-2026',
      userId: 'userA',
      userName: 'User A',
      rating: 5,
      comment: 'A'.repeat(5000),
      verifiedPurchase: false,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal State Tampering on Refunded Order',
    actor: 'userA',
    operation: 'update',
    path: '/orders/ord_refunded_1',
    payload: { status: 'paid', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Immutable Ownership / Timestamp Tampering on Review Update',
    actor: 'userA',
    operation: 'update',
    path: '/reviews/rev_valid_1',
    payload: { userId: 'userB', createdAt: '1999-01-01T00:00:00Z', updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
];
