/**
 * NotesBazaar Default Catalog & Backward-Compatible Storage Helpers
 *
 * Flagship product ID: NB-STATIC-GK-2026 (with backward-compatible alias mapping
 * for legacy prod_static_gk_2026 / static-gk-2026 links).
 */

import { Note, User, ExamType } from '../types';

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

// Default Catalog (mirrors Apps Script Database.gs flagship seed)
export const BUILTIN_CATALOG_NOTES: Note[] = [
  {
    id: 'NB-STATIC-GK-2026',
    title: 'NotesBazaar – Static GK 2026',
    category: 'Static GK & General Awareness',
    examType: ExamType.SSC,
    productType: 'Digital PDF',
    description:
      'Comprehensive 170+ pages exam-oriented Static GK digital notes updated up to December 2025. Structured for rapid revision with high-yield tables, awards, national parks, rivers, dams, art & culture, sports trophies, superlatives, and key exam facts.',
    price: 99,
    originalPrice: 699,
    currency: 'INR',
    previewImages: [],
    fileUrl: '',
    fileName: 'NotesBazaar_Static_GK_2026.pdf',
    fileSizeLabel: 'Awaiting PDF upload',
    fileStatus: 'file_pending',
    rating: 0,
    reviewsCount: 0,
    isBestseller: true,
    pagesCount: '170+ Pages',
    updatedLabel: 'Updated up to December 2025',
    examSuitability: [
      'SSC CGL / CHSL / MTS / CPO',
      'Railways RRB NTPC / Group D',
      'Banking IBPS / SBI / RBI',
      'State PSC & Govt Exams',
    ],
    keyTopics: [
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
      'Government schemes and key appointments',
    ],
    isEnabled: true,
    downloadLimit: 5,
    createdAt: '2025-12-20T09:00:00.000Z',
  },
  {
    id: 'prod_ssc_math_01',
    title: 'Complete SSC Mathematics Topper Notes',
    category: 'Quantitative Aptitude',
    examType: ExamType.SSC,
    productType: 'Digital PDF',
    description:
      'Structured Arithmetic and Advance Maths revision notes with proven shortcut methods, geometry diagrams, trigonometry identities, and exam-tested formula sheets.',
    price: 299,
    originalPrice: 999,
    currency: 'INR',
    previewImages: [],
    fileUrl: '',
    fileName: 'NotesBazaar_SSC_Mathematics.pdf',
    fileStatus: 'file_pending',
    rating: 0,
    reviewsCount: 0,
    isBestseller: true,
    pagesCount: '210+ Pages',
    updatedLabel: '2026 Exam Edition',
    examSuitability: ['SSC CGL Tier 1 & 2', 'SSC CHSL', 'SSC CPO', 'CDS'],
    keyTopics: [
      'Algebra & Reciprocal Identities Shortcuts',
      'Geometry Theorems with Visual Diagrams',
      'Trigonometry Maxima & Minima Charts',
      'Ratio, Percentage & Profit-Loss Multipliers',
      'Time, Speed, Distance & Boat Problems',
    ],
    isEnabled: true,
    downloadLimit: 5,
    createdAt: '2025-11-10T09:00:00.000Z',
  },
  {
    id: 'prod_upsc_hist_02',
    title: 'UPSC GS Paper 1: Modern Indian History (1757–1947)',
    category: 'History & Polity',
    examType: ExamType.UPSC,
    productType: 'Digital PDF',
    description:
      'Chronological timeline charts, Governor-Generals matrix, freedom struggle milestones, constitutional acts, and concise Prelims + Mains revision pointers.',
    price: 499,
    originalPrice: 1499,
    currency: 'INR',
    previewImages: [],
    fileUrl: '',
    fileName: 'NotesBazaar_Modern_History_UPSC.pdf',
    fileStatus: 'file_pending',
    rating: 0,
    reviewsCount: 0,
    isBestseller: true,
    pagesCount: '240+ Pages',
    updatedLabel: 'Prelims + Mains Ready',
    examSuitability: ['UPSC CSE Prelims & Mains', 'State PSC', 'CAPF AC'],
    keyTopics: [
      'Constitutional Acts (1773 – 1947)',
      'Socio-Religious Reform Movements Matrix',
      'Gandhian Mass Movements Flowcharts',
      'Parallel Governments & Revolutionary Phase',
      'Important Congress Sessions & Newspapers',
    ],
    isEnabled: true,
    downloadLimit: 5,
    createdAt: '2025-10-15T09:00:00.000Z',
  },
  {
    id: 'prod_bank_reason_03',
    title: 'Banking & Insurance Reasoning & Puzzles Mastery',
    category: 'Reasoning & Economy',
    examType: ExamType.BANKING,
    productType: 'Digital PDF',
    description:
      'Step-by-step decoding methods for seating arrangements, circular and floor puzzles, syllogism rules, machine input-output, and RBI monetary policy notes.',
    price: 349,
    originalPrice: 899,
    currency: 'INR',
    previewImages: [],
    fileUrl: '',
    fileName: 'NotesBazaar_Banking_Reasoning.pdf',
    fileStatus: 'file_pending',
    rating: 0,
    reviewsCount: 0,
    isBestseller: false,
    pagesCount: '150+ Pages',
    updatedLabel: 'IBPS & SBI Mains Edition',
    examSuitability: ['IBPS PO / Clerk', 'SBI PO / Clerk', 'RBI Assistant', 'LIC AAO'],
    keyTopics: [
      'Syllogism "Only a Few" Rules',
      'Circular, Linear & Floor-Flat Puzzles',
      'Machine Input-Output & Coded Inequality',
      'RBI Monetary Policy & Basel III Notes',
    ],
    isEnabled: true,
    downloadLimit: 5,
    createdAt: '2025-09-28T09:00:00.000Z',
  },
  {
    id: 'prod_railway_gs_04',
    title: 'Railways RRB NTPC General Science & Tech Capsule',
    category: 'General Science',
    examType: ExamType.RAILWAYS,
    productType: 'Digital PDF',
    description:
      'High-yield Physics, Chemistry, and Biology revision summary covering SI units, optics, alloys, ores, human biology, vitamins, diseases, and ISRO missions.',
    price: 199,
    originalPrice: 599,
    currency: 'INR',
    previewImages: [],
    fileUrl: '',
    fileName: 'NotesBazaar_Railways_General_Science.pdf',
    fileStatus: 'file_pending',
    rating: 0,
    reviewsCount: 0,
    isBestseller: false,
    pagesCount: '140+ Pages',
    updatedLabel: 'RRB NTPC & Group D Edition',
    examSuitability: ['RRB NTPC CBT 1 & 2', 'RRB Group D', 'RRB ALP'],
    keyTopics: [
      'Physics Optics, Electricity & SI Units',
      'Chemistry Alloys, Ores & pH Scale',
      'Human Biology, Vitamins & Diseases',
      'ISRO Missions & Defence Technology',
    ],
    isEnabled: true,
    downloadLimit: 5,
    createdAt: '2025-09-05T09:00:00.000Z',
  },
];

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

