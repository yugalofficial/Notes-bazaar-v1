/**
 * NotesBazaar Default Catalog & Backward-Compatible Storage Helpers
 *
 * Flagship product ID: NB-STATIC-GK-2026 (with backward-compatible alias mapping
 * for legacy prod_static_gk_2026 / static-gk-2026 links).
 */

import { Note, User } from '../types';
import { LAUNCH_CATALOG_PRODUCTS } from './launchCatalog';

const STORAGE_APPSCRIPT_KEY = 'notesbazaar_appscript_url';
const SESSION_USER_KEY = 'notesbazaar_active_user';
const LOCAL_ORDERS_KEY = 'notesbazaar_local_orders';

export const getStoredAppScriptUrl = (): string => {
  try {
    const url = localStorage.getItem(STORAGE_APPSCRIPT_KEY);
    if (url && url.startsWith('http')) return url;
  } catch {}
  return (
    (import.meta as any).env?.VITE_NOTESBAZAAR_API_URL ||
    (import.meta as any).env?.VITE_APPSCRIPT_DELIVERY_WEBHOOK ||
    ''
  );
};

export const setStoredAppScriptUrl = (url: string) => {
  try {
    if (url && url.trim()) {
      localStorage.setItem(STORAGE_APPSCRIPT_KEY, url.trim());
    } else {
      localStorage.removeItem(STORAGE_APPSCRIPT_KEY);
    }
  } catch {}
};

// Default Launch Catalog (10 realistic digital study packs: 8 paid + 2 free ₹0)
export const BUILTIN_CATALOG_NOTES: Note[] = LAUNCH_CATALOG_PRODUCTS;

export const resolveCanonicalProductId = (id?: string): string => {
  if (!id) return '';
  if (id === 'prod_static_gk_2026' || id === 'static-gk-2026') {
    return 'NB-STATIC-GK-2026';
  }
  return id;
};

export const getBuiltinNoteById = (id?: string): Note | undefined => {
  if (!id) return undefined;
  const canonical = resolveCanonicalProductId(id);
  return (
    BUILTIN_CATALOG_NOTES.find((n) => n.id === canonical || n.id === id) ||
    (id === 'mock-1'
      ? BUILTIN_CATALOG_NOTES[1]
      : id === 'mock-2'
        ? BUILTIN_CATALOG_NOTES[2]
        : id === 'mock-3'
          ? BUILTIN_CATALOG_NOTES[3]
          : undefined)
  );
};

export interface LocalOrderRecord {
  id: string;
  user_email: string;
  product_id: string;
  product_title: string;
  amount: number;
  status: 'paid';
  payment_id: string;
  provider: string;
  payment_method?: string;
  created_at: string;
}

export const recordLocalOrder = (order: LocalOrderRecord) => {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    const existing: LocalOrderRecord[] = raw ? JSON.parse(raw) : [];
    const updated = [order, ...existing.filter((o) => o.payment_id !== order.payment_id)];
    localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(updated.slice(0, 50)));
  } catch {}
};

export const getLocalOrders = (userEmail?: string): LocalOrderRecord[] => {
  try {
    const raw = localStorage.getItem(LOCAL_ORDERS_KEY);
    const all: LocalOrderRecord[] = raw ? JSON.parse(raw) : [];
    if (!userEmail) return all;
    return all.filter((o) => o.user_email?.toLowerCase() === userEmail.toLowerCase());
  } catch {
    return [];
  }
};

