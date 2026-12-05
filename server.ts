import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { jsPDF } from 'jspdf';
import type { Request, Response, NextFunction } from 'express';
import { LAUNCH_CATALOG_PRODUCTS } from './utils/launchCatalog.ts';
import { hasAdminPermission, normalizeAdminRole, type AdminPermission } from './utils/adminPermissions.ts';
import type { AdminRole } from './types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load Firebase Project ID from provisioned firebase-applet-config.json (if present)
let FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || '';
try {
  const fbCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(fbCfgPath)) {
    const parsedFb = JSON.parse(fs.readFileSync(fbCfgPath, 'utf-8'));
    if (parsedFb?.projectId) FIREBASE_PROJECT_ID = String(parsedFb.projectId);
  }
} catch {}

// Persistent local store & private/public asset directories
const DATA_DIR = path.resolve(process.env.NB_DATA_DIR || '/tmp/notesbazaar-data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const PRIVATE_PDF_DIR = path.join(DATA_DIR, 'private_pdfs');
const PUBLIC_SAMPLES_DIR = path.join(DATA_DIR, 'public_samples');
const PUBLIC_COVERS_DIR = path.join(DATA_DIR, 'public_covers');
const PAYMENT_CREDS_FILE = path.join(DATA_DIR, 'payment-credentials.enc.json');
const DUMMY_RAZORPAY_KEY_ID = 'rzp_test_REPLACE_WITH_YOUR_KEY_ID';

const FOUNDER_ADMINS = ['yugalofficial63@gmail.com', 'yugalna28@gmail.com'];
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE_NAME = 'nb_session';
const VAULT_KEY_FILE = path.join(DATA_DIR, '.vault.key');

function loadOrCreateRuntimeSecret(): string {
  const envSecret = String(process.env.NB_TOKEN_SIGNING_SECRET || '').trim();
  if (envSecret.length >= 32) return envSecret;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(VAULT_KEY_FILE)) {
      const stored = fs.readFileSync(VAULT_KEY_FILE, 'utf8').trim();
      if (stored.length >= 32) return stored;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(VAULT_KEY_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const TOKEN_SECRET = loadOrCreateRuntimeSecret();

function hashSecretToken(raw: string): string {
  return crypto.createHash('sha256').update(String(raw || '')).digest('hex');
}

function generateEmailVerificationBundle() {
  const verificationToken = crypto.randomBytes(24).toString('hex');
  const verificationCode = crypto.randomBytes(3).toString('hex').toUpperCase();
  const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  return {
    verificationToken,
    verificationCode,
    tokenHash: hashSecretToken(verificationToken),
    codeHash: hashSecretToken(verificationCode),
    expiresAt,
    verificationUrl: `/#/verify-email?token=${encodeURIComponent(verificationToken)}`,
  };
}

interface DbStore {
  users: any[];
  adminUsers: any[];
  products: any[];
  orders: any[];
  payments: any[];
  entitlements: any[];
  downloads: any[];
  reviews: any[];
  coupons: any[];
  campaigns: any[];
  tickets: any[];
  processedWebhookEvents: string[];
  webhookEvents: any[];
  notifications: any[];
  newsletterSubscribers: any[];
  cms: {
    draft: Record<string, any>;
    published: Record<string, any>;
    hasUnpublishedChanges: boolean;
    publishedAt?: string;
    publishedBy?: string;
  };
  fileLibraryMeta: Record<string, { category: string; uploadedBy?: string; originalName?: string }>;
  operationalErrors: any[];
  settings: Record<string, any>;
  auditLogs: any[];
}

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PRIVATE_PDF_DIR)) fs.mkdirSync(PRIVATE_PDF_DIR, { recursive: true });
  if (!fs.existsSync(PUBLIC_SAMPLES_DIR)) fs.mkdirSync(PUBLIC_SAMPLES_DIR, { recursive: true });
  if (!fs.existsSync(PUBLIC_COVERS_DIR)) fs.mkdirSync(PUBLIC_COVERS_DIR, { recursive: true });
}

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function resolveConfinedPath(baseDir: string, fileName: string): string | null {
  const safeBase = path.basename(String(fileName || ''));
  if (!safeBase || safeBase.includes('..')) return null;
  const resolved = path.resolve(baseDir, safeBase);
  const resolvedBase = path.resolve(baseDir) + path.sep;
  if (!resolved.startsWith(resolvedBase)) return null;
  return resolved;
}

function buildStudyPackPdfBuffer(prod: any, isSampleOnly: boolean): Buffer {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const title = String(prod.title || 'NotesBazaar Study Pack');
  const category = String(prod.category || 'Competitive Exams');
  const exam = String(prod.examType || 'General');
  const topics: string[] = Array.isArray(prod.keyTopics) && prod.keyTopics.length > 0
    ? prod.keyTopics
    : ['Structured Exam Revision Notes', 'Key High-Yield Formulas & Fact Tables', 'Quick-Recall Summary Points'];
  const suitability: string[] = Array.isArray(prod.examSuitability) ? prod.examSuitability : [exam];

  // Page 1: Editorial Cover & Syllabus Blueprint
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 130, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(isSampleOnly ? 'NOTESBAZAAR • FREE 2-PAGE SAMPLE PREVIEW' : 'NOTESBAZAAR • COMPLETE DIGITAL STUDY PACK', 44, 42);
  doc.setFontSize(20);
  const wrappedTitle = doc.splitTextToSize(title, 505);
  doc.text(wrappedTitle, 44, 72);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`Category: ${category}   |   Exam Focus: ${exam}   |   ${prod.pagesCount || 'Structured Edition'}`, 44, 162);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  const descLines = doc.splitTextToSize(String(prod.description || ''), 505);
  doc.text(descLines, 44, 192);

  let y = 192 + descLines.length * 16 + 24;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(29, 78, 216);
  doc.text('What Is Covered Inside This Study Pack', 44, y);
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  topics.forEach((topic, idx) => {
    const lines = doc.splitTextToSize(`${idx + 1}. ${topic}`, 495);
    doc.text(lines, 52, y);
    y += lines.length * 16 + 6;
  });

  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(5, 150, 105);
  doc.text(`Target Exams: ${suitability.join(' • ')}`, 44, Math.min(y, 760));

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('NotesBazaar Digital Library • Authentic Exam-Oriented Study Material • Page 1', 44, 812);

  // Page 2: High-Yield Revision Sheet (included in both 2-page sample & full pack)
  doc.addPage();
  doc.setFillColor(239, 246, 255);
  doc.rect(0, 0, 595, 72, 'F');
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`Chapter 1 Revision Sheet — ${title.slice(0, 52)}`, 44, 44);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  let py = 108;
  topics.slice(0, 4).forEach((topic, i) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(29, 78, 216);
    doc.text(`Module ${i + 1}: ${topic.slice(0, 82)}`, 44, py);
    py += 18;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const noteText = doc.splitTextToSize(
      `Key exam takeaway for ${topic}: Focus on recurring definitions, standard comparisons, chronological anchors, and one-line exception traps frequently tested in ${suitability[0] || exam}. Revise this summary box 48 hours before the exam.`,
      505
    );
    doc.text(noteText, 44, py);
    py += noteText.length * 15 + 18;
  });

  if (isSampleOnly) {
    doc.setFillColor(254, 243, 199);
    doc.roundedRect(44, 650, 507, 92, 8, 8, 'F');
    doc.setTextColor(146, 64, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('End of Free 2-Page Sample Preview', 62, 680);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    const sampleNotice = doc.splitTextToSize(
      'Unlock the full NotesBazaar digital edition from the product page to access all modules, complete revision tables, and instant My Library downloads.',
      470
    );
    doc.text(sampleNotice, 62, 702);
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('NotesBazaar Sample Preview • Page 2 of 2', 44, 812);
    return Buffer.from(doc.output('arraybuffer'));
  }

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('NotesBazaar Complete Edition • Page 2', 44, 812);

  // Full Edition Additional Pages (Pages 3–5): Deep-Dive Modules & Quick-Recall Checklist
  const extraSections = [
    {
      heading: 'Complete Module Breakdown & Formula / Fact Tables',
      bullets: topics.map((t, idx) => `Point ${idx + 1}.1 — ${t}: Structured exam-ready anchor notes, memory cues, and rapid-fire recall prompts.`),
    },
    {
      heading: 'Previous-Year Pattern Traps & Rapid Revision Checklist',
      bullets: [
        'Compare closely named constitutional/scientific/historical terms side by side to avoid negative marking.',
        'Practice timed 15-minute recall drills using the module headings on Page 1 without looking at answers.',
        'Mark weak sub-topics during your first read and revisit only highlighted boxes during the final 7 days.',
        `Exam suitability verified for: ${suitability.join(', ')}.`,
      ],
    },
  ];

  extraSections.forEach((sec, sIdx) => {
    doc.addPage();
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, 595, 68, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(sec.heading, 44, 42);

    let sy = 104;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    sec.bullets.forEach((b) => {
      const wrapped = doc.splitTextToSize(`• ${b}`, 505);
      doc.text(wrapped, 44, sy);
      sy += wrapped.length * 16 + 12;
    });
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`NotesBazaar Licensed Full Copy • Product ID: ${prod.id} • Page ${sIdx + 3}`, 44, 812);
  });

  return Buffer.from(doc.output('arraybuffer'));
}

function ensureLaunchProductPdfs(store: DbStore) {
  ensureDirs();
  let mutated = false;

  // Ensure all 10 launch catalog products exist in the store
  for (const launchProd of LAUNCH_CATALOG_PRODUCTS) {
    const existing = store.products.find((p) => p.id === launchProd.id);
    if (!existing) {
      store.products.push({
        ...launchProd,
        driveFileId: '',
        isArchived: false,
        updatedAt: new Date().toISOString(),
      });
      mutated = true;
    }
  }

  for (const prod of store.products) {
    const safeId = String(prod.id || 'NB-ITEM').replace(/[^a-zA-Z0-9_-]/g, '_');
    const masterFileName = prod.localPdfFile || `${safeId}_master.pdf`;
    const masterPath = path.join(PRIVATE_PDF_DIR, path.basename(masterFileName));
    if (!fs.existsSync(masterPath)) {
      const buf = buildStudyPackPdfBuffer(prod, false);
      fs.writeFileSync(masterPath, buf);
      prod.localPdfFile = path.basename(masterFileName);
      prod.fileSizeLabel = formatByteSize(buf.length);
      prod.fileStatus = 'ready';
      prod.driveFileId = prod.driveFileId || `vault_${prod.localPdfFile}`;
      mutated = true;
    } else if (prod.fileStatus !== 'ready' || !prod.localPdfFile || prod.fileSizeLabel === 'Ready · PDF' || prod.fileSizeLabel === 'Ready · Free PDF') {
      const stat = fs.statSync(masterPath);
      prod.localPdfFile = path.basename(masterFileName);
      prod.fileSizeLabel = formatByteSize(stat.size);
      prod.fileStatus = 'ready';
      mutated = true;
    }

    const sampleFileName = `${safeId}_sample.pdf`;
    const samplePath = path.join(PUBLIC_SAMPLES_DIR, sampleFileName);
    if (!fs.existsSync(samplePath)) {
      const sampleBuf = buildStudyPackPdfBuffer(prod, true);
      fs.writeFileSync(samplePath, sampleBuf);
    }
  }

  if (mutated) saveDb(store);
}

function defaultCmsContent() {
  return {
    heroEyebrow: 'NotesBazaar Digital Study Library',
    heroTitle: 'Exam-Ready Digital Notes Built for Faster Revision',
    heroSubtitle:
      'Structured, concise, exam-oriented PDF study packs for SSC, UPSC, Railways, Banking, Computer Science, and State PSC aspirants.',
    heroPrimaryCta: 'Explore Study Catalog',
    heroSecondaryCta: 'Try Free Starter Packs',
    announcementEnabled: true,
    announcementText: 'Static GK 2026 (170+ Pages) at ₹99 + 2 Free Starter Packs available now',
    announcementLink: '/shop',
    featuredSectionTitle: 'Featured Exam Study Packs',
    featuredSectionSubtitle: 'Handpicked, exam-focused PDF notes designed for quick retention and revision.',
    bestsellerSectionTitle: 'Most Popular Bestsellers',
    latestSectionTitle: 'Latest Releases & Editions',
    collectionsHeading: 'Browse by Exam & Subject Collection',
    aboutHeading: 'Built for Focused, Clutter-Free Exam Preparation',
    aboutBody:
      'NotesBazaar creates concise, syllabus-aligned digital notes, revision handbooks, and formula sheets for serious competitive exam and university learners across India.',
    termsContent:
      'All digital study packs purchased on NotesBazaar are licensed for personal study use only. Unauthorized redistribution or resale is prohibited.',
    privacyContent:
      'We collect only the account and billing information necessary to verify orders, unlock your digital library, and provide customer support.',
    refundPolicyContent:
      'Because digital study materials are delivered instantly upon verified Razorpay payment, refunds are evaluated for duplicate charges or verified technical delivery issues.',
    supportEmail: process.env.ADMIN_EMAIL || 'support@notesbazaar.co',
    supportPhone: '',
    whatsappUrl: '',
    officeAddress: 'India (Digital-First Publishing Studio)',
    socialLinks: {
      youtube: '',
      telegram: '',
      instagram: '',
      twitter: '',
    },
    footerLinks: [
      { label: 'All Study Notes', url: '/shop' },
      { label: 'About NotesBazaar', url: '/about' },
      { label: 'Contact & Support', url: '/contact' },
      { label: 'Privacy Policy', url: '/privacy' },
      { label: 'Terms of Use', url: '/terms' },
    ],
    faqs: [
      {
        id: 'faq-1',
        question: 'How do I access my PDF notes after payment?',
        answer: 'Once Razorpay verifies your payment, your study pack unlocks immediately in My Library and on the Thank You confirmation screen.',
      },
      {
        id: 'faq-2',
        question: 'Can I preview notes before buying?',
        answer: 'Yes. Every paid study pack includes a free 2-page sample PDF preview directly on the product page.',
      },
      {
        id: 'faq-3',
        question: 'Are updates included if a study pack file is refreshed?',
        answer: 'Yes. Whenever NotesBazaar publishes a revised edition file for a product you own, your existing library entitlement continues to work.',
      },
    ],
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };
}

function defaultSeedDatabase(): DbStore {
  const now = new Date().toISOString();
  const baseCms = defaultCmsContent();
  return {
    users: [],
    adminUsers: [
      {
        uid: 'founder_owner_primary',
        email: 'yugalofficial63@gmail.com',
        displayName: 'Yugal (Founder & Owner)',
        role: 'owner',
        status: 'active',
        isFounder: true,
        invitedBy: 'system',
        createdAt: now,
        updatedAt: now,
      },
    ],
    products: LAUNCH_CATALOG_PRODUCTS.map((p) => ({
      ...p,
      slug: p.id.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      status: 'published',
      tags: (p.examSuitability || []).slice(0, 5),
      collections: p.isBestseller ? ['Bestsellers', 'Featured'] : ['Latest Uploads'],
      driveFileId: '',
      isArchived: false,
      updatedAt: now,
    })),
    orders: [],
    payments: [],
    entitlements: [],
    downloads: [],
    reviews: [],
    coupons: [
      {
        id: 'CPN-WELCOME10',
        code: 'WELCOME10',
        discountType: 'percent',
        discountValue: 10,
        minOrderAmount: 99,
        maxDiscount: 100,
        applicableProductId: 'ALL',
        applicableCategory: 'ALL',
        usageLimit: 500,
        perCustomerLimit: 1,
        firstOrderOnly: false,
        usedCount: 0,
        startsAt: '',
        expiresAt: '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    campaigns: [],
    tickets: [],
    processedWebhookEvents: [],
    webhookEvents: [],
    notifications: [],
    newsletterSubscribers: [],
    cms: {
      draft: baseCms,
      published: { ...baseCms },
      hasUnpublishedChanges: false,
      publishedAt: now,
      publishedBy: 'system',
    },
    fileLibraryMeta: {},
    operationalErrors: [],
    settings: {
      business_name: 'NotesBazaar',
      brand_tagline: 'Your Success Partner',
      currency: 'INR',
      tax_gst_number: '',
      tax_rate_percent: 0,
      invoice_prefix: 'NB-INV',
      hero_title: baseCms.heroTitle,
      hero_subtitle: baseCms.heroSubtitle,
      contact_email: process.env.ADMIN_EMAIL || 'support@notesbazaar.co',
      support_email: process.env.ADMIN_EMAIL || 'support@notesbazaar.co',
      website_url: process.env.APP_URL || 'http://localhost:3000',
      download_limit_default: 5,
      download_link_expiry_hours: 72,
      max_upload_size_mb: 50,
      default_product_status: 'draft',
      maintenance_mode: false,
      maintenance_message: 'NotesBazaar is undergoing brief scheduled maintenance. We will be back shortly.',
      allow_guest_checkout: true,
      notify_on_new_order: true,
      notify_on_payment_fail: true,
      notify_on_new_ticket: true,
      seo_default_title: 'NotesBazaar — Exam-Ready Digital Study Notes & PDFs',
      seo_default_description:
        'Download structured, concise, exam-oriented PDF study packs for SSC, UPSC, Railways, Banking, Computer Science, and State PSC exams.',
      enable_razorpay: true,
      announcement_enabled: true,
      announcement_text: baseCms.announcementText,
    },
    auditLogs: [],
  };
}

function loadDb(): DbStore {
  ensureDirs();
  let store: DbStore;
  const defaults = defaultSeedDatabase();
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
      store = {
        ...defaults,
        ...parsed,
        adminUsers: Array.isArray(parsed.adminUsers) && parsed.adminUsers.length > 0 ? parsed.adminUsers : defaults.adminUsers,
        processedWebhookEvents: Array.isArray(parsed.processedWebhookEvents) ? parsed.processedWebhookEvents : [],
        webhookEvents: Array.isArray(parsed.webhookEvents) ? parsed.webhookEvents : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        newsletterSubscribers: Array.isArray(parsed.newsletterSubscribers) ? parsed.newsletterSubscribers : [],
        cms: parsed.cms?.published ? parsed.cms : defaults.cms,
        fileLibraryMeta: parsed.fileLibraryMeta && typeof parsed.fileLibraryMeta === 'object' ? parsed.fileLibraryMeta : {},
        operationalErrors: Array.isArray(parsed.operationalErrors) ? parsed.operationalErrors : [],
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
      };
      ensureLaunchProductPdfs(store);
      return store;
    }
  } catch {}
  store = defaults;
  saveDb(store);
  ensureLaunchProductPdfs(store);
  return store;
}

function saveDb(db: DbStore) {
  ensureDirs();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

const db: DbStore = loadDb();
const revokedJtis = new Set<string>();
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'local';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = rateLimitBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests. Please wait a moment and try again.',
        data: null,
        error: 'RATE_LIMITED',
      });
    }
    bucket.count += 1;
    return next();
  };
}

interface EncryptedPaymentCreds {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  updatedAt?: string;
  updatedBy?: string;
}

function isPlaceholderKey(val: string): boolean {
  const s = String(val || '').trim();
  if (!s) return true;
  return /replace_with|dummy|placeholder|your_key|your_razorpay|your_webhook|changeme|example|^rzp_(test|live)_x+$/i.test(s);
}

function deriveVaultKey(): Buffer {
  return crypto.createHash('sha256').update(`nb-payment-vault::${TOKEN_SECRET}`).digest();
}

function loadEncryptedPaymentCreds(): EncryptedPaymentCreds | null {
  try {
    if (!fs.existsSync(PAYMENT_CREDS_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(PAYMENT_CREDS_FILE, 'utf-8'));
    if (!raw?.iv || !raw?.tag || !raw?.data) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      deriveVaultKey(),
      Buffer.from(raw.iv, 'hex')
    );
    decipher.setAuthTag(Buffer.from(raw.tag, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(raw.data, 'hex')),
      decipher.final(),
    ]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    return {
      keyId: String(parsed.keyId || '').trim(),
      keySecret: String(parsed.keySecret || '').trim(),
      webhookSecret: String(parsed.webhookSecret || '').trim(),
      updatedAt: parsed.updatedAt || '',
      updatedBy: parsed.updatedBy || '',
    };
  } catch {
    return null;
  }
}