export const getSessionUser = (): User | null => {
  try {
    const data = localStorage.getItem(SESSION_USER_KEY);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
};

export const saveSessionUser = (user: User | null) => {
  try {
    if (user) {
      localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {}
};

export const appendPurchasedNoteToSession = (productId: string) => {
  try {
    const current = getSessionUser();
    if (current) {
      const canonical = resolveCanonicalProductId(productId);
      const existing = Array.isArray(current.purchasedNotes) ? current.purchasedNotes : [];
      if (!existing.includes(canonical)) {
        current.purchasedNotes = [...existing, canonical];
        saveSessionUser(current);
      }
    }
  } catch {}
};

export const updateSessionMembership = (planId: 'basic' | 'pro' | 'elite') => {
  try {
    const current = getSessionUser();
    if (current) {
      current.membershipType = planId;
      current.membershipExpiry = Date.now() + 30 * 24 * 60 * 60 * 1000;
      saveSessionUser(current);
    }
  } catch {}
};

export const APPS_SCRIPT_MODULES_LIST = [
  'appsscript.json',
  'Code.gs',
  'Config.gs',
  'Database.gs',
  'Utilities.gs',
  'Security.gs',
  'Authentication.gs',
  'Products.gs',
  'Razorpay.gs',
  'Payments.gs',
  'Webhooks.gs',
  'Orders.gs',
  'Entitlements.gs',
  'Downloads.gs',
  'EmailService.gs',
  'AdminService.gs',
  'Analytics.gs',
  'ApiRouter.gs',
];

export interface SheetBlueprintItem {
  name: string;
  domain: string;
  tabColor: string;
  columns: number;
  highlight: string;
}

export const GOOGLE_SHEETS_BLUEPRINT: SheetBlueprintItem[] = [
  { name: 'Dashboard', domain: 'Executive KPIs', tabColor: '#D97706', columns: 9, highlight: 'Live SUMIF / COUNTIF revenue KPIs & order pipeline' },
  { name: 'Products', domain: 'Catalog', tabColor: '#1D4ED8', columns: 26, highlight: 'INR pricing, file_status validation & private Drive IDs' },
  { name: 'Categories', domain: 'Catalog', tabColor: '#2563EB', columns: 8, highlight: 'Exam taxonomy & storefront sort order' },
  { name: 'Orders', domain: 'Commerce', tabColor: '#059669', columns: 21, highlight: 'Razorpay Order IDs, coupons, refunds & status pills' },
  { name: 'Payments', domain: 'Commerce', tabColor: '#047857', columns: 16, highlight: 'HMAC signatures, gateway mode & verification trail' },
  { name: 'Entitlements', domain: 'Delivery', tabColor: '#0D9488', columns: 11, highlight: 'Customer ownership & per-user download limits' },
  { name: 'Downloads', domain: 'Delivery', tabColor: '#0891B2', columns: 10, highlight: 'Authorized PDF download logs & delivery method' },
  { name: 'Users', domain: 'Accounts', tabColor: '#4F46E5', columns: 18, highlight: 'Salted SHA-256 auth, verification & membership state' },
  { name: 'Reviews', domain: 'Engagement', tabColor: '#7C3AED', columns: 11, highlight: 'Verified buyer ratings & moderation status' },
  { name: 'Coupons', domain: 'Marketing', tabColor: '#DB2777', columns: 13, highlight: 'Percent/flat discounts & WELCOME10 pre-seeded' },
  { name: 'Campaigns', domain: 'Marketing', tabColor: '#E11D48', columns: 10, highlight: 'Flash offers, countdown banners & offer pricing' },
  { name: 'SupportTickets', domain: 'Support', tabColor: '#EA580C', columns: 12, highlight: 'Customer inquiries, admin replies & resolution pills' },
  { name: 'EmailLogs', domain: 'Logs', tabColor: '#64748B', columns: 8, highlight: 'MailApp templates A–H delivery & quota tracking' },
  { name: 'Admins', domain: 'Security', tabColor: '#334155', columns: 7, highlight: 'Super-admin role registry & founder accounts' },
  { name: 'Settings', domain: 'Configuration', tabColor: '#475569', columns: 5, highlight: 'Public storefront copy, announcements & limits' },
  { name: 'AuditLogs', domain: 'Security', tabColor: '#1E293B', columns: 8, highlight: 'Immutable security & admin operations audit trail' },
];