function saveEncryptedPaymentCreds(creds: EncryptedPaymentCreds | null) {
  ensureDirs();
  if (!creds) {
    if (fs.existsSync(PAYMENT_CREDS_FILE)) fs.unlinkSync(PAYMENT_CREDS_FILE);
    return;
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(creds), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  fs.writeFileSync(
    PAYMENT_CREDS_FILE,
    JSON.stringify({ iv: iv.toString('hex'), tag: tag.toString('hex'), data: encrypted.toString('hex') }, null, 2),
    { encoding: 'utf8', mode: 0o600 }
  );
}

function getRazorpayConfig() {
  const vault = loadEncryptedPaymentCreds();
  const envKeyId = (process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '').trim();
  const envKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const envWebhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

  const hasVaultReal = Boolean(vault && !isPlaceholderKey(vault.keyId) && !isPlaceholderKey(vault.keySecret));
  const hasEnvReal = Boolean(!isPlaceholderKey(envKeyId) && !isPlaceholderKey(envKeySecret));

  const keyId = hasVaultReal
    ? vault!.keyId
    : hasEnvReal
      ? envKeyId
      : (vault?.keyId || envKeyId || DUMMY_RAZORPAY_KEY_ID);
  const keySecret = hasVaultReal ? vault!.keySecret : hasEnvReal ? envKeySecret : '';
  const webhookSecretRaw =
    vault && !isPlaceholderKey(vault.webhookSecret)
      ? vault.webhookSecret
      : !isPlaceholderKey(envWebhookSecret)
        ? envWebhookSecret
        : '';

  const validPrefix = keyId.startsWith('rzp_live_') || keyId.startsWith('rzp_test_');
  const liveReady = Boolean(validPrefix && !isPlaceholderKey(keyId) && !isPlaceholderKey(keySecret));
  const source: 'admin_vault' | 'env' | 'placeholder' = hasVaultReal
    ? 'admin_vault'
    : hasEnvReal
      ? 'env'
      : 'placeholder';

  return {
    keyId,
    keySecret,
    webhookSecret: webhookSecretRaw,
    mode: liveReady ? (keyId.startsWith('rzp_live_') ? 'live' : 'test') : 'unconfigured',
    liveReady,
    isPlaceholder: !liveReady,
    source,
    updatedAt: vault?.updatedAt || '',
    updatedBy: vault?.updatedBy || '',
  };
}

function timingSafeHexCompare(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function hashPassword(password: string, salt?: string): string {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, s, 64).toString('hex');
  return `scrypt$${s}$${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const candidate = hashPassword(password, parts[1]);
  return timingSafeHexCompare(candidate, stored);
}

function createSignedToken(payload: Record<string, any>, ttlMs = SESSION_TTL_MS): string {
  const body = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + ttlMs,
    jti: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
}

function verifySignedToken(token: string): any | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('hex');
  if (!timingSafeHexCompare(expected, sig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || Date.now() > Number(parsed.exp) || revokedJtis.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function resolveProductAlias(id: string): string {
  if (id === 'prod_static_gk_2026' || id === 'static-gk-2026') return 'NB-STATIC-GK-2026';
  return id;
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function logAudit(
  actorEmail: string,
  action: string,
  details: any,
  meta?: {
    actorRole?: AdminRole | 'system' | 'customer';
    targetType?: string;
    targetId?: string;
    previousValue?: string;
    newValue?: string;
    reason?: string;
  }
) {
  db.auditLogs.push({
    id: genId('LOG'),
    userEmail: actorEmail,
    actorRole: meta?.actorRole || (FOUNDER_ADMINS.includes(actorEmail.toLowerCase()) ? 'owner' : 'system'),
    action,
    targetType: meta?.targetType || '',
    targetId: meta?.targetId || '',
    previousValue: meta?.previousValue || '',
    newValue: meta?.newValue || '',
    reason: meta?.reason || '',
    details: typeof details === 'string' ? details : JSON.stringify(details),
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 1500) db.auditLogs = db.auditLogs.slice(-1500);
}

function pushNotification(
  type: 'order_paid' | 'payment_failed' | 'refund' | 'new_customer' | 'upload_error' | 'webhook_error' | 'support_ticket' | 'system',
  severity: 'info' | 'success' | 'warning' | 'error',
  title: string,
  message: string,
  relatedId?: string,
  module?: string
) {
  db.notifications.unshift({
    id: genId('NTF'),
    type,
    severity,
    title,
    message,
    relatedId: relatedId || '',
    module: module || 'overview',
    read: false,
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 300) db.notifications = db.notifications.slice(0, 300);
}

function recordOperationalError(source: string, message: string) {
  db.operationalErrors.unshift({
    id: genId('ERR'),
    source,
    message: String(message || '').slice(0, 500),
    createdAt: new Date().toISOString(),
  });
  if (db.operationalErrors.length > 200) db.operationalErrors = db.operationalErrors.slice(0, 200);
}

function resolveUserAdminRole(email: string, uid?: string): AdminRole | null {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return null;
  if (FOUNDER_ADMINS.includes(cleanEmail)) return 'owner';
  const rec = db.adminUsers.find(
    (a) =>
      a.status !== 'disabled' &&
      ((uid && a.uid === uid) || String(a.email || '').trim().toLowerCase() === cleanEmail)
  );
  if (rec) return normalizeAdminRole(rec.role);
  return null;
}

function serializeUser(u: any) {
  const cleanEmail = String(u.email || '').toLowerCase();
  const purchasedNotes = Array.from(
    new Set(
      db.entitlements
        .filter((e) => e.userEmail.toLowerCase() === cleanEmail && e.status === 'active')
        .map((e) => e.productId)
    )
  );
  const paidOrders = db.orders.filter(
    (o) => String(o.user_email || '').toLowerCase() === cleanEmail && o.status === 'paid'
  );
  const totalSpentInr = paidOrders.reduce((sum, o) => sum + Number(o.amount || 0), 0);
  const lastOrderAt = paidOrders.length > 0 ? paidOrders[paidOrders.length - 1].created_at : undefined;
  const adminRole = resolveUserAdminRole(cleanEmail, u.uid) || (u.role === 'admin' ? 'owner' : null);

  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    role: adminRole ? 'admin' : 'user',
    ...(adminRole ? { adminRole } : {}),
    status: u.status || 'active',
    emailVerified: Boolean(u.emailVerified),
    purchasedNotes,
    verifiedOrderCount: paidOrders.length,
    totalSpentInr,
    lastOrderAt,
    internalNotes: u.internalNotes || '',
    membershipType: u.membershipType || 'none',
    membershipExpiry: u.membershipExpiry,
    referralCode: u.referralCode,
    phone: u.phone || '',
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

// Cryptographic Firebase ID Token verification using Google's public x509 certificates (zero IAM needed)
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  if (!resp.ok) throw new Error('Unable to fetch Firebase public signing certificates.');
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = (maxAgeMatch ? Number(maxAgeMatch[1]) : 3600) * 1000;
  cachedGoogleCerts = { certs, expiresAt: Date.now() + Math.min(ttlMs, 6 * 3600 * 1000) };
  return certs;
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  role: 'admin' | 'user';
}

async function verifyFirebaseIdToken(rawToken: string): Promise<VerifiedFirebaseIdentity | null> {
  if (!rawToken || !FIREBASE_PROJECT_ID) return null;
  const parts = rawToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    if (Number(payload.exp || 0) <= nowSec) return null;
    if (Number(payload.iat || 0) > nowSec + 300) return null;

    const certs = await getGoogleSecureTokenCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signatureValid = verifier.verify(certPem, Buffer.from(parts[2], 'base64url'));
    if (!signatureValid) return null;

    const email = String(payload.email || '').trim().toLowerCase();
    const emailVerified = Boolean(payload.email_verified);
    const resolvedAdminRole = emailVerified ? resolveUserAdminRole(email, String(payload.sub)) : null;
    const isAdmin = Boolean(resolvedAdminRole);

    return {
      uid: String(payload.sub),
      email,
      displayName: String(payload.name || email.split('@')[0] || 'Student').slice(0, 120),
      emailVerified,
      role: isAdmin ? 'admin' : 'user',
    };
  } catch {
    return null;
  }
}

function upsertFirebaseUserInLocalStore(fbUser: VerifiedFirebaseIdentity) {
  let user = db.users.find((u) => u.uid === fbUser.uid || (fbUser.email && u.email.toLowerCase() === fbUser.email));
  const now = new Date().toISOString();
  if (!user) {
    user = {
      uid: fbUser.uid,
      email: fbUser.email,
      displayName: fbUser.displayName,
      passwordHash: '',
      role: fbUser.role,
      status: 'active',
      emailVerified: fbUser.emailVerified,
      membershipType: 'none',
      referralCode: `NB-${fbUser.uid.slice(-6).toUpperCase()}`,
      phone: '',
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    saveDb(db);
  } else {
    if (fbUser.role === 'admin' && user.role !== 'admin') user.role = 'admin';
    if (fbUser.emailVerified) user.emailVerified = true;
    user.updatedAt = now;
  }
  return user;
}

async function resolveAuthUser(sessionToken: string, bearerToken?: string) {
  if (bearerToken) {
    const fb = await verifyFirebaseIdToken(bearerToken);
    if (fb) return upsertFirebaseUserInLocalStore(fb);
    try {
      return requireUser(bearerToken);
    } catch {
      // Fall through to cookie / explicit sessionToken
    }
  }
  if (sessionToken) {
    try {
      return requireUser(sessionToken);
    } catch {
      return null;
    }
  }
  return null;
}

async function requireAuthUser(sessionToken: string, bearerToken?: string) {
  const user = await resolveAuthUser(sessionToken, bearerToken);
  if (!user) throw new Error('Authentication required. Please sign in to continue.');
  if (user.status === 'suspended') throw new Error('This account has been suspended.');
  return user;
}

async function requireAuthAdmin(sessionToken: string, bearerToken?: string): Promise<any & { adminRole: AdminRole }> {
  const user = await requireAuthUser(sessionToken, bearerToken);
  const resolvedRole = resolveUserAdminRole(user.email, user.uid) || (user.role === 'admin' ? 'owner' : null);
  const isAdmin = Boolean(resolvedRole) && Boolean(user.emailVerified !== false);
  if (!isAdmin || !resolvedRole) throw new Error('Administrator privileges required.');
  const adminRec = db.adminUsers.find((a) => String(a.email || '').toLowerCase() === String(user.email || '').toLowerCase());
  if (adminRec) {
    if (adminRec.status === 'disabled' && !FOUNDER_ADMINS.includes(String(user.email || '').toLowerCase())) {
      throw new Error('This administrator account has been disabled.');
    }
    adminRec.lastActiveAt = new Date().toISOString();
  }
  return { ...user, adminRole: resolvedRole };
}

async function requireAdminPermission(
  sessionToken: string,
  bearerToken: string | undefined,
  permission: AdminPermission
): Promise<any & { adminRole: AdminRole }> {
  const admin = await requireAuthAdmin(sessionToken, bearerToken);
  if (!hasAdminPermission(admin.adminRole, permission)) {
    throw new Error(`Insufficient role permissions (${admin.adminRole}) for action: ${permission}.`);
  }
  return admin;
}

function requireUser(token: string) {
  const decoded = verifySignedToken(token);
  if (!decoded) throw new Error('Authentication required. Please sign in to continue.');
  const user = db.users.find((u) => u.uid === decoded.uid && u.email.toLowerCase() === String(decoded.email).toLowerCase());
  if (!user || user.status === 'suspended') throw new Error('Session expired or account unavailable.');
  return user;
}

function computeAuthoritativePricing(
  productId: string,
  couponCode?: string,
  planId?: 'standard' | 'pro_bundle',
  tipAmount?: number,
  customerEmail?: string
) {
  const canonicalId = resolveProductAlias(productId);
  const prod = db.products.find((p) => p.id === canonicalId || p.id === productId);
  if (!prod) throw new Error('Product not found in catalog.');
  const nowMs = Date.now();
  const isScheduledFuture = prod.status === 'scheduled' && prod.publishAt && new Date(prod.publishAt).getTime() > nowMs;
  if (prod.isArchived || prod.isEnabled === false || prod.status === 'draft' || prod.status === 'archived' || isScheduledFuture) {
    throw new Error('This product is currently unavailable.');
  }

  const resolvedPlan: 'standard' | 'pro_bundle' = planId === 'pro_bundle' ? 'pro_bundle' : 'standard';
  const basePrice = Math.max(0, Math.round(Number(prod.price || 0))) + (resolvedPlan === 'pro_bundle' ? 99 : 0);
  const cleanTip = Math.max(0, Math.min(5000, Math.round(Number(tipAmount || 0))));
  let discountAmount = 0;
  let appliedCoupon: string | null = null;

  if (couponCode && couponCode.trim()) {
    const clean = couponCode.trim().toUpperCase();
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === clean);
    if (!coupon) throw new Error('Invalid or expired coupon code.');
    if (!coupon.isActive) throw new Error('This coupon code is inactive.');
    if (coupon.startsAt && new Date(coupon.startsAt).getTime() > nowMs) {
      throw new Error('This coupon promotion has not started yet.');
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < nowMs) {
      throw new Error('This coupon code has expired.');
    }
    if (coupon.usageLimit > 0 && Number(coupon.usedCount || 0) >= Number(coupon.usageLimit)) {
      throw new Error('Coupon redemption limit reached.');
    }
    if (coupon.minOrderAmount > 0 && basePrice < coupon.minOrderAmount) {
      throw new Error(`Minimum order of ₹${coupon.minOrderAmount} required for this coupon.`);
    }
    if (
      coupon.applicableProductId &&
      coupon.applicableProductId !== 'ALL' &&
      resolveProductAlias(coupon.applicableProductId) !== canonicalId
    ) {
      throw new Error('This coupon does not apply to the selected product.');
    }
    if (
      coupon.applicableCategory &&
      coupon.applicableCategory !== 'ALL' &&
      String(prod.category || '').toLowerCase() !== String(coupon.applicableCategory).toLowerCase()
    ) {
      throw new Error(`This coupon applies only to ${coupon.applicableCategory} study packs.`);
    }

    const cleanCustomer = String(customerEmail || '').trim().toLowerCase();
    if (cleanCustomer) {
      if (coupon.firstOrderOnly) {
        const priorPaid = db.orders.some(
          (o) => String(o.user_email || '').toLowerCase() === cleanCustomer && o.status === 'paid'
        );
        if (priorPaid) throw new Error('This coupon is valid for first-time buyers only.');
      }
      if (coupon.perCustomerLimit && Number(coupon.perCustomerLimit) > 0) {
        const customerUses = db.orders.filter(
          (o) =>
            String(o.user_email || '').toLowerCase() === cleanCustomer &&
            o.status === 'paid' &&
            String(o.coupon_code || '').toUpperCase() === clean
        ).length;
        if (customerUses >= Number(coupon.perCustomerLimit)) {
          throw new Error(`You have already reached the usage limit (${coupon.perCustomerLimit}) for this coupon.`);
        }
      }
    }

    if (coupon.discountType === 'percent') {
      discountAmount = Math.round((basePrice * Number(coupon.discountValue || 0)) / 100);
      if (coupon.maxDiscount > 0) discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
    } else {
      discountAmount = Math.round(Number(coupon.discountValue || 0));
    }
    discountAmount = Math.max(0, Math.min(discountAmount, basePrice));
    appliedCoupon = clean;
  }

  return {
    product: prod,
    planId: resolvedPlan,
    basePrice,
    discountAmount,
    tipAmount: cleanTip,
    finalAmount: Math.max(0, Math.round(basePrice - discountAmount + cleanTip)),
    appliedCoupon,
  };
}

function grantEntitlement(userId: string, userEmail: string, productId: string, orderId: string, downloadLimit = 5) {
  const canonical = resolveProductAlias(productId);
  const existing = db.entitlements.find(
    (e) => e.userEmail.toLowerCase() === userEmail.toLowerCase() && e.productId === canonical && e.status === 'active'
  );
  if (existing) return existing;
  const ent = {
    entitlementId: genId('ENT'),
    userId,
    userEmail: userEmail.toLowerCase(),
    productId: canonical,
    orderId,
    status: 'active',
    downloadCount: 0,
    downloadLimit,
    grantedAt: new Date().toISOString(),
    lastDownloadedAt: '',
  };
  db.entitlements.push(ent);
  return ent;
}

function recalculateRating(productId: string) {
  const canonical = resolveProductAlias(productId);
  const prodReviews = db.reviews.filter((r) => r.productId === canonical);
  const count = prodReviews.length;
  const avg = count > 0 ? Math.round((prodReviews.reduce((s, r) => s + Number(r.rating || 5), 0) / count) * 10) / 10 : 0;
  const prod = db.products.find((p) => p.id === canonical);
  if (prod) {
    prod.rating = avg;
    prod.reviewsCount = count;
  }
  return { rating: avg, reviewsCount: count };
}

function buildHealthStatus() {
  const rzp = getRazorpayConfig();
  const flagship = db.products.find((p) => p.id === 'NB-STATIC-GK-2026');
  return {
    healthy: true,
    backendType: 'local_express',
    totalTabs: 16,
    missingTabs: [],
    razorpayConfigured: rzp.liveReady,
    razorpayIsPlaceholder: rzp.isPlaceholder,
    razorpaySource: rzp.source,
    razorpayMode: rzp.mode,
    razorpayWebhookConfigured: Boolean(rzp.webhookSecret),
    flagshipProductReady: Boolean(flagship),
    flagshipPdfAttached: Boolean(flagship && flagship.fileStatus === 'ready'),
    checkedAt: new Date().toISOString(),
  };
}

function getDirStats(dirPath: string): { count: number; bytes: number } {
  ensureDirs();
  try {
    const entries = fs.readdirSync(dirPath);
    let count = 0;
    let bytes = 0;
    for (const name of entries) {
      const full = path.join(dirPath, name);
      const st = fs.statSync(full);
      if (st.isFile()) {
        count += 1;
        bytes += st.size;
      }
    }
    return { count, bytes };
  } catch {
    return { count: 0, bytes: 0 };
  }
}

function scanAllDigitalFiles() {
  ensureDirs();
  const assets: any[] = [];
  const folders: Array<{
    key: 'private_vault' | 'public_samples' | 'public_covers';
    dir: string;
    isPrivate: boolean;
  }> = [
    { key: 'private_vault', dir: PRIVATE_PDF_DIR, isPrivate: true },
    { key: 'public_samples', dir: PUBLIC_SAMPLES_DIR, isPrivate: false },
    { key: 'public_covers', dir: PUBLIC_COVERS_DIR, isPrivate: false },
  ];

  for (const f of folders) {
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(f.dir);
    } catch {
      entries = [];
    }
    for (const storedName of entries) {
      const fullPath = path.join(f.dir, storedName);
      let st: fs.Stats;
      try {
        st = fs.statSync(fullPath);
        if (!st.isFile()) continue;
      } catch {
        continue;
      }
      const ext = path.extname(storedName).replace('.', '').toUpperCase() || 'FILE';
      const linked = db.products.filter((prod) => {
        if (f.key === 'private_vault') {
          const inVersions = Array.isArray(prod.fileVersions) && prod.fileVersions.some((v: any) => v.storedName === storedName);
          return prod.localPdfFile === storedName || inVersions;
        }
        if (f.key === 'public_samples') {
          const safeId = String(prod.id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
          return storedName === `${safeId}_sample.pdf`;
        }
        if (f.key === 'public_covers') {
          const url = `/api/covers/${encodeURIComponent(storedName)}`;
          return Array.isArray(prod.previewImages) && prod.previewImages.some((u: string) => u.includes(storedName) || u === url);
        }
        return false;
      });
      const metaKey = `${f.key}/${storedName}`;
      const meta = db.fileLibraryMeta[metaKey];
      const previewUrl =
        f.key === 'public_covers'
          ? `/api/covers/${encodeURIComponent(storedName)}`
          : `/api/admin/files/preview/${f.key}/${encodeURIComponent(storedName)}`;
      assets.push({
        id: metaKey,
        storedName,
        fileName: meta?.originalName || linked[0]?.fileName || storedName,
        folder: f.key,
        category: meta?.category || linked[0]?.category || (f.key === 'public_covers' ? 'Cover Images' : f.key === 'public_samples' ? 'Free Samples' : 'Private Vault'),
        fileType: ext,
        sizeBytes: st.size,
        sizeLabel: formatByteSize(st.size),
        isPrivate: f.isPrivate,
        linkedProductIds: linked.map((p) => p.id),
        linkedProductTitles: linked.map((p) => p.title),
        isUnused: linked.length === 0,
        previewUrl,
        uploadedBy: meta?.uploadedBy || 'system',
        updatedAt: st.mtime.toISOString(),
      });
    }
  }
  return assets.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

async function executeLegitimateOrderRefund(order: any, reason: string, admin: any) {
  const cleanReason = String(reason || '').trim().slice(0, 300);
  if (!cleanReason) throw new Error('A clear refund reason is required for audit compliance.');
  if (order.status === 'refunded') throw new Error('This order has already been refunded.');
  if (order.status !== 'paid') throw new Error('Only verified paid orders can be refunded.');

  const now = new Date().toISOString();
  const prevStatus = order.status;

  if (Number(order.amount || 0) === 0 || String(order.payment_id || '').startsWith('FREE-')) {
    order.status = 'refunded';
    order.delivery_status = 'revoked';
    order.refund_status = 'processed';
    order.refund_id = genId('RFND-FREE');
    order.refund_reason = cleanReason;
    order.refund_amount = 0;
    order.refunded_at = now;
    order.updated_at = now;
    order.audit_history = [
      ...(Array.isArray(order.audit_history) ? order.audit_history : []),
      { timestamp: now, actor: admin.email, action: 'FREE_ORDER_REVOKED', fromStatus: prevStatus, toStatus: 'refunded', reason: cleanReason },
    ];
    const ent = db.entitlements.find((e) => e.orderId === order.id && e.status === 'active');
    if (ent) ent.status = 'revoked';
    logAudit(admin.email, 'ORDER_REFUNDED', `Free order ${order.id} revoked`, {
      actorRole: admin.adminRole,
      targetType: 'order',
      targetId: order.id,
      previousValue: prevStatus,
      newValue: 'refunded',
      reason: cleanReason,
    });
    saveDb(db);
    return { orderId: order.id, refundId: order.refund_id, refundStatus: 'processed', mode: 'free_revocation' };
  }

  // PAID ORDER: Must execute real Razorpay Refund API — never fabricate a Razorpay refund
  const cfg = getRazorpayConfig();
  if (!cfg.liveReady || !cfg.keyId || !cfg.keySecret) {
    throw new Error(
      'RAZORPAY_NOT_CONFIGURED: Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment variables to process real Razorpay refunds. NotesBazaar never simulates refunds.'
    );
  }
  if (!order.payment_id || !String(order.payment_id).startsWith('pay_')) {
    throw new Error('Order does not contain a valid Razorpay payment ID (pay_...) required by Razorpay Refunds API.');
  }

  const authHeader = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
  const rzpResp = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(order.payment_id)}/refund`, {
    method: 'POST',
    headers: { Authorization: `Basic ${authHeader}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: Math.round(Number(order.amount || 0) * 100),
      speed: 'normal',
      notes: {
        orderId: order.id,
        reason: cleanReason,
        initiatedBy: admin.email,
      },
    }),
  });
  const rzpData = await rzpResp.json().catch(() => ({}));
  if (!rzpResp.ok || !rzpData?.id) {
    const errMsg = rzpData?.error?.description || `Razorpay Refund API rejected the request (HTTP ${rzpResp.status}).`;
    recordOperationalError('razorpay_refund', `${order.id}: ${errMsg}`);
    saveDb(db);
    throw new Error(errMsg);
  }

  const rzpRefundId = String(rzpData.id);
  const rzpRefundStatus: 'requested' | 'processed' = rzpData.status === 'processed' ? 'processed' : 'requested';

  order.status = 'refunded';
  order.delivery_status = 'revoked';
  order.refund_status = rzpRefundStatus;
  order.refund_id = rzpRefundId;
  order.refund_reason = cleanReason;
  order.refund_amount = Number(order.amount || 0);
  order.refunded_at = now;
  order.updated_at = now;
  order.audit_history = [
    ...(Array.isArray(order.audit_history) ? order.audit_history : []),
    { timestamp: now, actor: admin.email, action: 'RAZORPAY_REFUND_INITIATED', fromStatus: prevStatus, toStatus: 'refunded', reason: `${cleanReason} (Razorpay: ${rzpRefundId}, ${rzpRefundStatus})` },
  ];

  const ent = db.entitlements.find((e) => e.orderId === order.id && e.status === 'active');
  if (ent) ent.status = 'revoked';

  pushNotification(
    'refund',
    'warning',
    `Refund ${rzpRefundStatus === 'processed' ? 'Completed' : 'Requested'}: ₹${order.amount}`,
    `Order ${order.id} (${order.user_email}) refunded via Razorpay (${rzpRefundId}). Reason: ${cleanReason}`,
    order.id,
    'orders'
  );
  logAudit(admin.email, 'ORDER_REFUNDED', `Order ${order.id} refunded via Razorpay (${rzpRefundId}, status=${rzpRefundStatus})`, {
    actorRole: admin.adminRole,
    targetType: 'order',
    targetId: order.id,
    previousValue: prevStatus,
    newValue: `refunded (${rzpRefundStatus})`,
    reason: cleanReason,
  });
  saveDb(db);
  return { orderId: order.id, refundId: rzpRefundId, refundStatus: rzpRefundStatus, razorpayResponse: rzpData };
}

async function handleUnifiedAction(action: string, token: string, payload: Record<string, any>, bearerToken = '') {
  const p = payload || {};
  switch (action) {
    case 'health':
      return { message: 'NotesBazaar API is online.', data: buildHealthStatus() };

    case 'initialize':
      saveDb(db);
      return { message: 'Local store verified and ready.', data: buildHealthStatus() };

    case 'getProducts': {
      const includeDisabled = Boolean(p.includeDisabled);
      const nowMs = Date.now();
      const products = db.products
        .filter((prod) => {
          if (includeDisabled) return true;
          if (prod.isArchived || prod.isEnabled === false || prod.status === 'draft' || prod.status === 'archived') return false;
          if (prod.status === 'scheduled' && prod.publishAt && new Date(prod.publishAt).getTime() > nowMs) return false;
          return true;
        })
        .map((prod) => ({ ...prod, fileUrl: '' }));
      return { message: 'Products loaded.', data: { products } };
    }

    case 'getProduct': {
      const id = resolveProductAlias(String(p.productId || p.id || ''));
      const prod = db.products.find((pr) => pr.id === id || pr.id === p.productId);
      if (!prod) throw new Error('Product not found.');
      const reviews = db.reviews
        .filter((r) => r.productId === prod.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return { message: 'Product loaded.', data: { product: { ...prod, fileUrl: '' }, reviews } };
    }

    case 'getPublicSettings': {
      const rzp = getRazorpayConfig();
      const activeCampaign = db.campaigns.find(
        (c) => c.isActive && (!c.expiresAt || new Date(c.expiresAt).getTime() > Date.now())
      );
      return {
        message: 'Settings loaded.',
        data: {
          settings: {
            ...db.settings,
            razorpay_key: rzp.keyId,
            razorpay_mode: rzp.mode,
            razorpay_configured: rzp.liveReady,
            ...(activeCampaign
              ? {
                  campaign_title: activeCampaign.title,
                  campaign_expires_at: activeCampaign.expiresAt,
                  campaign_product_id: activeCampaign.productId,
                  promo_code: activeCampaign.couponCode,
                }
              : {}),
          },
        },
      };
    }

    case 'getReviews': {
      const id = resolveProductAlias(String(p.productId || ''));
      const reviews = db.reviews
        .filter((r) => r.productId === id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return { message: 'Reviews loaded.', data: { reviews } };
    }

    case 'register': {
      const email = String(p.email || '').trim().toLowerCase();
      const password = String(p.password || '');
      const displayName = String(p.displayName || p.name || '').trim() || email.split('@')[0];
      if (!email || !email.includes('@')) throw new Error('Please enter a valid email address.');
      if (password.length < 8) throw new Error('Password must be at least 8 characters long.');
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        throw new Error('An account with this email already exists. Please sign in instead.');
      }
      const uid = genId('USR');
      const isFounder = FOUNDER_ADMINS.includes(email);
      const role = isFounder ? 'admin' : 'user';
      const now = new Date().toISOString();
      const verifyBundle = generateEmailVerificationBundle();
      const user: any = {
        uid,
        email,
        displayName,
        passwordHash: hashPassword(password),
        role,
        status: 'active',
        emailVerified: isFounder,
        emailVerifyTokenHash: isFounder ? '' : verifyBundle.tokenHash,
        emailVerifyCodeHash: isFounder ? '' : verifyBundle.codeHash,
        emailVerifyExpiresAt: isFounder ? 0 : verifyBundle.expiresAt,
        emailVerifySentAt: Date.now(),
        membershipType: 'none',
        referralCode: `NB-${uid.slice(-6)}`,
        phone: String(p.phone || '').slice(0, 20),
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      pushNotification('new_customer', 'info', 'New Student Registered', `${displayName} (${email}) joined NotesBazaar.`, uid, 'customers');
      logAudit(email, 'USER_REGISTER', 'Account created', { actorRole: 'customer', targetType: 'customer', targetId: uid });
      saveDb(db);
      const sessionToken = createSignedToken({ uid, email, role });
      const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
      return {
        message: isFounder
          ? 'Founder account created successfully.'
          : 'Account created! Please verify your email address to complete setup.',
        data: {
          token: sessionToken,
          user: serializeUser(user),
          verificationRequired: !user.emailVerified,
          ...(!user.emailVerified && !smtpConfigured
            ? {
                verificationToken: verifyBundle.verificationToken,
                verificationCode: verifyBundle.verificationCode,
                verificationUrl: verifyBundle.verificationUrl,
              }
            : {}),
        },
      };
    }

    case 'login': {
      const email = String(p.email || '').trim().toLowerCase();
      const password = String(p.password || '');
      const requireAdminRole = Boolean(p.requireAdmin);
      if (!email || !password) throw new Error('Email and password are required.');

      let user = db.users.find((u) => u.email.toLowerCase() === email);
      // Allow first-time founder admin account bootstrap in local preview if no founder exists yet
      if (!user && requireAdminRole && FOUNDER_ADMINS.includes(email) && password.length >= 8) {
        const uid = genId('ADM');
        user = {
          uid,
          email,
          displayName: 'NotesBazaar Admin',
          passwordHash: hashPassword(password),
          role: 'admin',
          status: 'active',
          emailVerified: true,
          membershipType: 'none',
          referralCode: `NB-${uid.slice(-6)}`,
          phone: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        db.users.push(user);
        logAudit(email, 'FOUNDER_ADMIN_INITIALIZED', 'Founder admin credentials initialized');
        saveDb(db);
      }

      if (!user || !verifyPassword(password, user.passwordHash)) {
        logAudit(email, 'LOGIN_FAILED', 'Invalid email or password');
        saveDb(db);
        throw new Error('Invalid email or password.');
      }
      if (user.status === 'suspended') throw new Error('This account has been suspended.');

      const isAdmin = FOUNDER_ADMINS.includes(email) || user.role === 'admin';
      if (requireAdminRole && !isAdmin) {
        logAudit(email, 'ADMIN_LOGIN_DENIED', 'Non-admin tried admin login');
        saveDb(db);
        throw new Error('This account does not have administrator privileges.');
      }

      user.role = isAdmin ? 'admin' : 'user';
      user.updatedAt = new Date().toISOString();
      logAudit(email, requireAdminRole ? 'ADMIN_LOGIN' : 'USER_LOGIN', 'Signed in');
      saveDb(db);
      const sessionToken = createSignedToken({ uid: user.uid, email: user.email, role: user.role });
      return {
        message: 'Signed in successfully.',
        data: {
          token: sessionToken,
          user: serializeUser(user),
          verificationRequired: !user.emailVerified,
        },
      };
    }

    case 'logout': {
      const decoded = verifySignedToken(token) || (bearerToken ? verifySignedToken(bearerToken) : null);
      if (decoded?.jti) revokedJtis.add(decoded.jti);
      return { message: 'Signed out successfully.', data: { loggedOut: true } };
    }

    case 'getMe': {
      const user = await requireAuthUser(token, bearerToken);
      return { message: 'Session active.', data: { user: serializeUser(user) } };
    }

    case 'verifyEmail': {
      const rawToken = String(p.verificationToken || p.token || '').trim();
      const rawCode = String(p.code || '').trim().toUpperCase();
      const rawEmail = String(p.email || '').trim().toLowerCase();
      const authUser = await resolveAuthUser(token, bearerToken);

      let matchedUser: any = null;
      if (rawToken) {
        const hashed = hashSecretToken(rawToken);
        matchedUser = db.users.find(
          (u) =>
            u.emailVerifyTokenHash &&
            timingSafeHexCompare(String(u.emailVerifyTokenHash), hashed) &&
            Number(u.emailVerifyExpiresAt || 0) > Date.now()
        );
      } else if (rawCode) {
        const targetEmail = rawEmail || authUser?.email?.toLowerCase() || '';
        if (!targetEmail) throw new Error('Email address is required when verifying with a code.');
        const hashedCode = hashSecretToken(rawCode);
        matchedUser = db.users.find(
          (u) =>
            u.email.toLowerCase() === targetEmail &&
            u.emailVerifyCodeHash &&
            timingSafeHexCompare(String(u.emailVerifyCodeHash), hashedCode) &&
            Number(u.emailVerifyExpiresAt || 0) > Date.now()
        );
      } else {
        throw new Error('Verification token or 6-character code is required.');
      }

      if (!matchedUser) {
        throw new Error('Verification link or code is invalid or expired. Please request a fresh code.');
      }

      matchedUser.emailVerified = true;
      matchedUser.emailVerifyTokenHash = '';
      matchedUser.emailVerifyCodeHash = '';
      matchedUser.emailVerifyExpiresAt = 0;
      matchedUser.updatedAt = new Date().toISOString();
      logAudit(matchedUser.email, 'EMAIL_VERIFIED', 'User verified email address', {
        actorRole: 'customer',
        targetType: 'customer',
        targetId: matchedUser.uid,
      });
      saveDb(db);
      return {
        message: 'Email address verified successfully.',
        data: { verified: true, user: serializeUser(matchedUser) },
      };
    }

    case 'resendVerification': {
      const authUser = await resolveAuthUser(token, bearerToken);
      const email = String(authUser?.email || p.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) throw new Error('Please enter a valid email address.');
      const user = db.users.find((u) => u.email.toLowerCase() === email);
      if (!user) {
        return {
          message: 'If an unverified account exists for this email, a fresh verification code has been issued.',
          data: { sent: true },
        };
      }
      if (user.emailVerified) {
        return {
          message: 'This email address is already verified.',
          data: { sent: false, alreadyVerified: true, user: serializeUser(user) },
        };
      }
      const lastSent = Number(user.emailVerifySentAt || 0);
      if (lastSent > 0 && Date.now() - lastSent < 15_000) {
        throw new Error('Please wait a few seconds before requesting another verification code.');
      }
      const verifyBundle = generateEmailVerificationBundle();
      user.emailVerifyTokenHash = verifyBundle.tokenHash;
      user.emailVerifyCodeHash = verifyBundle.codeHash;
      user.emailVerifyExpiresAt = verifyBundle.expiresAt;
      user.emailVerifySentAt = Date.now();
      user.updatedAt = new Date().toISOString();
      logAudit(user.email, 'EMAIL_VERIFICATION_RESENT', 'New verification token issued');
      saveDb(db);
      const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
      return {
        message: 'A new email verification link and code have been generated.',
        data: {
          sent: true,
          ...(!smtpConfigured
            ? {
                verificationToken: verifyBundle.verificationToken,
                verificationCode: verifyBundle.verificationCode,
                verificationUrl: verifyBundle.verificationUrl,
              }
            : {}),
        },
      };
    }

    case 'requestPasswordReset': {
      const email = String(p.email || '').trim().toLowerCase();
      const user = db.users.find((u) => u.email.toLowerCase() === email);
      let devToken: string | undefined;
      if (user) {
        devToken = crypto.randomBytes(5).toString('hex').toUpperCase();
        user.resetTokenHash = hashSecretToken(devToken);
        user.resetExpiresAt = Date.now() + 30 * 60 * 1000;
        logAudit(email, 'PASSWORD_RESET_REQUESTED', 'Reset token issued');
        saveDb(db);
      }
      const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
      return {
        message: 'If an account matches this email, a password reset code has been generated.',
        data: {
          requested: true,
          message: 'Reset token issued.',
          ...(!smtpConfigured && devToken ? { devResetToken: devToken } : {}),
        },
      };
    }

    case 'resetPassword': {
      const email = String(p.email || '').trim().toLowerCase();
      const resetToken = String(p.resetToken || '').trim().toUpperCase();
      const newPassword = String(p.newPassword || '');
      if (newPassword.length < 8) throw new Error('New password must be at least 8 characters long.');
      const tokenHash = hashSecretToken(resetToken);
      const user = db.users.find(
        (u) =>
          u.email.toLowerCase() === email &&
          ((u.resetTokenHash && timingSafeHexCompare(String(u.resetTokenHash), tokenHash)) ||
            (u.resetToken && u.resetToken === resetToken)) &&
          Number(u.resetExpiresAt || 0) > Date.now()
      );
      if (!user) throw new Error('Invalid or expired password reset code.');
      user.passwordHash = hashPassword(newPassword);
      user.resetToken = '';
      user.resetTokenHash = '';
      user.resetExpiresAt = 0;
      user.updatedAt = new Date().toISOString();
      logAudit(email, 'PASSWORD_RESET_COMPLETED', 'Password updated');
      saveDb(db);
      return { message: 'Password updated successfully.', data: { reset: true } };
    }

    case 'updateProfile': {
      const user = await requireAuthUser(token, bearerToken);
      if (p.displayName) user.displayName = String(p.displayName).trim().slice(0, 80);
      if (p.phone !== undefined) user.phone = String(p.phone).trim().slice(0, 20);
      if (p.currentPassword && p.newPassword) {
        if (!verifyPassword(String(p.currentPassword), user.passwordHash)) {
          throw new Error('Current password is incorrect.');
        }
        if (String(p.newPassword).length < 8) throw new Error('New password must be at least 8 characters long.');
        user.passwordHash = hashPassword(String(p.newPassword));
      }
      user.updatedAt = new Date().toISOString();
      saveDb(db);
      return { message: 'Profile updated.', data: { user: serializeUser(user) } };
    }

    case 'deleteAccount': {
      const user = await requireAuthUser(token, bearerToken);
      if (FOUNDER_ADMINS.includes(String(user.email || '').toLowerCase())) {
        throw new Error('Founder administrator accounts cannot be deactivated from self-service.');
      }
      if (user.passwordHash) {
        const currentPassword = String(p.currentPassword || '');
        if (!currentPassword || !verifyPassword(currentPassword, user.passwordHash)) {
          throw new Error('Please enter your current password to confirm account deactivation.');
        }
      }
      user.status = 'suspended';
      user.passwordHash = '';
      user.updatedAt = new Date().toISOString();
      const decoded = verifySignedToken(token) || (bearerToken ? verifySignedToken(bearerToken) : null);
      if (decoded?.jti) revokedJtis.add(decoded.jti);
      logAudit(user.email, 'ACCOUNT_DEACTIVATED', 'User deactivated their own account', {
        actorRole: 'customer',
        targetType: 'customer',
        targetId: user.uid,
      });
      saveDb(db);
      return { message: 'Account deactivated and session signed out.', data: { deleted: true } };
    }

    case 'validateCoupon': {
      const authUser = await resolveAuthUser(token, bearerToken);
      const customerEmail = (authUser?.email || String(p.customerEmail || p.email || '')).trim().toLowerCase();
      const planId = p.planId === 'pro_bundle' ? 'pro_bundle' : 'standard';
      const priced = computeAuthoritativePricing(String(p.productId || ''), String(p.couponCode || ''), planId, 0, customerEmail);
      return {
        message: 'Coupon applied.',
        data: {
          valid: true,
          code: priced.appliedCoupon,
          basePrice: priced.basePrice,
          discountAmount: priced.discountAmount,
          finalAmount: priced.finalAmount,
        },
      };
    }

    case 'createOrder': {
      const authUser = await resolveAuthUser(token, bearerToken);
      const customerEmail = (authUser?.email || String(p.customerEmail || p.email || '')).trim().toLowerCase();
      const customerName = (authUser?.displayName || String(p.customerName || p.name || '')).trim() || customerEmail.split('@')[0];

      if (!customerEmail || !customerEmail.includes('@')) {
        throw new Error('Please enter a valid email address so we can deliver your PDF notes.');
      }

      const planId: 'standard' | 'pro_bundle' = p.planId === 'pro_bundle' ? 'pro_bundle' : 'standard';
      const priced = computeAuthoritativePricing(
        String(p.productId || ''),
        p.couponCode ? String(p.couponCode) : undefined,
        planId,
        Number(p.tipAmount || 0),
        customerEmail
      );
      const canonicalProdId = priced.product.id;
      const fullTitle = planId === 'pro_bundle' ? `${priced.product.title} (Notes + Practice Pack)` : priced.product.title;
      const userId = authUser?.uid || `GUEST_${crypto.createHash('sha256').update(customerEmail).digest('hex').slice(0, 10).toUpperCase()}`;

      const orderId = genId('ORD');
      const now = new Date().toISOString();
      const cfg = getRazorpayConfig();

      if (priced.finalAmount === 0) {
        const freeRzpOrderId = `order_free_${orderId}`;
        db.orders.push({
          id: orderId,
          razorpay_order_id: freeRzpOrderId,
          uid: userId,
          user_email: customerEmail,
          customer_name: customerName,
          product_id: canonicalProdId,
          product_title: fullTitle,
          plan_id: planId,
          subtotal: priced.basePrice,
          discount_amount: priced.discountAmount,
          tip_amount: 0,
          amount: 0,
          currency: 'INR',
          coupon_code: priced.appliedCoupon || '',
          status: 'pending',
          delivery_status: 'pending',
          payment_id: '',
          provider: priced.basePrice === 0 ? 'free_catalog' : 'coupon',
          created_at: now,
          updated_at: now,
        });
        saveDb(db);
        return {
          message: 'Free order initiated.',
          data: {
            orderId,
            razorpayOrderId: freeRzpOrderId,
            isFreeWithCoupon: true,
            mode: 'free_coupon',
            amountInr: 0,
            amountPaise: 0,
            subtotalInr: priced.basePrice,
            discountInr: priced.discountAmount,
            tipInr: 0,
            planId,
            couponCode: priced.appliedCoupon,
            currency: 'INR',
            productId: canonicalProdId,
            productTitle: fullTitle,
            customerEmail,
            customerName,
          },
        };
      }

      // STRICT REAL RAZORPAY ONLY: Never issue fake demo orders or mock payment approvals
      if (!cfg.liveReady) {
        throw new Error(
          'RAZORPAY_NOT_CONFIGURED: Razorpay server credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured yet. Configure Razorpay Test or Live keys in server environment variables to process paid orders.'
        );
      }

      const authHeader = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
      const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${authHeader}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: priced.finalAmount * 100,
          currency: 'INR',
          receipt: orderId.slice(0, 40),
          notes: {
            orderId,
            productId: canonicalProdId,
            planId,
            tipInr: String(priced.tipAmount),
            userEmail: customerEmail,
            customerName,
          },
        }),
      });
      const rzpData = await rzpResp.json();
      if (!rzpResp.ok || !rzpData?.id) {
        const rawDesc = String(rzpData?.error?.description || 'Failed to create Razorpay order.');
        if (/access denied|authentication failed/i.test(rawDesc)) {
          throw new Error(
            `Razorpay rejected the configured ${cfg.mode.toUpperCase()} API key (${rawDesc}). Regenerate an active Test/Live key pair in Razorpay Dashboard → Settings → API Keys and update it in Admin → Payments → Gateway Keys.`
          );
        }
        throw new Error(rawDesc);
      }
      const rzpOrderId = String(rzpData.id);
      const mode: 'live' | 'test' = cfg.keyId.startsWith('rzp_live_') ? 'live' : 'test';

      db.orders.push({
        id: orderId,
        razorpay_order_id: rzpOrderId,
        uid: userId,
        user_email: customerEmail,
        customer_name: customerName,
        product_id: canonicalProdId,
        product_title: fullTitle,
        plan_id: planId,
        subtotal: priced.basePrice,
        discount_amount: priced.discountAmount,
        tip_amount: priced.tipAmount,
        amount: priced.finalAmount,
        currency: 'INR',
        coupon_code: priced.appliedCoupon || '',
        status: 'pending',
        delivery_status: 'pending',
        payment_id: '',
        provider: 'razorpay',
        created_at: now,
        updated_at: now,
      });
      logAudit(customerEmail, 'ORDER_CREATED', { orderId, rzpOrderId, amount: priced.finalAmount, planId, tipInr: priced.tipAmount, mode });
      saveDb(db);

      return {
        message: 'Razorpay order created.',
        data: {
          orderId,
          razorpayOrderId: rzpOrderId,
          keyId: cfg.keyId,
          mode,
          amountInr: priced.finalAmount,
          amountPaise: priced.finalAmount * 100,
          subtotalInr: priced.basePrice,
          discountInr: priced.discountAmount,
          tipInr: priced.tipAmount,
          planId,
          couponCode: priced.appliedCoupon,
          currency: 'INR',
          productId: canonicalProdId,
          productTitle: fullTitle,
          customerEmail,
          customerName,
        },
      };
    }

    case 'verifyPayment': {
      const authUser = await resolveAuthUser(token, bearerToken);
      const rzpOrderId = String(p.razorpay_order_id || p.razorpayOrderId || '');
      const rzpPaymentId = String(p.razorpay_payment_id || p.razorpayPaymentId || '');
      const rzpSignature = String(p.razorpay_signature || p.razorpaySignature || '');
      const guestEmailInput = String(p.customerEmail || p.email || '').trim().toLowerCase();

      if (!rzpOrderId || !rzpPaymentId) throw new Error('Missing Razorpay order ID or payment ID.');
      const order = db.orders.find((o) => o.razorpay_order_id === rzpOrderId);
      if (!order) throw new Error('Order record not found.');

      const orderEmail = String(order.user_email || '').toLowerCase();
      if (authUser && orderEmail !== authUser.email.toLowerCase()) {
        throw new Error('Order does not belong to your account.');
      }
      if (!authUser && guestEmailInput && orderEmail !== guestEmailInput) {
        throw new Error('Order email mismatch.');
      }

      const makeGuestDownloadToken = () =>
        createSignedToken(
          {
            purpose: 'guest_download',
            email: orderEmail,
            uid: order.uid || 'GUEST',
            productId: order.product_id,
            orderId: order.id,
          },
          72 * 60 * 60 * 1000
        );

      if (order.status === 'paid') {
        return {
          message: 'Payment already verified.',
          data: {
            verified: true,
            idempotent: true,
            orderId: order.id,
            paymentId: order.payment_id,
            productId: order.product_id,
            productTitle: order.product_title,
            amountInr: order.amount,
            customerEmail: orderEmail,
            guestDownloadToken: makeGuestDownloadToken(),
          },
        };
      }

      const cfg = getRazorpayConfig();
      let paymentMethod = 'Razorpay';

      if (order.amount === 0 && rzpOrderId.startsWith('order_free_')) {
        paymentMethod = order.provider === 'free_catalog' ? 'Free Study Pack (₹0)' : '100% Coupon';
      } else {
        if (!cfg.liveReady || !cfg.keySecret || !cfg.keyId) {
          throw new Error('RAZORPAY_NOT_CONFIGURED: Razorpay server secret is not configured.');
        }
        const expectedSig = crypto
          .createHmac('sha256', cfg.keySecret)
          .update(`${rzpOrderId}|${rzpPaymentId}`)
          .digest('hex');
        if (!timingSafeHexCompare(expectedSig, rzpSignature)) {
          order.status = 'failed';
          order.updated_at = new Date().toISOString();
          pushNotification('payment_failed', 'error', `Payment Signature Rejected (${order.id})`, `HMAC signature verification failed for ${orderEmail}.`, order.id, 'payments');
          logAudit(orderEmail, 'PAYMENT_SIGNATURE_FAILED', { orderId: order.id, rzpPaymentId }, { actorRole: 'system', targetType: 'order', targetId: order.id });
          saveDb(db);
          throw new Error('Payment signature verification failed.');
        }
        const authHeader = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
        const payResp = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(rzpPaymentId)}`, {
          headers: { Authorization: `Basic ${authHeader}` },
        });
        const payData = await payResp.json();
        if (!payResp.ok || (payData.status !== 'captured' && payData.status !== 'authorized')) {
          throw new Error(`Payment has not settled (status: ${payData?.status || 'unknown'}).`);
        }
        if (Math.round(Number(payData.amount || 0) / 100) < Number(order.amount || 0)) {
          throw new Error('Paid amount is less than order total.');
        }
        paymentMethod = payData.method ? `Razorpay (${String(payData.method).toUpperCase()})` : 'Razorpay';
      }

      const prod = db.products.find((pr) => pr.id === order.product_id);
      const now = new Date().toISOString();
      order.status = 'paid';
      order.delivery_status = prod?.fileStatus === 'ready' ? 'delivered' : 'pending';
      order.payment_id = rzpPaymentId;
      order.payment_method = paymentMethod;
      order.verified_by_server = true;
      order.updated_at = now;

      if (order.coupon_code) {
        const cpn = db.coupons.find((c) => c.code.toUpperCase() === String(order.coupon_code).toUpperCase());
        if (cpn) cpn.usedCount = Number(cpn.usedCount || 0) + 1;
      }

      if (!db.payments.some((pay) => pay.razorpay_payment_id === rzpPaymentId)) {
        db.payments.push({
          payment_record_id: genId('PAY'),
          order_id: order.id,
          razorpay_order_id: rzpOrderId,
          razorpay_payment_id: rzpPaymentId,
          user_email: orderEmail,
          amount_inr: order.amount,
          currency: 'INR',
          method: paymentMethod,
          status: 'captured',
          created_at: now,
        });
      }

      grantEntitlement(order.uid || 'GUEST', orderEmail, order.product_id, order.id, prod?.downloadLimit || 5);
      const guestDownloadToken = makeGuestDownloadToken();
      pushNotification(
        'order_paid',
        'success',
        `Order Paid: ₹${order.amount} (${order.id})`,
        `${orderEmail} unlocked ${order.product_title} via ${paymentMethod}.`,
        order.id,
        'orders'
      );
      logAudit(orderEmail, 'PAYMENT_VERIFIED', { orderId: order.id, paymentId: rzpPaymentId, amount: order.amount }, { actorRole: 'system', targetType: 'order', targetId: order.id });
      saveDb(db);

      return {
        message: 'Payment verified and access unlocked.',
        data: {
          verified: true,
          orderId: order.id,
          paymentId: rzpPaymentId,
          productId: order.product_id,
          productTitle: order.product_title,
          amountInr: order.amount,
          paymentMethod,
          fileStatus: prod?.fileStatus || 'file_pending',
          customerEmail: orderEmail,
          emailDispatched: false,
          emailDeliveryMode: 'apps_script_mailapp_ready',
          guestDownloadToken,
        },
      };
    }

    case 'reconcilePayment': {
      const user = await requireAuthUser(token, bearerToken);
      const order = db.orders.find(
        (o) => (p.orderId && o.id === p.orderId) || (p.razorpayOrderId && o.razorpay_order_id === p.razorpayOrderId)
      );
      if (!order) throw new Error('Order not found.');
      if (user.role !== 'admin' && order.user_email.toLowerCase() !== user.email.toLowerCase()) {
        throw new Error('Unauthorized.');
      }

      if (order.status !== 'paid' && order.razorpay_order_id) {
        const cfg = getRazorpayConfig();
        if (cfg.liveReady) {
          try {
            const authHeader = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
            const rzpRes = await fetch(
              `https://api.razorpay.com/v1/orders/${encodeURIComponent(order.razorpay_order_id)}/payments`,
              { headers: { Authorization: `Basic ${authHeader}` } }
            );
            if (rzpRes.ok) {
              const rzpData = (await rzpRes.json()) as any;
              const items: any[] = Array.isArray(rzpData?.items) ? rzpData.items : [];
              const paidPayment = items.find((item) => item.status === 'captured' || item.status === 'authorized');
              if (paidPayment) {
                const now = new Date().toISOString();
                order.status = 'paid';
                order.delivery_status = 'delivered';
                order.payment_id = String(paidPayment.id || '');
                order.payment_method = paidPayment.method
                  ? `Razorpay (${String(paidPayment.method).toUpperCase()})`
                  : 'Razorpay';
                order.verified_by_server = true;
                order.updated_at = now;
                grantEntitlement(order.uid, order.user_email, order.product_id, order.id, 5);
                logAudit(user.email, 'ORDER_RECONCILED_LIVE', {
                  orderId: order.id,
                  razorpayOrderId: order.razorpay_order_id,
                  paymentId: paidPayment.id,
                });
                saveDb(db);
              }
            }
          } catch (err: any) {
            recordOperationalError('razorpay_reconcile', err?.message || 'Razorpay reconcile check failed');
          }
        }
      }

      return {
        message: order.status === 'paid' ? 'Order payment confirmed and unlocked.' : 'Order is still awaiting payment confirmation.',
        data: { reconciled: order.status === 'paid', status: order.status, orderId: order.id },
      };
    }

    case 'getMyLibrary': {
      const user = await requireAuthUser(token, bearerToken);
      const library = db.entitlements
        .filter((e) => e.userEmail.toLowerCase() === user.email.toLowerCase() && e.status === 'active')
        .map((e) => {
          const prod = db.products.find((pr) => pr.id === e.productId);
          return prod
            ? {
                entitlementId: e.entitlementId,
                orderId: e.orderId,
                grantedAt: e.grantedAt,
                downloadCount: Number(e.downloadCount || 0),
                downloadLimit: Number(e.downloadLimit || prod.downloadLimit || 5),
                lastDownloadedAt: e.lastDownloadedAt || '',
                product: { ...prod, fileUrl: '' },
              }
            : null;
        })
        .filter(Boolean);
      return { message: 'Library loaded.', data: { library } };
    }

    case 'getMyOrders': {
      const user = await requireAuthUser(token, bearerToken);
      const orders = db.orders
        .filter((o) => o.user_email.toLowerCase() === user.email.toLowerCase())
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return { message: 'Orders loaded.', data: { orders } };
    }

    case 'getMyDownloads': {
      const user = await requireAuthUser(token, bearerToken);
      const downloads = db.downloads
        .filter((d) => d.userEmail.toLowerCase() === user.email.toLowerCase())
        .sort((a, b) => new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime());
      return { message: 'Downloads loaded.', data: { downloads } };
    }

    case 'getMyTickets': {
      const user = await requireAuthUser(token, bearerToken);
      const tickets = db.tickets
        .filter((t) => t.email.toLowerCase() === user.email.toLowerCase())
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return { message: 'Tickets loaded.', data: { tickets } };
    }

    case 'downloadProduct': {
      const authUser = await resolveAuthUser(token, bearerToken);
      const prodId = resolveProductAlias(String(p.productId || ''));
      const dlToken = String(p.downloadToken || '');
      let email = '';
      let uid = '';
      let isAdmin = false;

      const prod = db.products.find((pr) => pr.id === prodId);
      if (!prod) throw new Error('Product not found.');

      if (authUser) {
        email = authUser.email.toLowerCase();
        uid = authUser.uid;
        isAdmin = FOUNDER_ADMINS.includes(email) || authUser.role === 'admin';
      } else if (dlToken) {
        const verifiedDl = verifySignedToken(dlToken);
        if (!verifiedDl || verifiedDl.purpose !== 'guest_download' || resolveProductAlias(verifiedDl.productId) !== prodId) {
          throw new Error('Download token is invalid or expired. Sign in to My Library to re-download.');
        }
        email = String(verifiedDl.email || '').toLowerCase();
        uid = String(verifiedDl.uid || 'GUEST');
      } else {
        throw new Error('Authentication or valid download token is required.');
      }

      const ent = db.entitlements.find(
        (e) => e.userEmail.toLowerCase() === email && e.productId === prodId && e.status === 'active'
      );
      const isFreeCatalogProduct = Number(prod.price) === 0 && prod.isEnabled !== false && !prod.isArchived;
      if (!ent && !isAdmin && !isFreeCatalogProduct) {
        throw new Error('Access denied. Please purchase this study pack first.');
      }

      const localPdfPath = prod.localPdfFile ? resolveConfinedPath(PRIVATE_PDF_DIR, prod.localPdfFile) : null;
      if (!localPdfPath || !fs.existsSync(localPdfPath)) {
        throw new Error('The file for this study pack is awaiting upload by the administrator.');
      }

      if (ent && !isAdmin) {
        const limit = Number(ent.downloadLimit || prod.downloadLimit || 5);
        if (limit > 0 && Number(ent.downloadCount || 0) >= limit) {
          throw new Error(`Download limit (${limit}) reached. Contact support to request a reset.`);
        }
        ent.downloadCount = Number(ent.downloadCount || 0) + 1;
        ent.lastDownloadedAt = new Date().toISOString();
      }

      const now = new Date().toISOString();
      db.downloads.push({
        id: genId('DL'),
        uid,
        userEmail: email,
        productId: prod.id,
        productTitle: prod.title,
        orderId: ent?.orderId || 'ADMIN',
        downloadedAt: now,
      });
      saveDb(db);

      const fileBuf = fs.readFileSync(localPdfPath);
      return {
        message: 'Download authorized.',
        data: {
          authorized: true,
          deliveryMethod: 'base64',
          fileName: prod.fileName || `${prod.id}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: fileBuf.length,
          base64Data: fileBuf.toString('base64'),
          remainingDownloads: ent ? Math.max(0, Number(ent.downloadLimit || 5) - Number(ent.downloadCount || 0)) : 99,
          downloadedAt: now,
        },
      };
    }

    case 'createSupportTicket': {
      const user = await resolveAuthUser(token, bearerToken);
      const email = String(p.email || user?.email || '').trim().toLowerCase();
      const name = String(p.name || user?.displayName || '').trim() || email.split('@')[0];
      const subject = String(p.subject || '').trim().slice(0, 160);
      const message = String(p.message || '').trim().slice(0, 2000);
      if (!email || !email.includes('@')) throw new Error('Valid email is required.');
      if (!subject || !message) throw new Error('Subject and message are required.');

      const ticket = {
        id: genId('TKT'),
        uid: user?.uid || '',
        name,
        email,
        category: String(p.category || 'general'),
        priority: p.category === 'payment' ? 'high' : 'medium',
        assignedAdmin: '',
        internalNotes: '',
        orderId: String(p.orderId || ''),
        subject,
        message,
        status: 'open',
        adminReply: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      db.tickets.push(ticket);
      pushNotification('support_ticket', ticket.priority === 'high' ? 'warning' : 'info', `New Support Ticket: ${subject}`, `From ${name} (${email})`, ticket.id, 'support');
      logAudit(email, 'SUPPORT_TICKET_CREATED', subject, { actorRole: 'customer', targetType: 'ticket', targetId: ticket.id });
      saveDb(db);
      return { message: 'Support ticket submitted.', data: { ticket } };
    }

    case 'saveReview': {
      const user = await requireAuthUser(token, bearerToken);
      const productId = resolveProductAlias(String(p.productId || ''));
      const rating = Math.max(1, Math.min(5, Math.round(Number(p.rating || 5))));
      const comment = String(p.comment || '').trim().slice(0, 800);
      if (comment.length < 5) throw new Error('Please write at least 5 characters for your review.');

      const verifiedPurchase = db.entitlements.some(
        (e) => e.userEmail.toLowerCase() === user.email.toLowerCase() && e.productId === productId && e.status === 'active'
      );
      const now = new Date().toISOString();
      const existing = db.reviews.find(
        (r) => r.productId === productId && r.userEmail.toLowerCase() === user.email.toLowerCase()
      );
      let reviewId: string;
      if (existing) {
        existing.rating = rating;
        existing.comment = comment;
        existing.verifiedPurchase = verifiedPurchase;
        existing.updatedAt = now;
        reviewId = existing.id;
      } else {
        reviewId = genId('REV');
        db.reviews.push({
          id: reviewId,
          uid: user.uid,
          userName: user.displayName,
          userEmail: user.email,
          productId,
          rating,
          comment,
          verifiedPurchase,
          createdAt: now,
          updatedAt: now,
        });
      }
      const stats = recalculateRating(productId);
      saveDb(db);
      return {
        message: 'Review saved.',
        data: {
          reviewId,
          stats,
          reviews: db.reviews.filter((r) => r.productId === productId),
        },
      };
    }

    case 'deleteReview': {
      const user = await requireAuthUser(token, bearerToken);
      const idx = db.reviews.findIndex((r) => r.id === p.reviewId);
      if (idx === -1) throw new Error('Review not found.');
      const rev = db.reviews[idx];
      if (user.role !== 'admin' && rev.userEmail.toLowerCase() !== user.email.toLowerCase()) {
        throw new Error('You can only delete your own review.');
      }
      db.reviews.splice(idx, 1);
      const stats = recalculateRating(rev.productId);
      saveDb(db);
      return { message: 'Review deleted.', data: { deleted: true, stats } };
    }

    // =========================================================================
    // Admin Actions (Enforces verified Firebase Admin OR Session Token + 5-Role RBAC)
    // =========================================================================
    case 'getAdminDashboard': {
      const admin = await requireAdminPermission(token, bearerToken, 'overview:view');
      let grossSales = 0;
      let refundedAmount = 0;
      let paidOrders = 0;
      let pendingOrders = 0;
      let failedOrders = 0;
      let refundedOrders = 0;
      const salesByDay: Record<string, { revenue: number; orders: number }> = {};
      const productRevenue: Record<string, number> = {};

      for (const o of db.orders) {
        if (o.status === 'paid') {
          paidOrders++;
          grossSales += Number(o.amount || 0);
          const day = String(o.created_at || '').slice(0, 10) || 'Today';
          if (!salesByDay[day]) salesByDay[day] = { revenue: 0, orders: 0 };
          salesByDay[day].revenue += Number(o.amount || 0);
          salesByDay[day].orders += 1;
          productRevenue[o.product_id] = (productRevenue[o.product_id] || 0) + Number(o.amount || 0);
        } else if (o.status === 'pending') pendingOrders++;
        else if (o.status === 'failed') failedOrders++;
        else if (o.status === 'refunded') {
          refundedOrders++;
          refundedAmount += Number(o.amount || 0);
        }
      }

      const dailySeries = Object.keys(salesByDay)
        .sort()
        .slice(-30)
        .map((date) => ({ date, revenue: salesByDay[date].revenue, orders: salesByDay[date].orders }));

      const activeProducts = db.products.filter((pr) => !pr.isArchived && pr.status !== 'archived');
      const publishedProducts = activeProducts.filter((pr) => pr.isEnabled !== false && pr.status !== 'draft').length;
      const draftProducts = activeProducts.filter((pr) => pr.isEnabled === false || pr.status === 'draft').length;
      const freeDownloads = db.downloads.filter((d) => d.orderId === 'FREE' || String(d.orderId || '').startsWith('ORD-FREE')).length;
      const paidMonetaryOrders = db.orders.filter((o) => o.status === 'paid' && Number(o.amount || 0) > 0);
      const averageOrderValue = paidMonetaryOrders.length > 0 ? Math.round(grossSales / paidMonetaryOrders.length) : 0;
      const checkoutConversionRate = db.orders.length > 0 ? Math.round((paidOrders / db.orders.length) * 1000) / 10 : null;
      const rzp = getRazorpayConfig();

      return {
        message: 'Admin dashboard loaded.',
        data: {
          adminRole: admin.adminRole,
          metrics: {
            grossSales,
            netSales: Math.max(0, grossSales - refundedAmount),
            refundedAmount,
            totalOrders: db.orders.length,
            paidOrders,
            pendingOrders,
            failedOrders,
            refundedOrders,
            totalCustomers: db.users.length,
            totalProducts: activeProducts.length,
            publishedProducts,
            draftProducts,
            freeDownloads,
            totalDownloads: db.downloads.length,
            activeEntitlements: db.entitlements.filter((e) => e.status === 'active').length,
            openTickets: db.tickets.filter((t) => t.status !== 'resolved').length,
            averageOrderValue,
            checkoutConversionRate,
          },
          dailySeries,
          productRevenue,
          products: db.products,
          orders: [...db.orders].reverse(),
          payments: [...db.payments].reverse(),
          webhookEvents: [...db.webhookEvents].slice(0, 100),
          customers: db.users.map(serializeUser),
          coupons: db.coupons,
          campaigns: db.campaigns,
          tickets: [...db.tickets].reverse(),
          auditLogs: [...db.auditLogs].slice(-200).reverse(),
          notifications: [...db.notifications].slice(0, 100),
          adminUsers: hasAdminPermission(admin.adminRole, 'team:manage') ? db.adminUsers : [],
          newsletterSubscribers: db.newsletterSubscribers,
          cms: db.cms,
          settings: {
            ...db.settings,
            razorpay_key: rzp.keyId,
            razorpay_mode: rzp.mode,
            razorpay_configured: rzp.liveReady,
            razorpay_webhook_configured: Boolean(rzp.webhookSecret),
          },
          setup: buildHealthStatus(),
        },
      };
    }

    case 'adminSaveProduct': {
      const admin = await requireAdminPermission(token, bearerToken, 'products:write');
      const id = String(p.id || p.productId || '').trim() || genId('NB');
      const title = String(p.title || '').trim();
      if (!title) throw new Error('Product title is required.');
      const now = new Date().toISOString();
      const idx = db.products.findIndex((pr) => pr.id === id);
      const existing = idx >= 0 ? db.products[idx] : null;
      const status =
        p.status === 'draft' || p.status === 'scheduled' || p.status === 'archived' || p.status === 'published'
          ? p.status
          : p.isArchived
            ? 'archived'
            : p.isEnabled === false
              ? 'draft'
              : existing?.status || 'published';

      const updated = {
        ...(existing || {}),
        id,
        slug: String(p.slug || existing?.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).slice(0, 120),
        title,
        category: String(p.category || existing?.category || 'General'),
        examType: String(p.examType || existing?.examType || 'SSC'),
        productType: String(p.productType || existing?.productType || 'Digital PDF'),
        price: Math.max(0, Math.round(Number(p.price ?? existing?.price ?? 99))),
        originalPrice: Math.max(0, Math.round(Number(p.originalPrice ?? existing?.originalPrice ?? 0))) || undefined,
        currency: 'INR',
        description: String(p.description ?? existing?.description ?? ''),
        richDescription: String(p.richDescription ?? existing?.richDescription ?? ''),
        pagesCount: String(p.pagesCount ?? existing?.pagesCount ?? ''),
        updatedLabel: String(p.updatedLabel ?? existing?.updatedLabel ?? ''),
        examSuitability: Array.isArray(p.examSuitability) ? p.examSuitability : existing?.examSuitability || [],
        keyTopics: Array.isArray(p.keyTopics) ? p.keyTopics : existing?.keyTopics || [],
        tags: Array.isArray(p.tags) ? p.tags : existing?.tags || [],
        collections: Array.isArray(p.collections) ? p.collections : existing?.collections || [],
        previewImages: Array.isArray(p.previewImages) ? p.previewImages : existing?.previewImages || [],
        seoTitle: String(p.seoTitle ?? existing?.seoTitle ?? '').slice(0, 160),
        metaDescription: String(p.metaDescription ?? existing?.metaDescription ?? '').slice(0, 320),
        status,
        publishAt: String(p.publishAt ?? existing?.publishAt ?? ''),
        driveFileId: p.driveFileId !== undefined ? String(p.driveFileId) : existing?.driveFileId || '',
        fileName: String(p.fileName || existing?.fileName || `${id}.pdf`),
        fileSizeLabel: String(p.fileSizeLabel || existing?.fileSizeLabel || 'Awaiting PDF upload'),
        fileStatus: existing?.localPdfFile || p.driveFileId ? 'ready' : existing?.fileStatus || 'file_pending',
        isEnabled: status === 'published' || status === 'scheduled',
        isFeatured: p.isFeatured !== undefined ? Boolean(p.isFeatured) : p.isBestseller !== undefined ? Boolean(p.isBestseller) : Boolean(existing?.isFeatured ?? existing?.isBestseller),
        isBestseller: p.isBestseller !== undefined ? Boolean(p.isBestseller) : p.isFeatured !== undefined ? Boolean(p.isFeatured) : Boolean(existing?.isBestseller),
        isArchived: status === 'archived',
        downloadLimit: Math.max(1, Math.round(Number(p.downloadLimit ?? existing?.downloadLimit ?? 5))),
        rating: existing?.rating || 0,
        reviewsCount: existing?.reviewsCount || 0,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (idx >= 0) db.products[idx] = updated;
      else db.products.unshift(updated);

      logAudit(admin.email, existing ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED', `${id} (${title})`, {
        actorRole: admin.adminRole,
        targetType: 'product',
        targetId: id,
        previousValue: existing ? `${existing.status} | ₹${existing.price}` : '',
        newValue: `${updated.status} | ₹${updated.price}`,
      });
      saveDb(db);
      return { message: 'Product saved.', data: { product: updated } };
    }

    case 'adminDeleteProduct': {
      const admin = await requireAdminPermission(token, bearerToken, 'products:delete');
      const id = String(p.productId || p.id || '');
      const idx = db.products.findIndex((pr) => pr.id === id);
      if (idx === -1) throw new Error('Product not found.');
      const hasOrders = db.orders.some((o) => o.product_id === id);
      if (hasOrders || !p.hardDelete) {
        db.products[idx].isArchived = true;
        db.products[idx].isEnabled = false;
        db.products[idx].status = 'archived';
        logAudit(admin.email, 'PRODUCT_ARCHIVED', id, { actorRole: admin.adminRole, targetType: 'product', targetId: id, reason: hasOrders ? 'Preserved due to existing orders' : 'Admin archived' });
      } else {
        db.products.splice(idx, 1);
        logAudit(admin.email, 'PRODUCT_DELETED', id, { actorRole: admin.adminRole, targetType: 'product', targetId: id });
      }
      saveDb(db);
      return { message: 'Product removed.', data: { productId: id } };
    }

    case 'adminUploadProduct': {
      const admin = await requireAdminPermission(token, bearerToken, 'files:write');
      const prodId = resolveProductAlias(String(p.productId || ''));
      const prod = db.products.find((pr) => pr.id === prodId);
      if (!prod) throw new Error('Product not found.');

      if (p.driveFileId && !p.base64Data) {
        prod.driveFileId = String(p.driveFileId).trim();
        prod.fileStatus = 'ready';
        prod.fileSizeLabel = 'Linked Drive PDF';
        prod.updatedAt = new Date().toISOString();
        logAudit(admin.email, 'PRODUCT_DRIVE_FILE_LINKED', `${prodId} -> ${prod.driveFileId}`, { actorRole: admin.adminRole, targetType: 'product', targetId: prodId });
        saveDb(db);
        return {
          message: 'Drive file ID linked.',
          data: { productId: prodId, driveFileId: prod.driveFileId, fileName: prod.fileName, fileSizeLabel: prod.fileSizeLabel, fileStatus: 'ready' },
        };
      }

      const rawBase64 = String(p.base64Data || '');
      if (!rawBase64) throw new Error('PDF file data is required.');
      const clean = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
      const buf = Buffer.from(clean, 'base64');
      ensureDirs();
      const safeFile = `${prodId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}.pdf`;
      fs.writeFileSync(path.join(PRIVATE_PDF_DIR, safeFile), buf);

      const sizeLabel = formatByteSize(buf.length);
      const versions = Array.isArray(prod.fileVersions) ? prod.fileVersions : [];
      const nextVersion = versions.length + 1;
      versions.unshift({
        version: nextVersion,
        storedName: safeFile,
        fileName: String(p.fileName || `${prodId}.pdf`),
        fileType: 'PDF',
        sizeBytes: buf.length,
        sizeLabel,
        uploadedBy: admin.email,
        uploadedAt: new Date().toISOString(),
        notes: nextVersion > 1 ? 'Replaced product file (buyer entitlements preserved)' : 'Initial upload',
      });
      prod.fileVersions = versions.slice(0, 15);
      prod.localPdfFile = safeFile;
      prod.driveFileId = `local_private_${safeFile}`;
      prod.fileName = String(p.fileName || `${prodId}.pdf`);
      prod.fileSizeLabel = sizeLabel;
      prod.fileStatus = 'ready';
      prod.updatedAt = new Date().toISOString();
      logAudit(admin.email, 'PRODUCT_PDF_UPLOADED', `${prodId} v${nextVersion} (${sizeLabel})`, { actorRole: admin.adminRole, targetType: 'product', targetId: prodId });
      saveDb(db);

      return {
        message: 'PDF uploaded to private storage.',
        data: { productId: prodId, driveFileId: prod.driveFileId, fileName: prod.fileName, fileSizeLabel: sizeLabel, fileStatus: 'ready', version: nextVersion },
      };
    }

    case 'adminUpdateOrder': {
      const isRefundOp = p.operation === 'refund' || p.status === 'refunded';
      const admin = await requireAdminPermission(token, bearerToken, isRefundOp ? 'orders:refund' : 'orders:manage');
      const order = db.orders.find((o) => o.id === p.orderId);
      if (!order) throw new Error('Order not found.');
      const now = new Date().toISOString();

      if (isRefundOp) {
        const res = await executeLegitimateOrderRefund(order, String(p.reason || 'Admin initiated refund'), admin);
        return { message: `Refund ${res.refundStatus} (${res.refundId}). Entitlement revoked.`, data: res };
      }

      if (p.operation === 'reset_downloads') {
        const ent = db.entitlements.find((e) => e.orderId === order.id);
        if (ent) ent.downloadCount = 0;
        const reason = String(p.reason || 'Customer requested download limit reset');
        order.audit_history = [
          ...(Array.isArray(order.audit_history) ? order.audit_history : []),
          { timestamp: now, actor: admin.email, action: 'DOWNLOAD_LIMIT_RESET', reason },
        ];
        logAudit(admin.email, 'DOWNLOAD_LIMIT_RESET', order.id, { actorRole: admin.adminRole, targetType: 'order', targetId: order.id, reason });
        saveDb(db);
        return { message: 'Download counter reset to 0.', data: { orderId: order.id } };
      }

      // SECURITY INVARIANT: Never allow manually marking an unverified/unpaid order as paid
      if (p.status === 'paid' && order.status !== 'paid') {
        throw new Error('MANUAL_PAID_FORBIDDEN: Unverified orders cannot be manually marked as paid. Use Razorpay verification or payment reconciliation.');
      }
      if (order.status === 'refunded' && p.status && p.status !== 'refunded') {
        throw new Error('Refunded orders are in a terminal state and cannot be reopened.');
      }

      const prevStatus = order.status;
      const reason = String(p.reason || 'Admin order update').slice(0, 300);
      if (p.status && ['pending', 'failed', 'cancelled'].includes(String(p.status))) {
        order.status = String(p.status);
      }
      if (p.deliveryStatus) order.delivery_status = String(p.deliveryStatus);
      if (p.internalNotes !== undefined) order.internal_notes = String(p.internalNotes).slice(0, 2000);
      order.updated_at = now;
      order.audit_history = [
        ...(Array.isArray(order.audit_history) ? order.audit_history : []),
        { timestamp: now, actor: admin.email, action: 'ORDER_UPDATED', fromStatus: prevStatus, toStatus: order.status, reason },
      ];
      logAudit(admin.email, 'ORDER_UPDATED', `${order.id} -> ${order.status}`, {
        actorRole: admin.adminRole,
        targetType: 'order',
        targetId: order.id,
        previousValue: prevStatus,
        newValue: order.status,
        reason,
      });
      saveDb(db);
      return { message: 'Order updated.', data: { orderId: order.id, order } };
    }

    case 'adminUpdateCustomer': {
      const admin = await requireAdminPermission(token, bearerToken, 'customers:manage');
      const targetKey = String(p.userId || p.uid || p.email || '').trim().toLowerCase();
      const user = db.users.find(
        (u) => u.uid.toLowerCase() === targetKey || String(u.email || '').toLowerCase() === targetKey
      );
      if (!user) throw new Error('Customer not found.');
      const prevStatus = user.status || 'active';
      if (p.status === 'active' || p.status === 'suspended') user.status = p.status;
      if (p.internalNotes !== undefined) user.internalNotes = String(p.internalNotes).slice(0, 2000);
      if (p.role === 'user' || p.role === 'admin') {
        if (admin.adminRole !== 'owner') {
          throw new Error('Only the Owner (Super Admin) can modify administrator roles.');
        }
        user.role = p.role;
      }
      user.updatedAt = new Date().toISOString();
      logAudit(admin.email, 'CUSTOMER_UPDATED', `${user.email} (${user.status})`, {
        actorRole: admin.adminRole,
        targetType: 'customer',
        targetId: user.uid,
        previousValue: prevStatus,
        newValue: user.status,
        reason: String(p.reason || ''),
      });
      saveDb(db);
      return { message: 'Customer updated.', data: { user: serializeUser(user) } };
    }

    case 'adminManageCoupon': {
      const admin = await requireAdminPermission(token, bearerToken, 'coupons:write');
      const code = String(p.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (!code || code.length < 2) throw new Error('Valid coupon code (alphanumeric) is required.');
      const idx = db.coupons.findIndex((c) => c.code.toUpperCase() === code || (p.id && c.id === p.id));
      if (p.operation === 'delete') {
        if (idx >= 0) db.coupons.splice(idx, 1);
        logAudit(admin.email, 'COUPON_DELETED', code, { actorRole: admin.adminRole, targetType: 'coupon', targetId: code });
        saveDb(db);
        return { message: 'Coupon deleted.', data: { deleted: true } };
      }
      const now = new Date().toISOString();
      const rec = {
        id: idx >= 0 ? db.coupons[idx].id : genId('CPN'),
        code,
        discountType: p.discountType === 'fixed' ? 'fixed' : 'percent',
        discountValue: Math.max(0, Number(p.discountValue || 10)),
        minOrderAmount: Math.max(0, Number(p.minOrderAmount || 0)),
        maxDiscount: Math.max(0, Number(p.maxDiscount || 0)),
        applicableProductId: String(p.applicableProductId || 'ALL'),
        applicableCategory: String(p.applicableCategory || 'ALL'),
        usageLimit: Math.max(0, Math.round(Number(p.usageLimit || 0))),
        perCustomerLimit: Math.max(0, Math.round(Number(p.perCustomerLimit || 0))),
        firstOrderOnly: Boolean(p.firstOrderOnly),
        usedCount: idx >= 0 ? db.coupons[idx].usedCount : 0,
        startsAt: String(p.startsAt || ''),
        expiresAt: String(p.expiresAt || ''),
        isActive: p.isActive !== false,
        createdAt: idx >= 0 ? db.coupons[idx].createdAt : now,
        updatedAt: now,
      };
      if (idx >= 0) db.coupons[idx] = rec;
      else db.coupons.unshift(rec);
      logAudit(admin.email, 'COUPON_SAVED', `${code} (${rec.discountType} ${rec.discountValue})`, {
        actorRole: admin.adminRole,
        targetType: 'coupon',
        targetId: rec.id,
      });
      saveDb(db);
      return { message: 'Coupon saved.', data: { coupon: rec } };
    }

    case 'adminManageCampaign': {
      const admin = await requireAdminPermission(token, bearerToken, 'marketing:write');
      const id = String(p.id || p.campaignId || '');
      const idx = db.campaigns.findIndex((c) => c.id === id);
      if (p.operation === 'delete') {
        if (idx >= 0) db.campaigns.splice(idx, 1);
        logAudit(admin.email, 'CAMPAIGN_DELETED', id, { actorRole: admin.adminRole, targetType: 'campaign', targetId: id });
        saveDb(db);
        return { message: 'Campaign removed.', data: { deleted: true } };
      }
      const rec = {
        id: idx >= 0 ? db.campaigns[idx].id : genId('CMP'),
        title: String(p.title || 'Special Offer'),
        subtitle: String(p.subtitle || ''),
        productId: String(p.productId || 'NB-STATIC-GK-2026'),
        offerPrice: Number(p.offerPrice || 99),
        couponCode: String(p.couponCode || '').toUpperCase(),
        startsAt: String(p.startsAt || new Date().toISOString()),
        expiresAt: String(p.expiresAt || ''),
        isActive: p.isActive !== false,
        createdAt: idx >= 0 ? db.campaigns[idx].createdAt : new Date().toISOString(),
      };
      if (idx >= 0) db.campaigns[idx] = rec;
      else db.campaigns.unshift(rec);
      logAudit(admin.email, 'CAMPAIGN_SAVED', rec.title, { actorRole: admin.adminRole, targetType: 'campaign', targetId: rec.id });
      saveDb(db);
      return { message: 'Campaign saved.', data: { campaign: rec } };
    }

    case 'adminReplyTicket': {
      const admin = await requireAdminPermission(token, bearerToken, 'support:manage');
      const ticket = db.tickets.find((t) => t.id === p.ticketId);
      if (!ticket) throw new Error('Ticket not found.');
      const now = new Date().toISOString();
      if (p.adminReply !== undefined || p.reply !== undefined) {
        ticket.adminReply = String(p.adminReply ?? p.reply ?? '').slice(0, 3000);
        ticket.repliedAt = now;
        ticket.repliedBy = admin.email;
      }
      if (p.status) ticket.status = String(p.status);
      if (p.priority) ticket.priority = String(p.priority);
      if (p.assignedAdmin !== undefined) ticket.assignedAdmin = String(p.assignedAdmin).slice(0, 200);
      if (p.internalNotes !== undefined) ticket.internalNotes = String(p.internalNotes).slice(0, 2000);
      ticket.updated_at = now;
      logAudit(admin.email, 'TICKET_UPDATED', `${ticket.id} -> ${ticket.status}`, {
        actorRole: admin.adminRole,
        targetType: 'ticket',
        targetId: ticket.id,
      });
      saveDb(db);
      return {
        message: 'Ticket updated. Note: No automated SMTP email service is configured — copy the saved reply to email the customer manually if needed.',
        data: { ticket, emailSent: false, emailProviderConfigured: false },
      };
    }

    case 'adminSaveSettings': {
      const admin = await requireAdminPermission(token, bearerToken, 'settings:critical');
      const updates = p.settings || p;
      const blocked = ['razorpay_key_secret', 'razorpay_webhook_secret', 'token_signing_secret'];
      const changedKeys: string[] = [];
      for (const [k, v] of Object.entries(updates || {})) {
        if (blocked.includes(k.toLowerCase())) continue;
        db.settings[k] = v;
        changedKeys.push(k);
      }
      logAudit(admin.email, 'SETTINGS_UPDATED', changedKeys.join(', '), {
        actorRole: admin.adminRole,
        targetType: 'settings',
        targetId: 'storefront',
        reason: String(p.reason || 'Admin configuration update'),
      });
      saveDb(db);
      return { message: 'Settings saved.', data: { settings: db.settings } };
    }

    default:
      throw new Error(`Unknown action: ${action}`);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const allowedOriginCheck = (origin?: string): boolean => {
    if (!origin) return true; // Same-origin or server-side requests
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1') return true;
      if (host.endsWith('.run.app')) return true;
      const appUrl = String(process.env.APP_URL || '').trim();
      if (appUrl) {
        const configuredHost = new URL(appUrl).hostname.toLowerCase();
        if (host === configuredHost) return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  app.use(
    cors({
      origin: (origin, callback) => {
        if (allowedOriginCheck(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Session-Token', 'X-Requested-With', 'X-CSRF-Token'],
    })
  );

  function parseCookies(req: Request): Record<string, string> {
    const raw = String(req.headers.cookie || '');
    const out: Record<string, string> = {};
    if (!raw) return out;
    for (const part of raw.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
    return out;
  }

  function setSessionCookie(res: Response, sessionToken: string) {
    const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
    // Partitioned + SameSite=None + Secure works inside AI Studio HTTPS preview iframes AND top-level HTTPS
    const attrs = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=None',
      'Secure',
      'Partitioned',
      `Max-Age=${maxAgeSec}`,
    ];
    res.setHeader('Set-Cookie', attrs.join('; '));
  }

  function clearSessionCookie(res: Response) {
    const attrs = [
      `${SESSION_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=None',
      'Secure',
      'Partitioned',
      'Max-Age=0',
    ];
    res.setHeader('Set-Cookie', attrs.join('; '));
  }

  // CSRF defense for cookie-authenticated state-changing requests
  app.use((req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();
    if (req.path.startsWith('/api/webhooks/') || req.path.startsWith('/api/razorpay/webhook')) return next();
    const cookies = parseCookies(req);
    const hasSessionCookie = Boolean(cookies[SESSION_COOKIE_NAME]);
    const hasExplicitAuth = Boolean(req.headers.authorization || req.headers['x-session-token']);
    if (hasSessionCookie && !hasExplicitAuth) {
      const origin = String(req.headers.origin || '');
      const xrw = String(req.headers['x-requested-with'] || '');
      if (origin && !allowedOriginCheck(origin)) {
        return res.status(403).json({ success: false, message: 'Cross-site request blocked.' });
      }
      if (!xrw && !origin) {
        return res.status(403).json({ success: false, message: 'Missing CSRF header for cookie-authenticated request.' });
      }
    }
    return next();
  });

  // Razorpay Webhook with strict raw-body HMAC-SHA256 verification & idempotency
  const handleRazorpayWebhook = (req: Request, res: Response) => {
    const cfg = getRazorpayConfig();
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const secret = cfg.webhookSecret;
    if (!secret) {
      return res.status(503).json({
        success: false,
        error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED',
        message: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.',
      });
    }
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body || {});
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    if (!signature || !timingSafeHexCompare(expected, signature)) {
      db.webhookEvents.unshift({
        id: genId('WHK'),
        eventType: 'unknown',
        eventId: String(req.headers['x-razorpay-event-id'] || ''),
        status: 'invalid_signature',
        message: 'Rejected webhook with invalid HMAC-SHA256 signature',
        receivedAt: new Date().toISOString(),
      });
      pushNotification('webhook_error', 'error', 'Invalid Razorpay Webhook Signature', 'A webhook request failed HMAC-SHA256 verification and was rejected.', '', 'payments');
      logAudit('webhook', 'RAZORPAY_WEBHOOK_INVALID_SIGNATURE', 'Rejected tampered or unauthenticated webhook');
      saveDb(db);
      return res.status(401).json({ success: false, error: 'INVALID_WEBHOOK_SIGNATURE' });
    }
    try {
      const event = JSON.parse(rawBody);
      const eventType = String(event?.event || '');
      const eventId = String(req.headers['x-razorpay-event-id'] || event?.payload?.payment?.entity?.id || `${eventType}_${event?.created_at || Date.now()}`);
      const dedupeKey = `${eventType}:${eventId}`;

      if (db.processedWebhookEvents.includes(dedupeKey)) {
        db.webhookEvents.unshift({
          id: genId('WHK'),
          eventType,
          eventId,
          status: 'duplicate',
          message: 'Idempotent duplicate webhook ignored',
          receivedAt: new Date().toISOString(),
        });
        saveDb(db);
        return res.status(200).json({ received: true, idempotent: true, event: eventType });
      }

      const paymentEntity = event?.payload?.payment?.entity;
      const refundEntity = event?.payload?.refund?.entity;

      if (paymentEntity?.order_id) {
        const order = db.orders.find((o) => o.razorpay_order_id === paymentEntity.order_id);
        if (order) {
          const now = new Date().toISOString();
          if ((eventType === 'payment.captured' || eventType === 'order.paid') && order.status !== 'paid') {
            order.status = 'paid';
            order.delivery_status = 'delivered';
            order.payment_id = String(paymentEntity.id || '');
            order.payment_method = paymentEntity.method ? `Razorpay (${String(paymentEntity.method).toUpperCase()})` : 'Razorpay';
            order.verified_by_server = true;
            order.updated_at = now;
            grantEntitlement(order.uid, order.user_email, order.product_id, order.id, 5);
            pushNotification('order_paid', 'success', `Webhook Paid: ₹${order.amount}`, `Order ${order.id} confirmed via Razorpay ${eventType}`, order.id, 'orders');
            logAudit(order.user_email, 'WEBHOOK_ORDER_PAID', { orderId: order.id, eventType, paymentId: paymentEntity.id });
          } else if (eventType === 'payment.failed' && order.status === 'pending') {
            order.status = 'failed';
            order.updated_at = now;
            pushNotification('payment_failed', 'warning', `Payment Failed: ${order.id}`, `Customer ${order.user_email} payment failed via Razorpay`, order.id, 'payments');
            logAudit(order.user_email, 'WEBHOOK_PAYMENT_FAILED', { orderId: order.id, paymentId: paymentEntity.id });
          }
        }
      }

      if ((eventType === 'refund.processed' || eventType === 'refund.created') && refundEntity?.payment_id) {
        const order = db.orders.find((o) => o.payment_id === refundEntity.payment_id);
        if (order) {
          order.status = 'refunded';
          order.delivery_status = 'revoked';
          order.refund_status = eventType === 'refund.processed' ? 'processed' : 'requested';
          order.refund_id = String(refundEntity.id || '');
          order.updated_at = new Date().toISOString();
          const ent = db.entitlements.find((e) => e.orderId === order.id && e.status === 'active');
          if (ent) ent.status = 'revoked';
          logAudit(order.user_email, 'WEBHOOK_REFUND_PROCESSED', { orderId: order.id, refundId: refundEntity.id, eventType });
        }
      }

      db.webhookEvents.unshift({
        id: genId('WHK'),
        eventType,
        eventId,
        razorpayOrderId: paymentEntity?.order_id || '',
        razorpayPaymentId: paymentEntity?.id || refundEntity?.payment_id || '',
        status: 'processed',
        message: `Processed ${eventType}`,
        receivedAt: new Date().toISOString(),
      });
      if (db.webhookEvents.length > 300) db.webhookEvents = db.webhookEvents.slice(0, 300);

      db.processedWebhookEvents.push(dedupeKey);
      if (db.processedWebhookEvents.length > 1000) {
        db.processedWebhookEvents = db.processedWebhookEvents.slice(-1000);
      }
      saveDb(db);
      return res.status(200).json({ received: true, event: eventType });
    } catch {
      recordOperationalError('razorpay_webhook', 'Malformed JSON payload received');
      saveDb(db);
      return res.status(400).json({ success: false, error: 'Malformed webhook body.' });
    }
  };

  app.post('/api/webhooks/razorpay', express.raw({ type: 'application/json', limit: '256kb' }), handleRazorpayWebhook);
  app.post('/api/razorpay/webhook', express.raw({ type: 'application/json', limit: '256kb' }), handleRazorpayWebhook);

  // Multer secure upload handlers (strict MIME & extension allowlists)
  const ALLOWED_PRODUCT_EXTS = new Set(['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xlsx', '.zip']);
  const ALLOWED_COVER_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

  const productFileUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 },
  });
  const coverImageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  function extractTokens(req: Request): { sessionToken: string; bearerToken: string } {
    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookies = parseCookies(req);
    const sessionToken = String(req.headers['x-session-token'] || cookies[SESSION_COOKIE_NAME] || '');
    return { sessionToken, bearerToken };
  }

  // PUBLIC: Download ONLY the 2-page free sample preview PDF (NEVER serves paid master file)
  app.get('/api/samples/:productId', rateLimit(60, 60_000), (req: Request, res: Response) => {
    const prodId = resolveProductAlias(String(req.params.productId || ''));
    const prod = db.products.find((pr) => pr.id === prodId || pr.id === req.params.productId);
    if (!prod || prod.isArchived || prod.isEnabled === false) {
      return res.status(404).json({ success: false, message: 'Sample preview not found for this product.' });
    }
    const safeId = prod.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    const samplePath = resolveConfinedPath(PUBLIC_SAMPLES_DIR, `${safeId}_sample.pdf`);
    if (!samplePath) {
      return res.status(400).json({ success: false, message: 'Invalid product identifier.' });
    }
    if (!fs.existsSync(samplePath)) {
      ensureDirs();
      fs.writeFileSync(samplePath, buildStudyPackPdfBuffer(prod, true));
    }
    const downloadName = `${safeId}_Free_Sample_Preview.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    return res.sendFile(samplePath);
  });

  // PUBLIC: Serve admin-uploaded cover images cleanly with path traversal confinement
  app.get('/api/covers/:fileName', (req: Request, res: Response) => {
    const filePath = resolveConfinedPath(PUBLIC_COVERS_DIR, String(req.params.fileName || ''));
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Cover image not found.' });
    }
    return res.sendFile(filePath);
  });

  // PROTECTED: Authenticated & entitlement-verified digital product file download
  app.get('/api/downloads/:productId', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    try {
      const prodId = resolveProductAlias(String(req.params.productId || ''));
      const prod = db.products.find((pr) => pr.id === prodId || pr.id === req.params.productId);
      if (!prod) {
        return res.status(404).json({ success: false, message: 'Study pack not found.' });
      }

      const { sessionToken, bearerToken } = extractTokens(req);
      const dlToken = String(req.query.dlToken || '');
      const authUser = await resolveAuthUser(sessionToken, bearerToken);

      let email = '';
      let uid = '';
      let isAdmin = false;

      if (authUser) {
        email = authUser.email.toLowerCase();
        uid = authUser.uid;
        isAdmin = FOUNDER_ADMINS.includes(email) || authUser.role === 'admin';
      } else if (dlToken) {
        const verifiedDl = verifySignedToken(dlToken);
        if (!verifiedDl || verifiedDl.purpose !== 'guest_download' || resolveProductAlias(verifiedDl.productId) !== prod.id) {
          return res.status(401).json({ success: false, message: 'Download link expired or invalid. Sign in to My Library to download.' });
        }
        email = String(verifiedDl.email || '').toLowerCase();
        uid = String(verifiedDl.uid || 'GUEST');
      } else {
        return res.status(401).json({ success: false, message: 'Authentication required to download digital files.' });
      }

      const isFreeCatalog = Number(prod.price) === 0 && prod.isEnabled !== false && !prod.isArchived;
      const ent = db.entitlements.find(
        (e) => e.userEmail.toLowerCase() === email && e.productId === prod.id && e.status === 'active'
      );

      if (!ent && !isAdmin && !isFreeCatalog) {
        return res.status(403).json({ success: false, message: 'Access denied. Complete purchase to unlock this study pack.' });
      }

      const localPath = prod.localPdfFile ? resolveConfinedPath(PRIVATE_PDF_DIR, prod.localPdfFile) : null;
      if (!localPath || !fs.existsSync(localPath)) {
        return res.status(404).json({ success: false, message: 'The downloadable file has not been uploaded yet.' });
      }

      if (ent && !isAdmin) {
        const limit = Number(ent.downloadLimit || prod.downloadLimit || 5);
        if (limit > 0 && Number(ent.downloadCount || 0) >= limit) {
          return res.status(403).json({ success: false, message: `Download limit (${limit}) reached. Contact support for a reset.` });
        }
        ent.downloadCount = Number(ent.downloadCount || 0) + 1;
        ent.lastDownloadedAt = new Date().toISOString();
      }

      db.downloads.push({
        id: genId('DL'),
        uid,
        userEmail: email,
        productId: prod.id,
        productTitle: prod.title,
        orderId: ent?.orderId || (isFreeCatalog ? 'FREE' : 'ADMIN'),
        downloadedAt: new Date().toISOString(),
      });
      saveDb(db);

      const safeFileName = path.basename(String(prod.fileName || `${prod.id}.pdf`)).replace(/["\r\n]/g, '');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      return res.sendFile(localPath);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Download failed.' });
    }
  });

  // ADMIN ONLY: Multipart upload for private downloadable study files (PDF, DOC, DOCX, PPT, PPTX, XLSX, ZIP)
  app.post('/api/admin/upload-file', rateLimit(30, 60_000), productFileUpload.single('file'), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'files:write');
      const file = (req as any).file as Express.Multer.File | undefined;
      const productId = resolveProductAlias(String(req.body?.productId || '').trim());
      if (!file) return res.status(400).json({ success: false, message: 'No file attached.' });
      if (!productId) return res.status(400).json({ success: false, message: 'productId is required.' });

      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_PRODUCT_EXTS.has(ext)) {
        return res.status(400).json({ success: false, message: 'Unsupported file format. Allowed: PDF, DOC, DOCX, PPT, PPTX, XLSX, ZIP.' });
      }

      ensureDirs();
      const safeProdId = productId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const storedName = `${safeProdId}_${Date.now()}${ext}`;
      const targetPath = resolveConfinedPath(PRIVATE_PDF_DIR, storedName);
      if (!targetPath) return res.status(400).json({ success: false, message: 'Invalid storage filename.' });

      fs.writeFileSync(targetPath, file.buffer);
      const sizeLabel = formatByteSize(file.size);

      let prod = db.products.find((pr) => pr.id === productId);
      if (!prod) {
        prod = {
          id: productId,
          title: String(req.body?.title || productId),
          category: 'General',
          examType: 'SSC',
          price: Number(req.body?.price || 99),
          currency: 'INR',
          isEnabled: true,
          isArchived: false,
          downloadLimit: 5,
          createdAt: new Date().toISOString(),
        };
        db.products.unshift(prod);
      }

      // Preserve version history & existing buyer entitlements when replacing a file
      const versions = Array.isArray(prod.fileVersions) ? prod.fileVersions : [];
      const nextVersion = versions.length + 1;
      const cleanName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._ -]/g, '_');
      versions.unshift({
        version: nextVersion,
        storedName,
        fileName: cleanName,
        fileType: ext.replace('.', '').toUpperCase(),
        sizeBytes: file.size,
        sizeLabel,
        uploadedBy: admin.email,
        uploadedAt: new Date().toISOString(),
        notes: String(req.body?.versionNotes || (nextVersion > 1 ? 'File replaced — buyer access preserved' : 'Initial upload')).slice(0, 200),
      });
      prod.fileVersions = versions.slice(0, 15);

      prod.localPdfFile = storedName;
      prod.fileName = cleanName;
      prod.fileType = ext.replace('.', '').toUpperCase();
      prod.fileSizeLabel = sizeLabel;
      prod.fileStatus = 'ready';
      prod.updatedAt = new Date().toISOString();
      db.fileLibraryMeta[`private_vault/${storedName}`] = {
        category: prod.category || 'Private Vault',
        uploadedBy: admin.email,
        originalName: cleanName,
      };
      logAudit(admin.email, 'ADMIN_FILE_UPLOADED', `${productId} v${nextVersion} (${prod.fileName}, ${sizeLabel})`, {
        actorRole: admin.adminRole,
        targetType: 'product',
        targetId: productId,
      });
      saveDb(db);

      return res.json({
        success: true,
        message: 'Digital file uploaded securely to private vault.',
        data: {
          productId,
          storagePath: `vault/${storedName}`,
          storedName,
          fileName: prod.fileName,
          fileType: prod.fileType,
          sizeBytes: file.size,
          fileSizeLabel: sizeLabel,
          fileStatus: 'ready',
          version: nextVersion,
        },
      });
    } catch (err: any) {
      const msg = err?.message || 'File upload failed.';
      recordOperationalError('file_upload', msg);
      saveDb(db);
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // ADMIN ONLY: Multi-file upload into Digital File Library
  app.post('/api/admin/files/upload', rateLimit(30, 60_000), productFileUpload.array('files', 10), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'files:write');
      const files = ((req as any).files || []) as Express.Multer.File[];
      const category = String(req.body?.category || 'Library').trim().slice(0, 80);
      const linkProductId = String(req.body?.productId || '').trim();
      if (!files.length) return res.status(400).json({ success: false, message: 'No files attached.' });

      ensureDirs();
      const uploaded: any[] = [];
      for (const file of files) {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!ALLOWED_PRODUCT_EXTS.has(ext)) {
          return res.status(400).json({ success: false, message: `Unsupported format (${file.originalname}). Allowed: PDF, DOC, DOCX, PPT, PPTX, XLSX, ZIP.` });
        }
        const safeBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'asset';
        const storedName = `${safeBase}_${Date.now()}_${crypto.randomBytes(2).toString('hex')}${ext}`;
        const targetPath = resolveConfinedPath(PRIVATE_PDF_DIR, storedName);
        if (!targetPath) continue;
        fs.writeFileSync(targetPath, file.buffer);
        const cleanName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._ -]/g, '_');
        db.fileLibraryMeta[`private_vault/${storedName}`] = {
          category,
          uploadedBy: admin.email,
          originalName: cleanName,
        };
        if (linkProductId && files.length === 1) {
          const prod = db.products.find((pr) => pr.id === resolveProductAlias(linkProductId));
          if (prod) {
            const versions = Array.isArray(prod.fileVersions) ? prod.fileVersions : [];
            versions.unshift({
              version: versions.length + 1,
              storedName,
              fileName: cleanName,
              fileType: ext.replace('.', '').toUpperCase(),
              sizeBytes: file.size,
              sizeLabel: formatByteSize(file.size),
              uploadedBy: admin.email,
              uploadedAt: new Date().toISOString(),
            });
            prod.fileVersions = versions.slice(0, 15);
            prod.localPdfFile = storedName;
            prod.fileName = cleanName;
            prod.fileSizeLabel = formatByteSize(file.size);
            prod.fileStatus = 'ready';
            prod.updatedAt = new Date().toISOString();
          }
        }
        uploaded.push({ storedName, fileName: cleanName, sizeBytes: file.size, sizeLabel: formatByteSize(file.size), fileType: ext.replace('.', '').toUpperCase() });
      }
      logAudit(admin.email, 'LIBRARY_FILES_UPLOADED', `Uploaded ${uploaded.length} file(s) to ${category}`, { actorRole: admin.adminRole, targetType: 'file_library' });
      saveDb(db);
      return res.json({ success: true, message: `${uploaded.length} file(s) uploaded securely.`, data: { uploaded } });
    } catch (err: any) {
      const msg = err?.message || 'Multi-file upload failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // ADMIN ONLY: Multipart upload for product cover images (PNG, JPG, WEBP)
  app.post('/api/admin/upload-cover', rateLimit(30, 60_000), coverImageUpload.single('cover'), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAuthAdmin(sessionToken, bearerToken);
      const file = (req as any).file as Express.Multer.File | undefined;
      const productId = resolveProductAlias(String(req.body?.productId || 'cover').trim());
      if (!file) return res.status(400).json({ success: false, message: 'No cover image attached.' });

      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_COVER_EXTS.has(ext)) {
        return res.status(400).json({ success: false, message: 'Unsupported image format. Allowed: PNG, JPG, JPEG, WEBP.' });
      }

      ensureDirs();
      const safeProdId = productId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const storedName = `${safeProdId}_${Date.now()}${ext}`;
      const targetPath = resolveConfinedPath(PUBLIC_COVERS_DIR, storedName);
      if (!targetPath) return res.status(400).json({ success: false, message: 'Invalid filename.' });

      fs.writeFileSync(targetPath, file.buffer);
      const coverUrl = `/api/covers/${encodeURIComponent(storedName)}`;

      const prod = db.products.find((pr) => pr.id === productId);
      if (prod) {
        prod.previewImages = [coverUrl, ...(Array.isArray(prod.previewImages) ? prod.previewImages.filter((u: string) => u !== coverUrl) : [])];
        prod.updatedAt = new Date().toISOString();
      }
      logAudit(admin.email, 'ADMIN_COVER_UPLOADED', `${productId} -> ${coverUrl}`);
      saveDb(db);

      return res.json({
        success: true,
        message: 'Cover image uploaded.',
        data: { productId, coverUrl, fileName: storedName },
      });
    } catch (err: any) {
      const msg = err?.message || 'Cover upload failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Larger JSON limit to support Admin base64 PDF upload up to ~20 MB
  app.use(express.json({ limit: '25mb' }));
  app.use(express.text({ type: 'text/plain', limit: '25mb' }));

  // ==================== DEDICATED AUTH & ACCOUNT REST ENDPOINTS (/api/auth/*) ====================
  app.get('/api/auth/csrf', (_req: Request, res: Response) => {
    const csrfToken = createSignedToken({ purpose: 'csrf' }, 60 * 60 * 1000);
    return res.json({ success: true, data: { csrfToken } });
  });

  app.get('/api/auth/session', async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const user = await resolveAuthUser(sessionToken, bearerToken);
      if (!user) {
        return res.json({ success: true, data: { authenticated: false, user: null } });
      }
      return res.json({
        success: true,
        data: { authenticated: true, user: serializeUser(user) },
      });
    } catch {
      return res.json({ success: true, data: { authenticated: false, user: null } });
    }
  });

  app.post('/api/auth/register', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const result = await handleUnifiedAction('register', '', req.body || {});
      const issuedToken = (result.data as { token?: string } | null)?.token;
      if (issuedToken) setSessionCookie(res, String(issuedToken));
      return res.status(201).json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Registration failed.';
      return res.status(400).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.post('/api/auth/login', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const result = await handleUnifiedAction('login', '', req.body || {});
      const issuedToken = (result.data as { token?: string } | null)?.token;
      if (issuedToken) setSessionCookie(res, String(issuedToken));
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Sign-in failed.';
      return res.status(401).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      await handleUnifiedAction('logout', sessionToken, {}, bearerToken);
      clearSessionCookie(res);
      return res.json({ success: true, message: 'Signed out successfully.', data: { loggedOut: true }, error: null });
    } catch (err: any) {
      clearSessionCookie(res);
      return res.json({ success: true, message: 'Signed out.', data: { loggedOut: true }, error: null });
    }
  });

  app.post('/api/auth/verify-email', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const result = await handleUnifiedAction('verifyEmail', sessionToken, req.body || {}, bearerToken);
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Email verification failed.';
      return res.status(400).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.get('/api/auth/verify-email', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const tokenParam = String(req.query.token || '');
      const result = await handleUnifiedAction('verifyEmail', sessionToken, { verificationToken: tokenParam }, bearerToken);
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Email verification failed.';
      return res.status(400).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.post('/api/auth/resend-verification', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const result = await handleUnifiedAction('resendVerification', sessionToken, req.body || {}, bearerToken);
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Could not resend verification code.';
      return res.status(400).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.post('/api/auth/forgot-password', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    try {
      const result = await handleUnifiedAction('requestPasswordReset', '', req.body || {});
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Password reset request failed.';
      return res.status(400).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.post('/api/auth/reset-password', rateLimit(15, 60_000), async (req: Request, res: Response) => {
    try {
      const result = await handleUnifiedAction('resetPassword', '', req.body || {});
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Password reset failed.';
      return res.status(400).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.get('/api/auth/account', async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const user = await requireAuthUser(sessionToken, bearerToken);
      return res.json({ success: true, message: 'Account loaded.', data: { user: serializeUser(user) }, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Authentication required.';
      return res.status(401).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.patch('/api/auth/account', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const result = await handleUnifiedAction('updateProfile', sessionToken, req.body || {}, bearerToken);
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Profile update failed.';
      const code = msg.includes('Authentication') ? 401 : 400;
      return res.status(code).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.delete('/api/auth/account', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const result = await handleUnifiedAction('deleteAccount', sessionToken, req.body || {}, bearerToken);
      clearSessionCookie(res);
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Account deactivation failed.';
      const code = msg.includes('Authentication') ? 401 : 400;
      return res.status(code).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  // ADMIN ONLY: Keep Express pricing & sample PDFs synced with Firestore Admin CRUD
  app.post('/api/admin/sync-product', rateLimit(60, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAuthAdmin(sessionToken, bearerToken);
      const p = req.body || {};
      const id = String(p.id || '').trim();
      if (!id || !p.title) return res.status(400).json({ success: false, message: 'id and title are required.' });

      const idx = db.products.findIndex((pr) => pr.id === id);
      const existing = idx >= 0 ? db.products[idx] : null;
      const now = new Date().toISOString();
      const updated = {
        ...(existing || {}),
        id,
        title: String(p.title).slice(0, 180),
        category: String(p.category || existing?.category || 'General'),
        examType: String(p.examType || existing?.examType || 'SSC'),
        productType: String(p.productType || existing?.productType || 'Digital PDF'),
        price: Math.max(0, Math.round(Number(p.price ?? existing?.price ?? 0))),
        originalPrice: p.originalPrice !== undefined ? Math.max(0, Math.round(Number(p.originalPrice))) : existing?.originalPrice,
        currency: 'INR',
        description: String(p.description ?? existing?.description ?? ''),
        pagesCount: String(p.pagesCount ?? existing?.pagesCount ?? ''),
        updatedLabel: String(p.updatedLabel ?? existing?.updatedLabel ?? ''),
        examSuitability: Array.isArray(p.examSuitability) ? p.examSuitability : existing?.examSuitability || [],
        keyTopics: Array.isArray(p.keyTopics) ? p.keyTopics : existing?.keyTopics || [],
        previewImages: Array.isArray(p.previewImages) ? p.previewImages : existing?.previewImages || [],
        fileName: String(p.fileName || existing?.fileName || `${id}.pdf`),
        fileSizeLabel: String(p.fileSizeLabel || existing?.fileSizeLabel || 'Ready · PDF'),
        fileStatus: existing?.localPdfFile ? 'ready' : p.fileStatus || existing?.fileStatus || 'file_pending',
        isEnabled: p.isEnabled !== undefined ? Boolean(p.isEnabled) : existing?.isEnabled ?? true,
        isBestseller: p.isBestseller !== undefined ? Boolean(p.isBestseller) : Boolean(existing?.isBestseller),
        isArchived: p.isArchived !== undefined ? Boolean(p.isArchived) : Boolean(existing?.isArchived),
        downloadLimit: Math.max(1, Number(p.downloadLimit ?? existing?.downloadLimit ?? 5)),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      if (idx >= 0) db.products[idx] = updated;
      else db.products.unshift(updated);

      // Generate a fresh 2-page free sample PDF for newly created/updated products
      const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const samplePath = resolveConfinedPath(PUBLIC_SAMPLES_DIR, `${safeId}_sample.pdf`);
      if (samplePath) {
        ensureDirs();
        fs.writeFileSync(samplePath, buildStudyPackPdfBuffer(updated, true));
      }

      logAudit(admin.email, 'ADMIN_PRODUCT_SYNCED', id);
      saveDb(db);
      return res.json({ success: true, data: { product: updated } });
    } catch (err: any) {
      const msg = err?.message || 'Sync failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.delete('/api/admin/product/:id', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'products:delete');
      const id = String(req.params.id || '').trim();
      const idx = db.products.findIndex((pr) => pr.id === id);
      if (idx >= 0) {
        const prod = db.products[idx];
        const hasOrders = db.orders.some((o) => o.product_id === id && o.status === 'paid');
        if (hasOrders) {
          prod.isArchived = true;
          prod.isEnabled = false;
          prod.status = 'archived';
          prod.updatedAt = new Date().toISOString();
          logAudit(admin.email, 'ADMIN_PRODUCT_ARCHIVED_SAFE', id, { actorRole: admin.adminRole, targetType: 'product', targetId: id, reason: 'Existing buyer orders preserved' });
          saveDb(db);
          return res.json({ success: true, message: 'Product archived (existing buyer access preserved).' });
        }
        if (prod.localPdfFile) {
          const privPath = resolveConfinedPath(PRIVATE_PDF_DIR, prod.localPdfFile);
          if (privPath && fs.existsSync(privPath)) fs.unlinkSync(privPath);
        }
        const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
        const samplePath = resolveConfinedPath(PUBLIC_SAMPLES_DIR, `${safeId}_sample.pdf`);
        if (samplePath && fs.existsSync(samplePath)) fs.unlinkSync(samplePath);

        db.products.splice(idx, 1);
        logAudit(admin.email, 'ADMIN_PRODUCT_DELETED_WITH_CLEANUP', id, { actorRole: admin.adminRole, targetType: 'product', targetId: id });
        saveDb(db);
      }
      return res.json({ success: true, message: 'Product and associated files cleaned up.' });
    } catch (err: any) {
      const msg = err?.message || 'Delete failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // =========================================================================
  // ENTERPRISE ADMIN REST ENDPOINTS (RBAC-Enforced & Rate-Limited)
  // =========================================================================

  // Duplicate Product
  app.post('/api/admin/products/duplicate', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'products:write');
      const sourceId = String(req.body?.productId || '').trim();
      const source = db.products.find((pr) => pr.id === sourceId);
      if (!source) return res.status(404).json({ success: false, message: 'Source product not found.' });
      const now = new Date().toISOString();
      const newId = genId('NB');
      const dup = {
        ...source,
        id: newId,
        slug: `${source.slug || source.id.toLowerCase()}-copy-${Date.now().toString(36).slice(-4)}`,
        title: `${source.title} (Copy)`,
        status: 'draft',
        isEnabled: false,
        isArchived: false,
        isFeatured: false,
        isBestseller: false,
        rating: 0,
        reviewsCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      db.products.unshift(dup);
      logAudit(admin.email, 'PRODUCT_DUPLICATED', `${sourceId} -> ${newId}`, { actorRole: admin.adminRole, targetType: 'product', targetId: newId });
      saveDb(db);
      return res.json({ success: true, message: 'Product duplicated as draft.', data: { product: dup } });
    } catch (err: any) {
      const msg = err?.message || 'Duplicate failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Bulk Product Actions (publish, unpublish, archive, feature, unfeature, delete)
  app.post('/api/admin/products/bulk', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const operation = String(req.body?.operation || '');
      const ids: string[] = Array.isArray(req.body?.productIds) ? req.body.productIds.map(String) : [];
      if (!ids.length) return res.status(400).json({ success: false, message: 'Select at least one product.' });
      const perm: AdminPermission = operation === 'delete' ? 'products:delete' : 'products:write';
      const admin = await requireAdminPermission(sessionToken, bearerToken, perm);

      let affected = 0;
      const now = new Date().toISOString();
      for (const id of ids) {
        const idx = db.products.findIndex((p) => p.id === id);
        if (idx === -1) continue;
        const prod = db.products[idx];
        if (operation === 'publish') {
          prod.status = 'published';
          prod.isEnabled = true;
          prod.isArchived = false;
          prod.updatedAt = now;
          affected++;
        } else if (operation === 'unpublish') {
          prod.status = 'draft';
          prod.isEnabled = false;
          prod.updatedAt = now;
          affected++;
        } else if (operation === 'archive') {
          prod.status = 'archived';
          prod.isEnabled = false;
          prod.isArchived = true;
          prod.updatedAt = now;
          affected++;
        } else if (operation === 'feature') {
          prod.isFeatured = true;
          prod.isBestseller = true;
          prod.updatedAt = now;
          affected++;
        } else if (operation === 'unfeature') {
          prod.isFeatured = false;
          prod.isBestseller = false;
          prod.updatedAt = now;
          affected++;
        } else if (operation === 'delete') {
          const hasOrders = db.orders.some((o) => o.product_id === id && o.status === 'paid');
          if (hasOrders) {
            prod.status = 'archived';
            prod.isArchived = true;
            prod.isEnabled = false;
          } else {
            db.products.splice(idx, 1);
          }
          affected++;
        }
      }
      logAudit(admin.email, `PRODUCTS_BULK_${operation.toUpperCase()}`, `Applied ${operation} to ${affected} product(s)`, {
        actorRole: admin.adminRole,
        targetType: 'product',
        targetId: ids.slice(0, 10).join(','),
      });
      saveDb(db);
      return res.json({ success: true, message: `Bulk action (${operation}) applied to ${affected} product(s).`, data: { affected } });
    } catch (err: any) {
      const msg = err?.message || 'Bulk action failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Validated CSV Product Import
  app.post('/api/admin/products/import-csv', rateLimit(15, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'products:write');
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (!rows.length) return res.status(400).json({ success: false, message: 'No CSV rows provided.' });

      let imported = 0;
      const errors: string[] = [];
      const now = new Date().toISOString();

      rows.slice(0, 200).forEach((row: any, i: number) => {
        const title = String(row.title || '').trim();
        const price = Number(row.price ?? 0);
        if (title.length < 3) {
          errors.push(`Row ${i + 1}: Title must be at least 3 characters.`);
          return;
        }
        if (Number.isNaN(price) || price < 0 || price > 100000) {
          errors.push(`Row ${i + 1}: Invalid price (${row.price}).`);
          return;
        }
        const id = String(row.id || '').trim() || genId('NB');
        const idx = db.products.findIndex((pr) => pr.id === id);
        const rec = {
          ...(idx >= 0 ? db.products[idx] : {}),
          id,
          slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100),
          title: title.slice(0, 180),
          category: String(row.category || 'Static GK & General Awareness').slice(0, 100),
          examType: String(row.examType || 'SSC').slice(0, 60),
          productType: String(row.productType || (price === 0 ? 'Free Starter PDF' : 'Digital PDF')).slice(0, 60),
          price: Math.round(price),
          originalPrice: row.originalPrice ? Math.round(Number(row.originalPrice)) : undefined,
          currency: 'INR',
          description: String(row.description || `${title} — structured exam revision notes.`).slice(0, 3000),
          pagesCount: String(row.pagesCount || '').slice(0, 40),
          status: row.status === 'published' ? 'published' : 'draft',
          isEnabled: row.status === 'published',
          isArchived: false,
          isFeatured: row.isFeatured === true || row.isFeatured === 'true',
          isBestseller: row.isFeatured === true || row.isFeatured === 'true',
          fileStatus: idx >= 0 ? db.products[idx].fileStatus : 'file_pending',
          downloadLimit: Math.max(1, Number(row.downloadLimit || 5)),
          previewImages: idx >= 0 ? db.products[idx].previewImages || [] : [],
          rating: idx >= 0 ? db.products[idx].rating || 0 : 0,
          reviewsCount: idx >= 0 ? db.products[idx].reviewsCount || 0 : 0,
          createdAt: idx >= 0 ? db.products[idx].createdAt : now,
          updatedAt: now,
        };
        if (idx >= 0) db.products[idx] = rec;
        else db.products.unshift(rec);
        imported++;
      });

      logAudit(admin.email, 'PRODUCTS_CSV_IMPORTED', `Imported ${imported} product(s), ${errors.length} skipped`, { actorRole: admin.adminRole, targetType: 'product' });
      saveDb(db);
      return res.json({ success: true, message: `Imported ${imported} product(s).`, data: { imported, errors } });
    } catch (err: any) {
      const msg = err?.message || 'CSV import failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Digital File & Library Manager Endpoints
  app.get('/api/admin/files', rateLimit(60, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      await requireAdminPermission(sessionToken, bearerToken, 'files:view');
      const files = scanAllDigitalFiles();
      const totalBytes = files.reduce((s, f) => s + Number(f.sizeBytes || 0), 0);
      const unusedCount = files.filter((f) => f.isUnused).length;
      return res.json({
        success: true,
        data: { files, totalBytes, totalSizeLabel: formatByteSize(totalBytes), unusedCount },
      });
    } catch (err: any) {
      const msg = err?.message || 'Unable to list files.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.get('/api/admin/files/preview/:folder/:storedName', rateLimit(60, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const qToken = String(req.query.token || '');
      await requireAdminPermission(sessionToken || qToken, bearerToken || qToken, 'files:view');
      const folder = String(req.params.folder || '');
      const dirMap: Record<string, string> = {
        private_vault: PRIVATE_PDF_DIR,
        public_samples: PUBLIC_SAMPLES_DIR,
        public_covers: PUBLIC_COVERS_DIR,
      };
      const baseDir = dirMap[folder];
      if (!baseDir) return res.status(400).json({ success: false, message: 'Invalid folder.' });
      const filePath = resolveConfinedPath(baseDir, String(req.params.storedName || ''));
      if (!filePath || !fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, message: 'File not found.' });
      }
      res.setHeader('Content-Disposition', 'inline');
      return res.sendFile(filePath);
    } catch (err: any) {
      const msg = err?.message || 'Preview unauthorized.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.delete('/api/admin/files/:folder/:storedName', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'files:delete');
      const folder = String(req.params.folder || '');
      const storedName = String(req.params.storedName || '');
      const dirMap: Record<string, string> = {
        private_vault: PRIVATE_PDF_DIR,
        public_samples: PUBLIC_SAMPLES_DIR,
        public_covers: PUBLIC_COVERS_DIR,
      };
      const baseDir = dirMap[folder];
      if (!baseDir) return res.status(400).json({ success: false, message: 'Invalid folder.' });
      const filePath = resolveConfinedPath(baseDir, storedName);
      if (!filePath || !fs.existsSync(filePath)) {
        return res.status(404).json({ success: false, message: 'File not found.' });
      }

      const linkedActive = db.products.filter((p) => p.localPdfFile === storedName && !p.isArchived);
      if (linkedActive.length > 0 && req.query.force !== 'true') {
        return res.status(409).json({
          success: false,
          message: `Cannot delete file currently linked to active product: ${linkedActive[0].title}. Replace the product file first.`,
        });
      }

      fs.unlinkSync(filePath);
      delete db.fileLibraryMeta[`${folder}/${storedName}`];
      logAudit(admin.email, 'LIBRARY_FILE_DELETED', `${folder}/${storedName}`, { actorRole: admin.adminRole, targetType: 'file', targetId: storedName });
      saveDb(db);
      return res.json({ success: true, message: 'File removed safely from storage.' });
    } catch (err: any) {
      const msg = err?.message || 'Delete failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Legitimate Order Refund & Order Status/Notes REST Routes
  app.post('/api/admin/orders/:orderId/refund', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'orders:refund');
      const order = db.orders.find((o) => o.id === req.params.orderId);
      if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
      const result = await executeLegitimateOrderRefund(order, String(req.body?.reason || ''), admin);
      return res.json({ success: true, message: `Refund ${result.refundStatus} (${result.refundId}).`, data: result });
    } catch (err: any) {
      const msg = err?.message || 'Refund failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.post('/api/admin/orders/:orderId/status', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'orders:manage');
      const order = db.orders.find((o) => o.id === req.params.orderId);
      if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
      const { status, deliveryStatus, internalNotes, reason, resetDownloads } = req.body || {};

      if (status === 'paid' && order.status !== 'paid') {
        return res.status(403).json({
          success: false,
          error: 'MANUAL_PAID_FORBIDDEN',
          message: 'Unverified orders cannot be manually marked as paid. Only verified Razorpay signatures or webhooks can mark paid orders.',
        });
      }
      if (order.status === 'refunded' && status && status !== 'refunded') {
        return res.status(400).json({ success: false, message: 'Refunded orders are locked in a terminal state.' });
      }

      const now = new Date().toISOString();
      const prevStatus = order.status;
      const cleanReason = String(reason || 'Admin order update').trim().slice(0, 300);
      if (status && ['pending', 'failed', 'cancelled'].includes(String(status))) {
        order.status = String(status);
      }
      if (deliveryStatus) order.delivery_status = String(deliveryStatus);
      if (internalNotes !== undefined) order.internal_notes = String(internalNotes).slice(0, 2000);
      if (resetDownloads) {
        const ent = db.entitlements.find((e) => e.orderId === order.id);
        if (ent) ent.downloadCount = 0;
      }
      order.updated_at = now;
      order.audit_history = [
        ...(Array.isArray(order.audit_history) ? order.audit_history : []),
        { timestamp: now, actor: admin.email, action: resetDownloads ? 'DOWNLOAD_LIMIT_RESET' : 'ORDER_UPDATED', fromStatus: prevStatus, toStatus: order.status, reason: cleanReason },
      ];
      logAudit(admin.email, 'ORDER_UPDATED', `${order.id}: ${prevStatus} -> ${order.status}`, {
        actorRole: admin.adminRole,
        targetType: 'order',
        targetId: order.id,
        previousValue: prevStatus,
        newValue: order.status,
        reason: cleanReason,
      });
      saveDb(db);
      return res.json({ success: true, message: 'Order updated cleanly.', data: { order } });
    } catch (err: any) {
      const msg = err?.message || 'Update failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Live Razorpay Pending Order Reconciliation
  app.post('/api/admin/payments/reconcile', rateLimit(15, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'payments:reconcile');
      const cfg = getRazorpayConfig();
      if (!cfg.liveReady || !cfg.keyId || !cfg.keySecret) {
        return res.status(400).json({
          success: false,
          error: 'RAZORPAY_NOT_CONFIGURED',
          message: 'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set in server environment variables to reconcile orders with Razorpay.',
        });
      }

      const pending = db.orders.filter((o) => o.status === 'pending' && String(o.razorpay_order_id || '').startsWith('order_'));
      const authHeader = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
      let reconciledCount = 0;
      const errors: string[] = [];

      for (const order of pending.slice(0, 20)) {
        try {
          const resp = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(order.razorpay_order_id)}/payments`, {
            headers: { Authorization: `Basic ${authHeader}` },
          });
          const data = await resp.json();
          const captured = Array.isArray(data?.items)
            ? data.items.find((it: any) => it.status === 'captured')
            : null;
          if (captured) {
            const now = new Date().toISOString();
            order.status = 'paid';
            order.delivery_status = 'delivered';
            order.payment_id = String(captured.id);
            order.payment_method = captured.method ? `Razorpay (${String(captured.method).toUpperCase()})` : 'Razorpay';
            order.verified_by_server = true;
            order.updated_at = now;
            grantEntitlement(order.uid, order.user_email, order.product_id, order.id, 5);
            reconciledCount++;
          }
        } catch (e: any) {
          errors.push(`${order.id}: ${e?.message || 'Reconciliation error'}`);
        }
      }

      logAudit(admin.email, 'RAZORPAY_RECONCILE', `Checked ${pending.length} pending order(s), reconciled ${reconciledCount}`, {
        actorRole: admin.adminRole,
        targetType: 'payments',
      });
      saveDb(db);
      return res.json({
        success: true,
        message: `Checked ${pending.length} pending order(s); ${reconciledCount} verified as captured on Razorpay.`,
        data: { checked: pending.length, reconciledCount, errors },
      });
    } catch (err: any) {
      const msg = err?.message || 'Reconciliation failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // CMS Content: Public Published Read + Admin Draft/Publish Workflow
  app.get('/api/cms/published', (_req: Request, res: Response) => {
    return res.json({ success: true, data: { content: db.cms.published, publishedAt: db.cms.publishedAt } });
  });

  app.get('/api/admin/cms', rateLimit(60, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      await requireAdminPermission(sessionToken, bearerToken, 'cms:view');
      return res.json({ success: true, data: { cms: db.cms } });
    } catch (err: any) {
      const msg = err?.message || 'Unable to load CMS.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.post('/api/admin/cms/draft', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'cms:write');
      const incoming = req.body?.content || {};
      if (!String(incoming.heroTitle || '').trim()) {
        return res.status(400).json({ success: false, message: 'Hero headline is required so the storefront never renders blank.' });
      }
      const now = new Date().toISOString();
      db.cms.draft = {
        ...db.cms.draft,
        ...incoming,
        updatedAt: now,
        updatedBy: admin.email,
      };
      db.cms.hasUnpublishedChanges = true;
      logAudit(admin.email, 'CMS_DRAFT_SAVED', 'Saved storefront content draft', { actorRole: admin.adminRole, targetType: 'cms', targetId: 'draft' });
      saveDb(db);
      return res.json({ success: true, message: 'CMS draft saved.', data: { cms: db.cms } });
    } catch (err: any) {
      const msg = err?.message || 'Failed to save CMS draft.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.post('/api/admin/cms/publish', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'cms:write');
      const candidate = req.body?.content ? { ...db.cms.draft, ...req.body.content } : db.cms.draft;
      if (!String(candidate.heroTitle || '').trim() || !String(candidate.heroSubtitle || '').trim()) {
        return res.status(400).json({ success: false, message: 'Hero title and subtitle are required before publishing.' });
      }
      const now = new Date().toISOString();
      db.cms.draft = { ...candidate, updatedAt: now, updatedBy: admin.email };
      db.cms.published = { ...db.cms.draft };
      db.cms.hasUnpublishedChanges = false;
      db.cms.publishedAt = now;
      db.cms.publishedBy = admin.email;
      // Sync headline & announcement to public settings
      db.settings.hero_title = db.cms.published.heroTitle;
      db.settings.hero_subtitle = db.cms.published.heroSubtitle;
      db.settings.announcement_enabled = Boolean(db.cms.published.announcementEnabled);
      db.settings.announcement_text = db.cms.published.announcementText;
      if (db.cms.published.supportEmail) db.settings.contact_email = db.cms.published.supportEmail;

      logAudit(admin.email, 'CMS_PUBLISHED', 'Published storefront CMS changes live', { actorRole: admin.adminRole, targetType: 'cms', targetId: 'published' });
      saveDb(db);
      return res.json({ success: true, message: 'Storefront content published live.', data: { cms: db.cms } });
    } catch (err: any) {
      const msg = err?.message || 'Publish failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Newsletter Opt-In (Public) & Subscriber Management (Admin)
  app.post('/api/newsletter/subscribe', rateLimit(20, 60_000), (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim().slice(0, 120);
    const consentGiven = req.body?.consentGiven !== false;
    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    if (!consentGiven) {
      return res.status(400).json({ success: false, message: 'Explicit consent is required to join updates.' });
    }
    const existing = db.newsletterSubscribers.find((s) => s.email.toLowerCase() === email);
    const now = new Date().toISOString();
    if (existing) {
      existing.status = 'subscribed';
      existing.consentGiven = true;
      existing.consentAt = now;
      if (name) existing.name = name;
    } else {
      db.newsletterSubscribers.unshift({
        id: genId('SUB'),
        email,
        name,
        source: String(req.body?.source || 'storefront').slice(0, 60),
        status: 'subscribed',
        consentGiven: true,
        consentAt: now,
      });
    }
    saveDb(db);
    return res.json({ success: true, message: 'Subscribed to NotesBazaar study alerts.' });
  });

  app.post('/api/admin/newsletter/:id/toggle', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const admin = await requireAdminPermission(sessionToken, bearerToken, 'marketing:write');
      const sub = db.newsletterSubscribers.find((s) => s.id === req.params.id);
      if (!sub) return res.status(404).json({ success: false, message: 'Subscriber not found.' });
      sub.status = sub.status === 'subscribed' ? 'unsubscribed' : 'subscribed';
      if (sub.status === 'unsubscribed') sub.unsubscribedAt = new Date().toISOString();
      logAudit(admin.email, 'NEWSLETTER_SUBSCRIBER_UPDATED', `${sub.email} -> ${sub.status}`, { actorRole: admin.adminRole, targetType: 'newsletter', targetId: sub.id });
      saveDb(db);
      return res.json({ success: true, data: { subscriber: sub } });
    } catch (err: any) {
      const msg = err?.message || 'Update failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Owner-Only Admin Team & RBAC Management
  app.get('/api/admin/team', rateLimit(60, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      await requireAdminPermission(sessionToken, bearerToken, 'team:manage');
      return res.json({ success: true, data: { admins: db.adminUsers } });
    } catch (err: any) {
      const msg = err?.message || 'Forbidden.';
      const code = msg.includes('Authentication') ? 401 : 403;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.post('/api/admin/team', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const owner = await requireAdminPermission(sessionToken, bearerToken, 'team:manage');
      const email = String(req.body?.email || '').trim().toLowerCase();
      const uid = String(req.body?.uid || '').trim() || genId('ADM');
      const displayName = String(req.body?.displayName || email.split('@')[0] || 'Admin').trim().slice(0, 120);
      const role = normalizeAdminRole(req.body?.role);
      const status = req.body?.status === 'disabled' ? 'disabled' : 'active';

      if (!email || !email.includes('@')) return res.status(400).json({ success: false, message: 'Valid admin email is required.' });
      if (FOUNDER_ADMINS.includes(email) && (role !== 'owner' || status === 'disabled')) {
        return res.status(400).json({ success: false, message: 'Founder Owner account cannot be demoted or disabled.' });
      }

      const now = new Date().toISOString();
      const idx = db.adminUsers.findIndex((a) => a.email.toLowerCase() === email || a.uid === uid);
      const prev = idx >= 0 ? `${db.adminUsers[idx].role}/${db.adminUsers[idx].status}` : 'new';
      const rec = {
        uid: idx >= 0 ? db.adminUsers[idx].uid : uid,
        email,
        displayName,
        role,
        status,
        isFounder: FOUNDER_ADMINS.includes(email),
        invitedBy: idx >= 0 ? db.adminUsers[idx].invitedBy : owner.email,
        createdAt: idx >= 0 ? db.adminUsers[idx].createdAt : now,
        updatedAt: now,
      };
      if (idx >= 0) db.adminUsers[idx] = rec;
      else db.adminUsers.push(rec);

      logAudit(owner.email, 'ADMIN_TEAM_UPDATED', `${email} -> ${role} (${status})`, {
        actorRole: owner.adminRole,
        targetType: 'admin_user',
        targetId: rec.uid,
        previousValue: prev,
        newValue: `${role}/${status}`,
      });
      saveDb(db);
      return res.json({ success: true, message: 'Admin user saved.', data: { admin: rec, admins: db.adminUsers } });
    } catch (err: any) {
      const msg = err?.message || 'Team update failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.delete('/api/admin/team/:uid', rateLimit(20, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const owner = await requireAdminPermission(sessionToken, bearerToken, 'team:manage');
      const idx = db.adminUsers.findIndex((a) => a.uid === req.params.uid);
      if (idx === -1) return res.status(404).json({ success: false, message: 'Admin user not found.' });
      const target = db.adminUsers[idx];
      if (target.isFounder || FOUNDER_ADMINS.includes(String(target.email || '').toLowerCase())) {
        return res.status(400).json({ success: false, message: 'Founder Owner account cannot be removed.' });
      }
      db.adminUsers.splice(idx, 1);
      logAudit(owner.email, 'ADMIN_TEAM_REMOVED', `${target.email} (${target.role})`, { actorRole: owner.adminRole, targetType: 'admin_user', targetId: target.uid });
      saveDb(db);
      return res.json({ success: true, message: 'Admin access revoked.', data: { admins: db.adminUsers } });
    } catch (err: any) {
      const msg = err?.message || 'Remove failed.';
      const code = msg.includes('Authentication') ? 401 : msg.includes('Administrator') || msg.includes('Insufficient') ? 403 : 400;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Notifications Read State
  app.post('/api/admin/notifications/read', rateLimit(60, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      await requireAdminPermission(sessionToken, bearerToken, 'notifications:view');
      const { id, all } = req.body || {};
      if (all) {
        db.notifications.forEach((n) => { n.read = true; });
      } else if (id) {
        const target = db.notifications.find((n) => n.id === id);
        if (target) target.read = true;
      }
      saveDb(db);
      return res.json({ success: true, data: { unreadCount: db.notifications.filter((n) => !n.read).length } });
    } catch (err: any) {
      const msg = err?.message || 'Update failed.';
      const code = msg.includes('Authentication') ? 401 : 403;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Real System Health & Diagnostics
  app.get('/api/admin/system-health', rateLimit(60, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      await requireAdminPermission(sessionToken, bearerToken, 'health:view');
      const rzp = getRazorpayConfig();
      const privStats = getDirStats(PRIVATE_PDF_DIR);
      const sampleStats = getDirStats(PUBLIC_SAMPLES_DIR);
      const coverStats = getDirStats(PUBLIC_COVERS_DIR);
      let dbSize = 0;
      let dbReady = false;
      try {
        const st = fs.statSync(DB_FILE);
        dbSize = st.size;
        dbReady = st.isFile();
      } catch {}

      let firestoreDatabaseId = '(default)';
      try {
        const fbCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
        if (fs.existsSync(fbCfgPath)) {
          const parsedFb = JSON.parse(fs.readFileSync(fbCfgPath, 'utf-8'));
          if (parsedFb?.firestoreDatabaseId) firestoreDatabaseId = String(parsedFb.firestoreDatabaseId);
        }
      } catch {}

      const lastPaid = [...db.orders].reverse().find((o) => o.status === 'paid' && Number(o.amount || 0) > 0);
      const webhookErrors = db.webhookEvents.filter((w) => w.status === 'invalid_signature' || w.status === 'error').length;
      const emailConfigured = Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY || db.settings.appscript_api_url);

      return res.json({
        success: true,
        data: {
          checkedAt: new Date().toISOString(),
          apiStatus: dbReady ? 'online' : 'degraded',
          nodeVersion: process.version,
          uptimeSec: Math.round(process.uptime()),
          databaseFileReady: dbReady,
          databaseSizeBytes: dbSize,
          firebaseProjectId: FIREBASE_PROJECT_ID || 'unconfigured',
          firestoreDatabaseId,
          storageStats: {
            privateVaultFiles: privStats.count,
            privateVaultBytes: privStats.bytes,
            sampleFiles: sampleStats.count,
            sampleBytes: sampleStats.bytes,
            coverFiles: coverStats.count,
            coverBytes: coverStats.bytes,
            totalBytes: privStats.bytes + sampleStats.bytes + coverStats.bytes,
          },
          razorpay: {
            configured: rzp.liveReady,
            mode: rzp.mode,
            webhookSecretConfigured: Boolean(rzp.webhookSecret),
            lastVerifiedPaymentAt: lastPaid?.updated_at || lastPaid?.created_at || null,
            webhookErrorsCount: webhookErrors,
          },
          emailService: {
            configured: emailConfigured,
            provider: process.env.RESEND_API_KEY ? 'Resend' : process.env.SMTP_HOST ? 'SMTP' : db.settings.appscript_api_url ? 'Google Apps Script MailApp' : 'None configured',
            note: emailConfigured
              ? 'Email integration configured.'
              : 'No external SMTP/transactional email provider configured yet. Support replies save internally and can be copied to send manually.',
          },
          counts: {
            products: db.products.length,
            missingFileProducts: db.products.filter((pr) => !pr.isArchived && pr.fileStatus !== 'ready').length,
            orders: db.orders.length,
            customers: db.users.length,
            entitlements: db.entitlements.length,
            openTickets: db.tickets.filter((t) => t.status !== 'resolved').length,
            unreadNotifications: db.notifications.filter((n) => !n.read).length,
            recentErrors: db.operationalErrors.length,
          },
          recentErrors: db.operationalErrors.slice(0, 25),
        },
      });
    } catch (err: any) {
      const msg = err?.message || 'Health check failed.';
      const code = msg.includes('Authentication') ? 401 : 403;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Owner-Only Sanitized Full Data Backup Export (Zero Secrets / Zero Password Hashes)
  app.get('/api/admin/backup-export', rateLimit(10, 60_000), async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const owner = await requireAdminPermission(sessionToken, bearerToken, 'backup:export');
      const sanitizedBackup = {
        exportedAt: new Date().toISOString(),
        exportedBy: owner.email,
        schemaVersion: '2.0',
        products: db.products,
        orders: db.orders,
        payments: db.payments,
        entitlements: db.entitlements,
        customers: db.users.map(serializeUser),
        coupons: db.coupons,
        campaigns: db.campaigns,
        tickets: db.tickets,
        newsletterSubscribers: db.newsletterSubscribers,
        cms: db.cms,
        settings: db.settings,
        adminUsers: db.adminUsers,
        auditLogs: db.auditLogs,
      };
      logAudit(owner.email, 'SYSTEM_BACKUP_EXPORTED', `Exported sanitized JSON snapshot (${db.products.length} products, ${db.orders.length} orders)`, {
        actorRole: owner.adminRole,
        targetType: 'system',
      });
      saveDb(db);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="notesbazaar-backup-${new Date().toISOString().slice(0, 10)}.json"`);
      return res.send(JSON.stringify(sanitizedBackup, null, 2));
    } catch (err: any) {
      const msg = err?.message || 'Backup export failed.';
      const code = msg.includes('Authentication') ? 401 : 403;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Payment Gateway Configuration (Safe Metadata Read + Owner-Only Write-Only Encrypted Vault + Live Razorpay Test)
  app.get('/api/admin/payments/config', async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      await requireAdminPermission(sessionToken, bearerToken, 'payments:view');
      const cfg = getRazorpayConfig();
      const origin = `${req.protocol}://${req.get('host')}`;
      return res.json({
        success: true,
        data: {
          liveReady: cfg.liveReady,
          isPlaceholder: cfg.isPlaceholder,
          mode: cfg.mode,
          source: cfg.source,
          keyId: cfg.keyId,
          hasKeySecret: Boolean(cfg.keySecret),
          hasWebhookSecret: Boolean(cfg.webhookSecret),
          updatedAt: cfg.updatedAt,
          updatedBy: cfg.updatedBy,
          webhookEndpointUrl: `${origin}/api/webhooks/razorpay`,
          placeholderKeyId: DUMMY_RAZORPAY_KEY_ID,
        },
      });
    } catch (err: any) {
      const msg = err?.message || 'Unauthorized.';
      const code = msg.includes('Authentication') ? 401 : 403;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.post('/api/admin/payments/config', async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      const owner = await requireAdminPermission(sessionToken, bearerToken, 'settings:critical');
      const body = req.body || {};

      if (body.resetToPlaceholder === true) {
        saveEncryptedPaymentCreds(null);
        logAudit(owner.email, 'PAYMENT_KEYS_RESET_TO_PLACEHOLDER', 'Owner cleared encrypted Razorpay vault back to dummy placeholder state.', {
          actorRole: owner.adminRole,
          targetType: 'payment_config',
        });
        saveDb(db);
        const cfg = getRazorpayConfig();
        return res.json({
          success: true,
          message: 'Razorpay credentials cleared. Dummy placeholder keys are active (paid checkout paused until real keys are entered).',
          data: {
            liveReady: cfg.liveReady,
            isPlaceholder: cfg.isPlaceholder,
            mode: cfg.mode,
            source: cfg.source,
            keyId: cfg.keyId,
            hasKeySecret: Boolean(cfg.keySecret),
            hasWebhookSecret: Boolean(cfg.webhookSecret),
          },
        });
      }

      const existing = loadEncryptedPaymentCreds();
      const nextKeyId = String(body.keyId ?? existing?.keyId ?? '').trim();
      const incomingSecret = String(body.keySecret ?? '').trim();
      const incomingWebhook = String(body.webhookSecret ?? '').trim();
      const nextKeySecret = incomingSecret || existing?.keySecret || '';
      const nextWebhookSecret = incomingWebhook || existing?.webhookSecret || '';

      if (!nextKeyId) {
        return res.status(400).json({ success: false, message: 'Razorpay Key ID is required (starts with rzp_test_ or rzp_live_).' });
      }
      if (!nextKeyId.startsWith('rzp_test_') && !nextKeyId.startsWith('rzp_live_')) {
        return res.status(400).json({
          success: false,
          message: 'Invalid Razorpay Key ID format. Real Razorpay keys always start with rzp_test_ (Test Mode) or rzp_live_ (Live Mode).',
        });
      }
      if (!isPlaceholderKey(nextKeyId) && !nextKeySecret) {
        return res.status(400).json({
          success: false,
          message: 'Razorpay Key Secret is required when saving a real Key ID.',
        });
      }

      const now = new Date().toISOString();
      saveEncryptedPaymentCreds({
        keyId: nextKeyId,
        keySecret: nextKeySecret,
        webhookSecret: nextWebhookSecret,
        updatedAt: now,
        updatedBy: owner.email,
      });

      const cfg = getRazorpayConfig();
      logAudit(owner.email, 'PAYMENT_KEYS_UPDATED', `Razorpay credentials updated (${cfg.liveReady ? cfg.mode : 'placeholder'}, keyId=${nextKeyId.slice(0, 14)}...)`, {
        actorRole: owner.adminRole,
        targetType: 'payment_config',
        newValue: cfg.liveReady ? `active:${cfg.mode}` : 'placeholder',
      });
      saveDb(db);

      return res.json({
        success: true,
        message: cfg.liveReady
          ? `Razorpay ${cfg.mode.toUpperCase()} keys saved securely on the server. Real payments, signature verification, webhooks, and refunds are now active.`
          : 'Dummy placeholder saved. Replace with real Razorpay Test or Live keys whenever you are ready to accept real payments.',
        data: {
          liveReady: cfg.liveReady,
          isPlaceholder: cfg.isPlaceholder,
          mode: cfg.mode,
          source: cfg.source,
          keyId: cfg.keyId,
          hasKeySecret: Boolean(cfg.keySecret),
          hasWebhookSecret: Boolean(cfg.webhookSecret),
          updatedAt: cfg.updatedAt,
          updatedBy: cfg.updatedBy,
        },
      });
    } catch (err: any) {
      const msg = err?.message || 'Unable to update Razorpay credentials.';
      const code = msg.includes('Authentication') ? 401 : 403;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  app.post('/api/admin/payments/test-connection', async (req: Request, res: Response) => {
    try {
      const { sessionToken, bearerToken } = extractTokens(req);
      await requireAdminPermission(sessionToken, bearerToken, 'payments:reconcile');
      const cfg = getRazorpayConfig();
      if (!cfg.liveReady || !cfg.keyId || !cfg.keySecret) {
        return res.status(400).json({
          success: false,
          message: 'Placeholder or incomplete keys detected. Enter your real Razorpay Key ID and Key Secret first to verify live API connectivity.',
        });
      }
      const started = Date.now();
      const authHeader = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
      const resp = await fetch('https://api.razorpay.com/v1/orders?count=1', {
        headers: { Authorization: `Basic ${authHeader}` },
      });
      const latencyMs = Date.now() - started;
      const body = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const rawDesc = String(body?.error?.description || `Razorpay rejected the credentials (HTTP ${resp.status}).`);
        const desc = /access denied|authentication failed/i.test(rawDesc)
          ? `Razorpay returned "${rawDesc}" for ${cfg.keyId}. Verify this key is active (not regenerated/revoked) in Razorpay Dashboard → Settings → API Keys and that your Razorpay Test Mode account is enabled.`
          : rawDesc;
        return res.status(400).json({ success: false, message: desc, data: { connected: false, mode: cfg.mode, latencyMs } });
      }
      return res.json({
        success: true,
        message: `Verified real Razorpay ${cfg.mode.toUpperCase()} API connection in ${latencyMs}ms.`,
        data: { connected: true, mode: cfg.mode, latencyMs, ordersChecked: Array.isArray(body.items) ? body.items.length : 0 },
      });
    } catch (err: any) {
      const msg = err?.message || 'Razorpay connection test failed.';
      const code = msg.includes('Authentication') ? 401 : 403;
      return res.status(code).json({ success: false, message: msg });
    }
  });

  // Unified API Router supporting HttpOnly session cookies, Firebase Auth Bearer tokens, and session tokens
  app.post('/api/gas', rateLimit(120, 60_000), async (req: Request, res: Response) => {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          return res.status(400).json({ success: false, message: 'Invalid JSON payload.', data: null, error: 'INVALID_JSON' });
        }
      }
      const { action, token, payload } = body || {};
      if (!action) {
        return res.status(400).json({ success: false, message: 'Missing API action.', data: null, error: 'MISSING_ACTION' });
      }
      const { sessionToken: cookieOrHeaderToken, bearerToken } = extractTokens(req);
      const effectiveToken = String(token || cookieOrHeaderToken || '');
      const result = await handleUnifiedAction(String(action), effectiveToken, payload || {}, bearerToken);
      const issuedToken = (result.data as { token?: string } | null)?.token;
      if ((action === 'register' || action === 'login') && issuedToken) {
        setSessionCookie(res, String(issuedToken));
      } else if (action === 'logout' || action === 'deleteAccount') {
        clearSessionCookie(res);
      }
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Request failed.';
      const status = msg.includes('Authentication required') ? 401 : msg.includes('Administrator privileges') ? 403 : 400;
      return res.status(status).json({ success: false, message: msg, data: null, error: msg });
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    return res.json({ success: true, data: buildHealthStatus() });
  });

  // Read-only Apps Script source bundle endpoint for Admin one-click copy/download
  app.get('/api/apps-script-bundle', (_req: Request, res: Response) => {
    try {
      const gasDir = path.resolve(__dirname, 'apps-script');
      if (!fs.existsSync(gasDir)) {
        return res.status(404).json({ success: false, message: 'apps-script directory not found.' });
      }
      const preferredOrder = [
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
        'appsscript.json',
      ];
      const existingFiles = fs.readdirSync(gasDir);
      const ordered = [
        ...preferredOrder.filter((f) => existingFiles.includes(f)),
        ...existingFiles.filter((f) => !preferredOrder.includes(f) && (f.endsWith('.gs') || f.endsWith('.json'))),
      ];
      const files: Record<string, string> = {};
      const gsParts: string[] = [
        '/**',
        ' * NotesBazaar – All-In-One Google Apps Script Backend Bundle',
        ' * Paste into script.google.com, set Script Properties, then run initializeNotesBazaar().',
        ' */',
        '',
      ];
      for (const fileName of ordered) {
        const content = fs.readFileSync(path.join(gasDir, fileName), 'utf8');
        files[fileName] = content;
        if (fileName.endsWith('.gs')) {
          gsParts.push(`// ==================== ${fileName} ====================`);
          gsParts.push(content);
          gsParts.push('');
        }
      }
      return res.json({
        success: true,
        data: {
          fileNames: ordered,
          files,
          combinedScript: gsParts.join('\n'),
        },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to read Apps Script files.' });
    }
  });

  // Mount Vite Dev Middleware or Static Production Build
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const safeCode = result.code
            .replace(/await wsTransport\.connect\(handlers\);/g, 'return;')
            .replace(/transport\.connect\(createHMRHandler\(handleMessage\)\);/g, '/* HMR WebSocket disabled */')
            .replace(/throw new Error\("send was called before connect"\);/g, 'return;')
            .replace(/throw new Error\("invoke was called before connect"\);/g, 'return;');
          res.setHeader('Content-Type', 'application/javascript');
          return res.send(safeCode);
        }
      } catch {}
      return next();
    });
    const cleanupSwScript = `
// Self-destructing cleanup service worker: stops intercepting network requests, clears legacy caches, and unregisters itself.
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {}
    try {
      await self.clients.claim();
    } catch {}
    try {
      await self.registration.unregister();
    } catch {}
  })());
});
`;
    app.get(['/dev-sw.js', '/sw.js'], (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Service-Worker-Allowed', '/');
      return res.send(cleanupSwScript);
    });
    app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      return res.send(`
export default function registerDevSW() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function(regs) {
      regs.forEach(function(reg) {
        reg.update().catch(function() {}).finally(function() {
          reg.unregister().catch(function() {});
        });
      });
    }).catch(function() {});
  }
}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '1d', index: false }));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Build output not found. Run npm run build first.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const cfg = getRazorpayConfig();
    console.log(`[NotesBazaar Server] Listening on http://0.0.0.0:${PORT} (mode=${isProduction ? 'prod' : 'dev'}, razorpay=${cfg.liveReady ? cfg.mode : 'not_configured'}, firebase=${FIREBASE_PROJECT_ID || 'unconfigured'})`);
  });
}

startServer().catch((err) => {
  console.error('[NotesBazaar Server] Startup failure:', err);
  process.exit(1);
});
