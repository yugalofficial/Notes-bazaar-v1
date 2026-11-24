import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import type { Request, Response, NextFunction } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Persistent local store (used when Google Apps Script Web App URL is not yet attached)
const DATA_DIR = path.resolve(process.env.NB_DATA_DIR || '/tmp/notesbazaar-data');
const DB_FILE = path.join(DATA_DIR, 'database.json');
const PRIVATE_PDF_DIR = path.join(DATA_DIR, 'private_pdfs');

const FOUNDER_ADMINS = ['yugalofficial63@gmail.com', 'yugalna28@gmail.com'];
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_SECRET =
  process.env.NB_TOKEN_SIGNING_SECRET ||
  crypto.createHash('sha256').update(process.env.RAZORPAY_KEY_SECRET || 'notesbazaar-local-dev-secret-v2').digest('hex');

interface DbStore {
  users: any[];
  products: any[];
  orders: any[];
  payments: any[];
  entitlements: any[];
  downloads: any[];
  reviews: any[];
  coupons: any[];
  campaigns: any[];
  tickets: any[];
  settings: Record<string, any>;
  auditLogs: any[];
}

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PRIVATE_PDF_DIR)) fs.mkdirSync(PRIVATE_PDF_DIR, { recursive: true });
}

function defaultSeedDatabase(): DbStore {
  const now = new Date().toISOString();
  return {
    users: [],
    products: [
      {
        id: 'NB-STATIC-GK-2026',
        title: 'NotesBazaar – Static GK 2026',
        category: 'Static GK & General Awareness',
        examType: 'SSC',
        productType: 'Digital PDF',
        price: 99,
        originalPrice: 699,
        currency: 'INR',
        description:
          'Comprehensive 170+ pages exam-oriented Static GK digital notes updated up to December 2025. Structured for rapid revision with high-yield tables, awards, national parks, rivers, dams, art & culture, sports trophies, superlatives, and key exam facts.',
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
        previewImages: [],
        driveFileId: '',
        fileName: 'NotesBazaar_Static_GK_2026.pdf',
        fileSizeLabel: 'Awaiting PDF upload',
        fileStatus: 'file_pending',
        isEnabled: true,
        isBestseller: true,
        isArchived: false,
        downloadLimit: 5,
        rating: 0,
        reviewsCount: 0,
        createdAt: '2025-12-20T09:00:00.000Z',
        updatedAt: now,
      },
      {
        id: 'prod_ssc_math_01',
        title: 'Complete SSC Mathematics Topper Notes',
        category: 'Quantitative Aptitude',
        examType: 'SSC',
        productType: 'Digital PDF',
        price: 299,
        originalPrice: 999,
        currency: 'INR',
        description:
          'Structured Arithmetic and Advance Maths revision notes with proven shortcut methods, geometry diagrams, trigonometry identities, and exam-tested formula sheets.',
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
        previewImages: [],
        driveFileId: '',
        fileName: 'NotesBazaar_SSC_Mathematics.pdf',
        fileSizeLabel: 'Awaiting PDF upload',
        fileStatus: 'file_pending',
        isEnabled: true,
        isBestseller: true,
        isArchived: false,
        downloadLimit: 5,
        rating: 0,
        reviewsCount: 0,
        createdAt: '2025-11-10T09:00:00.000Z',
        updatedAt: now,
      },
      {
        id: 'prod_upsc_hist_02',
        title: 'UPSC GS Paper 1: Modern Indian History (1757–1947)',
        category: 'History & Polity',
        examType: 'UPSC',
        productType: 'Digital PDF',
        price: 499,
        originalPrice: 1499,
        currency: 'INR',
        description:
          'Chronological timeline charts, Governor-Generals matrix, freedom struggle milestones, constitutional acts, and concise Prelims + Mains revision pointers.',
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
        previewImages: [],
        driveFileId: '',
        fileName: 'NotesBazaar_Modern_History_UPSC.pdf',
        fileSizeLabel: 'Awaiting PDF upload',
        fileStatus: 'file_pending',
        isEnabled: true,
        isBestseller: true,
        isArchived: false,
        downloadLimit: 5,
        rating: 0,
        reviewsCount: 0,
        createdAt: '2025-10-15T09:00:00.000Z',
        updatedAt: now,
      },
      {
        id: 'prod_bank_reason_03',
        title: 'Banking & Insurance Reasoning & Puzzles Mastery',
        category: 'Reasoning & Economy',
        examType: 'Banking',
        productType: 'Digital PDF',
        price: 349,
        originalPrice: 899,
        currency: 'INR',
        description:
          'Step-by-step decoding methods for seating arrangements, circular and floor puzzles, syllogism rules, machine input-output, and RBI monetary policy notes.',
        pagesCount: '150+ Pages',
        updatedLabel: 'IBPS & SBI Mains Edition',
        examSuitability: ['IBPS PO / Clerk', 'SBI PO / Clerk', 'RBI Assistant', 'LIC AAO'],
        keyTopics: [
          'Syllogism "Only a Few" Rules',
          'Circular, Linear & Floor-Flat Puzzles',
          'Machine Input-Output & Coded Inequality',
          'RBI Monetary Policy & Basel III Notes',
        ],
        previewImages: [],
        driveFileId: '',
        fileName: 'NotesBazaar_Banking_Reasoning.pdf',
        fileSizeLabel: 'Awaiting PDF upload',
        fileStatus: 'file_pending',
        isEnabled: true,
        isBestseller: false,
        isArchived: false,
        downloadLimit: 5,
        rating: 0,
        reviewsCount: 0,
        createdAt: '2025-09-28T09:00:00.000Z',
        updatedAt: now,
      },
      {
        id: 'prod_railway_gs_04',
        title: 'Railways RRB NTPC General Science & Tech Capsule',
        category: 'General Science',
        examType: 'Railways',
        productType: 'Digital PDF',
        price: 199,
        originalPrice: 599,
        currency: 'INR',
        description:
          'High-yield Physics, Chemistry, and Biology revision summary covering SI units, optics, alloys, ores, human biology, vitamins, diseases, and ISRO missions.',
        pagesCount: '140+ Pages',
        updatedLabel: 'RRB NTPC & Group D Edition',
        examSuitability: ['RRB NTPC CBT 1 & 2', 'RRB Group D', 'RRB ALP'],
        keyTopics: [
          'Physics Optics, Electricity & SI Units',
          'Chemistry Alloys, Ores & pH Scale',
          'Human Biology, Vitamins & Diseases',
          'ISRO Missions & Defence Technology',
        ],
        previewImages: [],
        driveFileId: '',
        fileName: 'NotesBazaar_Railways_General_Science.pdf',
        fileSizeLabel: 'Awaiting PDF upload',
        fileStatus: 'file_pending',
        isEnabled: true,
        isBestseller: false,
        isArchived: false,
        downloadLimit: 5,
        rating: 0,
        reviewsCount: 0,
        createdAt: '2025-09-05T09:00:00.000Z',
        updatedAt: now,
      },
    ],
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
        usageLimit: 500,
        usedCount: 0,
        expiresAt: '',
        isActive: true,
        createdAt: now,
      },
    ],
    campaigns: [],
    tickets: [],
    settings: {
      business_name: 'NotesBazaar',
      brand_tagline: 'Your Success Partner',
      hero_title: 'Exam-Ready Digital Notes Built for Faster Revision',
      hero_subtitle:
        'Structured, concise, exam-oriented PDF study packs for SSC, Railways, Banking, and State PSC aspirants.',
      contact_email: process.env.ADMIN_EMAIL || 'support@notesbazaar.co',
      website_url: process.env.APP_URL || 'http://localhost:3000',
      download_limit_default: 5,
      enable_razorpay: true,
      announcement_enabled: true,
      announcement_text: 'Static GK 2026 (170+ Pages) available at ₹99 introductory offer',
    },
    auditLogs: [],
  };
}

function loadDb(): DbStore {
  ensureDirs();
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
      return { ...defaultSeedDatabase(), ...parsed };
    }
  } catch {}
  const seeded = defaultSeedDatabase();
  saveDb(seeded);
  return seeded;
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

function getRazorpayConfig() {
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const explicitMode = (process.env.RAZORPAY_MODE || '').trim().toLowerCase();
  const liveReady = Boolean(keyId && keySecret && explicitMode !== 'demo');
  return {
    keyId,
    keySecret,
    webhookSecret,
    mode: liveReady ? (keyId.startsWith('rzp_live_') ? 'live' : 'test') : 'demo',
    liveReady,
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

function logAudit(actorEmail: string, action: string, details: any) {
  db.auditLogs.push({
    id: genId('LOG'),
    userEmail: actorEmail,
    action,
    details: typeof details === 'string' ? details : JSON.stringify(details),
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) db.auditLogs = db.auditLogs.slice(-500);
}

function serializeUser(u: any) {
  const purchasedNotes = Array.from(
    new Set(
      db.entitlements
        .filter((e) => e.userEmail.toLowerCase() === u.email.toLowerCase() && e.status === 'active')
        .map((e) => e.productId)
    )
  );
  const isAdmin = FOUNDER_ADMINS.includes(u.email.toLowerCase()) || u.role === 'admin';
  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    role: isAdmin ? 'admin' : 'user',
    status: u.status || 'active',
    emailVerified: Boolean(u.emailVerified),
    purchasedNotes,
    membershipType: u.membershipType || 'none',
    membershipExpiry: u.membershipExpiry,
    referralCode: u.referralCode,
    phone: u.phone || '',
    createdAt: u.createdAt,
  };
}

function requireUser(token: string) {
  const decoded = verifySignedToken(token);
  if (!decoded) throw new Error('Authentication required. Please sign in to continue.');
  const user = db.users.find((u) => u.uid === decoded.uid && u.email.toLowerCase() === String(decoded.email).toLowerCase());
  if (!user || user.status === 'suspended') throw new Error('Session expired or account unavailable.');
  return user;
}

function requireAdmin(token: string) {
  const user = requireUser(token);
  const isAdmin = FOUNDER_ADMINS.includes(user.email.toLowerCase()) || user.role === 'admin';
  if (!isAdmin) throw new Error('Administrator privileges required.');
  return user;
}

function computeAuthoritativePricing(productId: string, couponCode?: string) {
  const canonicalId = resolveProductAlias(productId);
  const prod = db.products.find((p) => p.id === canonicalId || p.id === productId);
  if (!prod) throw new Error('Product not found in catalog.');
  if (prod.isArchived || prod.isEnabled === false) throw new Error('This product is currently unavailable.');

  const basePrice = Number(prod.price || 0);
  let discountAmount = 0;
  let appliedCoupon: string | null = null;

  if (couponCode && couponCode.trim()) {
    const clean = couponCode.trim().toUpperCase();
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === clean);
    if (!coupon) throw new Error('Invalid or expired coupon code.');
    if (!coupon.isActive) throw new Error('This coupon code is inactive.');
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
      throw new Error('This coupon code has expired.');
    }
    if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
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
    basePrice,
    discountAmount,
    finalAmount: Math.max(0, Math.round(basePrice - discountAmount)),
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
    razorpayMode: rzp.mode,
    flagshipProductReady: Boolean(flagship),
    flagshipPdfAttached: Boolean(flagship && flagship.fileStatus === 'ready'),
    checkedAt: new Date().toISOString(),
  };
}

async function handleUnifiedAction(action: string, token: string, payload: Record<string, any>) {
  const p = payload || {};
  switch (action) {
    case 'health':
      return { message: 'NotesBazaar API is online.', data: buildHealthStatus() };

    case 'initialize':
      saveDb(db);
      return { message: 'Local store verified and ready.', data: buildHealthStatus() };

    case 'getProducts': {
      const includeDisabled = Boolean(p.includeDisabled);
      const products = db.products
        .filter((prod) => includeDisabled || (!prod.isArchived && prod.isEnabled !== false))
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
      const role = FOUNDER_ADMINS.includes(email) ? 'admin' : 'user';
      const now = new Date().toISOString();
      const user = {
        uid,
        email,
        displayName,
        passwordHash: hashPassword(password),
        role,
        status: 'active',
        emailVerified: true,
        membershipType: 'none',
        referralCode: `NB-${uid.slice(-6)}`,
        phone: String(p.phone || '').slice(0, 20),
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      logAudit(email, 'USER_REGISTER', 'Account created');
      saveDb(db);
      const sessionToken = createSignedToken({ uid, email, role });
      return { message: 'Account created successfully.', data: { token: sessionToken, user: serializeUser(user) } };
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
      return { message: 'Signed in successfully.', data: { token: sessionToken, user: serializeUser(user) } };
    }

    case 'logout': {
      const decoded = verifySignedToken(token);
      if (decoded?.jti) revokedJtis.add(decoded.jti);
      return { message: 'Signed out successfully.', data: { loggedOut: true } };
    }

    case 'getMe': {
      const user = requireUser(token);
      return { message: 'Session active.', data: { user: serializeUser(user) } };
    }

    case 'verifyEmail':
      return { message: 'Email verified.', data: { verified: true } };

    case 'requestPasswordReset': {
      const email = String(p.email || '').trim().toLowerCase();
      const user = db.users.find((u) => u.email.toLowerCase() === email);
      let devToken: string | undefined;
      if (user) {
        devToken = crypto.randomBytes(5).toString('hex').toUpperCase();
        user.resetToken = devToken;
        user.resetExpiresAt = Date.now() + 30 * 60 * 1000;
        logAudit(email, 'PASSWORD_RESET_REQUESTED', 'Reset token issued');
        saveDb(db);
      }
      return {
        message: 'If an account matches this email, a password reset code has been generated.',
        data: { requested: true, message: 'Reset token issued.', ...(isProduction ? {} : { devResetToken: devToken }) },
      };
    }

    case 'resetPassword': {
      const email = String(p.email || '').trim().toLowerCase();
      const resetToken = String(p.resetToken || '').trim().toUpperCase();
      const newPassword = String(p.newPassword || '');
      if (newPassword.length < 8) throw new Error('New password must be at least 8 characters long.');
      const user = db.users.find(
        (u) => u.email.toLowerCase() === email && u.resetToken === resetToken && Number(u.resetExpiresAt || 0) > Date.now()
      );
      if (!user) throw new Error('Invalid or expired password reset code.');
      user.passwordHash = hashPassword(newPassword);
      user.resetToken = '';
      user.resetExpiresAt = 0;
      user.updatedAt = new Date().toISOString();
      logAudit(email, 'PASSWORD_RESET_COMPLETED', 'Password updated');
      saveDb(db);
      return { message: 'Password updated successfully.', data: { reset: true } };
    }

    case 'updateProfile': {
      const user = requireUser(token);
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

    case 'validateCoupon': {
      const priced = computeAuthoritativePricing(String(p.productId || ''), String(p.couponCode || ''));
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
      const user = requireUser(token);
      const priced = computeAuthoritativePricing(String(p.productId || ''), p.couponCode ? String(p.couponCode) : undefined);
      const canonicalProdId = priced.product.id;

      const alreadyOwned = db.entitlements.some(
        (e) => e.userEmail.toLowerCase() === user.email.toLowerCase() && e.productId === canonicalProdId && e.status === 'active'
      );
      if (alreadyOwned) throw new Error('You already own this study pack. Access it anytime in My Library.');

      const orderId = genId('ORD');
      const now = new Date().toISOString();
      const cfg = getRazorpayConfig();

      if (priced.finalAmount === 0) {
        const freeRzpOrderId = `order_free_${orderId}`;
        db.orders.push({
          id: orderId,
          razorpay_order_id: freeRzpOrderId,
          uid: user.uid,
          user_email: user.email,
          product_id: canonicalProdId,
          product_title: priced.product.title,
          subtotal: priced.basePrice,
          discount_amount: priced.discountAmount,
          amount: 0,
          currency: 'INR',
          coupon_code: priced.appliedCoupon || '',
          status: 'pending',
          delivery_status: 'pending',
          payment_id: '',
          provider: 'coupon',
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
            couponCode: priced.appliedCoupon,
            currency: 'INR',
            productId: canonicalProdId,
            productTitle: priced.product.title,
          },
        };
      }

      let rzpOrderId = `order_demo_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      let mode: 'live' | 'test' | 'demo' = 'demo';

      if (cfg.liveReady) {
        const authHeader = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64');
        const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: { Authorization: `Basic ${authHeader}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: priced.finalAmount * 100,
            currency: 'INR',
            receipt: orderId.slice(0, 40),
            notes: { orderId, productId: canonicalProdId, userEmail: user.email },
          }),
        });
        const rzpData = await rzpResp.json();
        if (!rzpResp.ok || !rzpData?.id) {
          throw new Error(rzpData?.error?.description || 'Failed to create Razorpay order.');
        }
        rzpOrderId = rzpData.id;
        mode = cfg.keyId.startsWith('rzp_live_') ? 'live' : 'test';
      }

      db.orders.push({
        id: orderId,
        razorpay_order_id: rzpOrderId,
        uid: user.uid,
        user_email: user.email,
        product_id: canonicalProdId,
        product_title: priced.product.title,
        subtotal: priced.basePrice,
        discount_amount: priced.discountAmount,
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
      logAudit(user.email, 'ORDER_CREATED', { orderId, rzpOrderId, amount: priced.finalAmount, mode });
      saveDb(db);

      return {
        message: 'Razorpay order created.',
        data: {
          orderId,
          razorpayOrderId: rzpOrderId,
          keyId: cfg.keyId || 'rzp_test_demo_mode',
          mode,
          amountInr: priced.finalAmount,
          amountPaise: priced.finalAmount * 100,
          subtotalInr: priced.basePrice,
          discountInr: priced.discountAmount,
          couponCode: priced.appliedCoupon,
          currency: 'INR',
          productId: canonicalProdId,
          productTitle: priced.product.title,
        },
      };
    }

    case 'verifyPayment': {
      const user = requireUser(token);
      const rzpOrderId = String(p.razorpay_order_id || p.razorpayOrderId || '');
      const rzpPaymentId = String(p.razorpay_payment_id || p.razorpayPaymentId || '');
      const rzpSignature = String(p.razorpay_signature || p.razorpaySignature || '');

      if (!rzpOrderId || !rzpPaymentId) throw new Error('Missing Razorpay order ID or payment ID.');
      const order = db.orders.find((o) => o.razorpay_order_id === rzpOrderId);
      if (!order) throw new Error('Order record not found.');
      if (order.user_email.toLowerCase() !== user.email.toLowerCase()) {
        throw new Error('Order does not belong to your account.');
      }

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
          },
        };
      }

      const cfg = getRazorpayConfig();
      let paymentMethod = 'Razorpay';

      if (order.amount === 0 && rzpOrderId.startsWith('order_free_')) {
        paymentMethod = '100% Coupon';
      } else if (rzpOrderId.startsWith('order_demo_') && !cfg.liveReady) {
        paymentMethod = 'Razorpay Test Checkout';
      } else {
        if (!cfg.keySecret || !cfg.keyId) throw new Error('Razorpay server secret is not configured.');
        const expectedSig = crypto
          .createHmac('sha256', cfg.keySecret)
          .update(`${rzpOrderId}|${rzpPaymentId}`)
          .digest('hex');
        if (!timingSafeHexCompare(expectedSig, rzpSignature)) {
          order.status = 'failed';
          order.updated_at = new Date().toISOString();
          logAudit(user.email, 'PAYMENT_SIGNATURE_FAILED', { orderId: order.id, rzpPaymentId });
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
      order.delivery_status = prod?.fileStatus === 'ready' ? 'delivered' : 'awaiting_pdf';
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
          user_email: order.user_email,
          amount_inr: order.amount,
          currency: 'INR',
          method: paymentMethod,
          status: 'paid',
          created_at: now,
        });
      }

      grantEntitlement(user.uid, user.email, order.product_id, order.id, prod?.downloadLimit || 5);
      logAudit(user.email, 'PAYMENT_VERIFIED', { orderId: order.id, paymentId: rzpPaymentId, amount: order.amount });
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
        },
      };
    }

    case 'reconcilePayment': {
      const user = requireUser(token);
      const order = db.orders.find(
        (o) => (p.orderId && o.id === p.orderId) || (p.razorpayOrderId && o.razorpay_order_id === p.razorpayOrderId)
      );
      if (!order) throw new Error('Order not found.');
      if (user.role !== 'admin' && order.user_email.toLowerCase() !== user.email.toLowerCase()) {
        throw new Error('Unauthorized.');
      }
      return {
        message: order.status === 'paid' ? 'Order is already paid.' : 'Order status checked.',
        data: { reconciled: order.status === 'paid', status: order.status, orderId: order.id },
      };
    }

    case 'getMyLibrary': {
      const user = requireUser(token);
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
      const user = requireUser(token);
      const orders = db.orders
        .filter((o) => o.user_email.toLowerCase() === user.email.toLowerCase())
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return { message: 'Orders loaded.', data: { orders } };
    }

    case 'getMyDownloads': {
      const user = requireUser(token);
      const downloads = db.downloads
        .filter((d) => d.userEmail.toLowerCase() === user.email.toLowerCase())
        .sort((a, b) => new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime());
      return { message: 'Downloads loaded.', data: { downloads } };
    }

    case 'getMyTickets': {
      const user = requireUser(token);
      const tickets = db.tickets
        .filter((t) => t.email.toLowerCase() === user.email.toLowerCase())
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return { message: 'Tickets loaded.', data: { tickets } };
    }

    case 'downloadProduct': {
      const user = requireUser(token);
      const prodId = resolveProductAlias(String(p.productId || ''));
      const isAdmin = FOUNDER_ADMINS.includes(user.email.toLowerCase()) || user.role === 'admin';
      const ent = db.entitlements.find(
        (e) => e.userEmail.toLowerCase() === user.email.toLowerCase() && e.productId === prodId && e.status === 'active'
      );
      if (!ent && !isAdmin) throw new Error('Access denied. Please purchase this study pack first.');

      const prod = db.products.find((pr) => pr.id === prodId);
      if (!prod) throw new Error('Product not found.');

      const localPdfPath = prod.localPdfFile ? path.join(PRIVATE_PDF_DIR, prod.localPdfFile) : '';
      if (!localPdfPath || !fs.existsSync(localPdfPath)) {
        throw new Error('The PDF file for this study pack is awaiting upload by the administrator.');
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
        uid: user.uid,
        userEmail: user.email,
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
      const user = token ? (() => { try { return requireUser(token); } catch { return null; } })() : null;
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
        orderId: String(p.orderId || ''),
        subject,
        message,
        status: 'open',
        adminReply: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      db.tickets.push(ticket);
      logAudit(email, 'SUPPORT_TICKET_CREATED', subject);
      saveDb(db);
      return { message: 'Support ticket submitted.', data: { ticket } };
    }

    case 'saveReview': {
      const user = requireUser(token);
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
      const user = requireUser(token);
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
    // Admin Actions
    // =========================================================================
    case 'getAdminDashboard': {
      requireAdmin(token);
      let grossSales = 0;
      let refundedAmount = 0;
      let paidOrders = 0;
      let pendingOrders = 0;
      let failedOrders = 0;
      let refundedOrders = 0;
      const salesByDay: Record<string, number> = {};
      const productRevenue: Record<string, number> = {};

      for (const o of db.orders) {
        if (o.status === 'paid') {
          paidOrders++;
          grossSales += Number(o.amount || 0);
          const day = String(o.created_at || '').slice(0, 10) || 'Today';
          salesByDay[day] = (salesByDay[day] || 0) + Number(o.amount || 0);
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
        .slice(-14)
        .map((date) => ({ date, revenue: salesByDay[date] }));

      return {
        message: 'Admin dashboard loaded.',
        data: {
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
            totalProducts: db.products.filter((pr) => !pr.isArchived).length,
            totalDownloads: db.downloads.length,
            openTickets: db.tickets.filter((t) => t.status !== 'resolved').length,
          },
          dailySeries,
          productRevenue,
          products: db.products,
          orders: [...db.orders].reverse(),
          payments: [...db.payments].reverse(),
          customers: db.users.map(serializeUser),
          coupons: db.coupons,
          campaigns: db.campaigns,
          tickets: [...db.tickets].reverse(),
          auditLogs: [...db.auditLogs].slice(-50).reverse(),
          setup: buildHealthStatus(),
        },
      };
    }

    case 'adminSaveProduct': {
      const admin = requireAdmin(token);
      const id = String(p.id || p.productId || '').trim() || genId('NB');
      const title = String(p.title || '').trim();
      if (!title) throw new Error('Product title is required.');
      const now = new Date().toISOString();
      const idx = db.products.findIndex((pr) => pr.id === id);
      const existing = idx >= 0 ? db.products[idx] : null;

      const updated = {
        ...(existing || {}),
        id,
        title,
        category: String(p.category || existing?.category || 'General'),
        examType: String(p.examType || existing?.examType || 'SSC'),
        productType: String(p.productType || 'Digital PDF'),
        price: Math.max(0, Math.round(Number(p.price ?? existing?.price ?? 99))),
        originalPrice: Math.max(0, Math.round(Number(p.originalPrice ?? existing?.originalPrice ?? 0))) || undefined,
        currency: 'INR',
        description: String(p.description ?? existing?.description ?? ''),
        pagesCount: String(p.pagesCount ?? existing?.pagesCount ?? ''),
        updatedLabel: String(p.updatedLabel ?? existing?.updatedLabel ?? ''),
        examSuitability: Array.isArray(p.examSuitability) ? p.examSuitability : existing?.examSuitability || [],
        keyTopics: Array.isArray(p.keyTopics) ? p.keyTopics : existing?.keyTopics || [],
        previewImages: Array.isArray(p.previewImages) ? p.previewImages : existing?.previewImages || [],
        driveFileId: p.driveFileId !== undefined ? String(p.driveFileId) : existing?.driveFileId || '',
        fileName: String(p.fileName || existing?.fileName || `${id}.pdf`),
        fileSizeLabel: String(p.fileSizeLabel || existing?.fileSizeLabel || 'Awaiting PDF upload'),
        fileStatus: existing?.localPdfFile || p.driveFileId ? 'ready' : existing?.fileStatus || 'file_pending',
        isEnabled: p.isEnabled !== undefined ? Boolean(p.isEnabled) : existing?.isEnabled ?? true,
        isBestseller: p.isBestseller !== undefined ? Boolean(p.isBestseller) : Boolean(existing?.isBestseller),
        isArchived: p.isArchived !== undefined ? Boolean(p.isArchived) : Boolean(existing?.isArchived),
        downloadLimit: Math.max(1, Math.round(Number(p.downloadLimit ?? existing?.downloadLimit ?? 5))),
        rating: existing?.rating || 0,
        reviewsCount: existing?.reviewsCount || 0,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (idx >= 0) db.products[idx] = updated;
      else db.products.unshift(updated);

      logAudit(admin.email, existing ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED', `${id} (${title})`);
      saveDb(db);
      return { message: 'Product saved.', data: { product: updated } };
    }

    case 'adminDeleteProduct': {
      const admin = requireAdmin(token);
      const id = String(p.productId || p.id || '');
      const idx = db.products.findIndex((pr) => pr.id === id);
      if (idx === -1) throw new Error('Product not found.');
      const hasOrders = db.orders.some((o) => o.product_id === id);
      if (hasOrders || !p.hardDelete) {
        db.products[idx].isArchived = true;
        db.products[idx].isEnabled = false;
        logAudit(admin.email, 'PRODUCT_ARCHIVED', id);
      } else {
        db.products.splice(idx, 1);
        logAudit(admin.email, 'PRODUCT_DELETED', id);
      }
      saveDb(db);
      return { message: 'Product removed.', data: { productId: id } };
    }

    case 'adminUploadProduct': {
      const admin = requireAdmin(token);
      const prodId = resolveProductAlias(String(p.productId || ''));
      const prod = db.products.find((pr) => pr.id === prodId);
      if (!prod) throw new Error('Product not found.');

      if (p.driveFileId && !p.base64Data) {
        prod.driveFileId = String(p.driveFileId).trim();
        prod.fileStatus = 'ready';
        prod.fileSizeLabel = 'Linked Drive PDF';
        prod.updatedAt = new Date().toISOString();
        logAudit(admin.email, 'PRODUCT_DRIVE_FILE_LINKED', `${prodId} -> ${prod.driveFileId}`);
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

      const sizeLabel =
        buf.length >= 1024 * 1024
          ? `${(buf.length / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.max(1, Math.round(buf.length / 1024))} KB`;

      prod.localPdfFile = safeFile;
      prod.driveFileId = `local_private_${safeFile}`;
      prod.fileName = String(p.fileName || `${prodId}.pdf`);
      prod.fileSizeLabel = sizeLabel;
      prod.fileStatus = 'ready';
      prod.updatedAt = new Date().toISOString();
      logAudit(admin.email, 'PRODUCT_PDF_UPLOADED', `${prodId} (${sizeLabel})`);
      saveDb(db);

      return {
        message: 'PDF uploaded to private storage.',
        data: { productId: prodId, driveFileId: prod.driveFileId, fileName: prod.fileName, fileSizeLabel: sizeLabel, fileStatus: 'ready' },
      };
    }

    case 'adminUpdateOrder': {
      const admin = requireAdmin(token);
      const order = db.orders.find((o) => o.id === p.orderId);
      if (!order) throw new Error('Order not found.');
      const now = new Date().toISOString();

      if (p.operation === 'refund' || p.status === 'refunded') {
        const refundId = genId('RFND');
        order.status = 'refunded';
        order.delivery_status = 'revoked';
        order.refund_id = refundId;
        order.refund_reason = String(p.reason || 'Admin initiated refund');
        order.updated_at = now;
        const ent = db.entitlements.find((e) => e.orderId === order.id && e.status === 'active');
        if (ent) ent.status = 'revoked';
        logAudit(admin.email, 'ORDER_REFUNDED', `${order.id} (${refundId})`);
        saveDb(db);
        return { message: 'Order refunded and entitlement revoked.', data: { orderId: order.id, refundId } };
      }

      if (p.operation === 'reset_downloads') {
        const ent = db.entitlements.find((e) => e.orderId === order.id);
        if (ent) ent.downloadCount = 0;
        logAudit(admin.email, 'DOWNLOAD_LIMIT_RESET', order.id);
        saveDb(db);
        return { message: 'Download counter reset to 0.', data: { orderId: order.id } };
      }

      if (p.status) order.status = String(p.status);
      if (p.deliveryStatus) order.delivery_status = String(p.deliveryStatus);
      order.updated_at = now;
      logAudit(admin.email, 'ORDER_UPDATED', `${order.id} -> ${order.status}`);
      saveDb(db);
      return { message: 'Order updated.', data: { orderId: order.id } };
    }

    case 'adminUpdateCustomer': {
      const admin = requireAdmin(token);
      const user = db.users.find((u) => u.uid === (p.userId || p.uid));
      if (!user) throw new Error('Customer not found.');
      if (p.status === 'active' || p.status === 'suspended') user.status = p.status;
      if (p.role === 'user' || p.role === 'admin') user.role = p.role;
      if (p.grantProductId) {
        grantEntitlement(user.uid, user.email, String(p.grantProductId), `ADMIN_GRANT_${Date.now()}`, 5);
      }
      user.updatedAt = new Date().toISOString();
      logAudit(admin.email, 'CUSTOMER_UPDATED', `${user.email} (${user.status}/${user.role})`);
      saveDb(db);
      return { message: 'Customer updated.', data: { user: serializeUser(user) } };
    }

    case 'adminManageCoupon': {
      const admin = requireAdmin(token);
      const code = String(p.code || '').trim().toUpperCase();
      if (!code) throw new Error('Coupon code is required.');
      const idx = db.coupons.findIndex((c) => c.code.toUpperCase() === code);
      if (p.operation === 'delete') {
        if (idx >= 0) db.coupons.splice(idx, 1);
        logAudit(admin.email, 'COUPON_DELETED', code);
        saveDb(db);
        return { message: 'Coupon deleted.', data: { deleted: true } };
      }
      const rec = {
        id: idx >= 0 ? db.coupons[idx].id : genId('CPN'),
        code,
        discountType: p.discountType === 'fixed' ? 'fixed' : 'percent',
        discountValue: Math.max(0, Number(p.discountValue || 10)),
        minOrderAmount: Math.max(0, Number(p.minOrderAmount || 0)),
        maxDiscount: Math.max(0, Number(p.maxDiscount || 0)),
        applicableProductId: String(p.applicableProductId || 'ALL'),
        usageLimit: Math.max(0, Math.round(Number(p.usageLimit || 0))),
        usedCount: idx >= 0 ? db.coupons[idx].usedCount : 0,
        expiresAt: String(p.expiresAt || ''),
        isActive: p.isActive !== false,
        createdAt: idx >= 0 ? db.coupons[idx].createdAt : new Date().toISOString(),
      };
      if (idx >= 0) db.coupons[idx] = rec;
      else db.coupons.push(rec);
      logAudit(admin.email, 'COUPON_SAVED', code);
      saveDb(db);
      return { message: 'Coupon saved.', data: { coupon: rec } };
    }

    case 'adminManageCampaign': {
      const admin = requireAdmin(token);
      const id = String(p.id || p.campaignId || '');
      const idx = db.campaigns.findIndex((c) => c.id === id);
      if (p.operation === 'delete') {
        if (idx >= 0) db.campaigns.splice(idx, 1);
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
      else db.campaigns.push(rec);
      logAudit(admin.email, 'CAMPAIGN_SAVED', rec.title);
      saveDb(db);
      return { message: 'Campaign saved.', data: { campaign: rec } };
    }

    case 'adminReplyTicket': {
      const admin = requireAdmin(token);
      const ticket = db.tickets.find((t) => t.id === p.ticketId);
      if (!ticket) throw new Error('Ticket not found.');
      ticket.adminReply = String(p.adminReply || p.reply || '').slice(0, 2000);
      ticket.status = String(p.status || 'resolved');
      ticket.updated_at = new Date().toISOString();
      logAudit(admin.email, 'TICKET_REPLIED', `${ticket.id} -> ${ticket.status}`);
      saveDb(db);
      return { message: 'Ticket updated.', data: { ticket } };
    }

    case 'adminSaveSettings': {
      const admin = requireAdmin(token);
      const updates = p.settings || p;
      const blocked = ['razorpay_key_secret', 'razorpay_webhook_secret', 'token_signing_secret'];
      for (const [k, v] of Object.entries(updates || {})) {
        if (blocked.includes(k.toLowerCase())) continue;
        db.settings[k] = v;
      }
      logAudit(admin.email, 'SETTINGS_UPDATED', Object.keys(updates || {}).join(','));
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

  app.use(cors());

  // Razorpay Webhook with raw body HMAC-SHA256 verification
  app.post(
    '/api/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req: Request, res: Response) => {
      const cfg = getRazorpayConfig();
      const signature = String(req.headers['x-razorpay-signature'] || '');
      const secret = cfg.webhookSecret || cfg.keySecret;
      if (!secret) {
        return res.status(503).json({ success: false, error: 'Webhook secret not configured.' });
      }
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body || {});
      const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      if (!timingSafeHexCompare(expected, signature)) {
        return res.status(400).json({ success: false, error: 'Invalid webhook signature.' });
      }
      try {
        const event = JSON.parse(rawBody);
        const paymentEntity = event?.payload?.payment?.entity;
        if (paymentEntity?.order_id) {
          const order = db.orders.find((o) => o.razorpay_order_id === paymentEntity.order_id);
          if (order && (event.event === 'payment.captured' || event.event === 'order.paid') && order.status !== 'paid') {
            order.status = 'paid';
            order.payment_id = String(paymentEntity.id);
            order.verified_by_server = true;
            order.updated_at = new Date().toISOString();
            grantEntitlement(order.uid, order.user_email, order.product_id, order.id, 5);
            saveDb(db);
          }
        }
        return res.status(200).json({ received: true, event: event?.event });
      } catch {
        return res.status(400).json({ success: false, error: 'Malformed webhook body.' });
      }
    }
  );

  // Larger JSON limit to support Admin base64 PDF upload up to ~20 MB
  app.use(express.json({ limit: '25mb' }));
  app.use(express.text({ type: 'text/plain', limit: '25mb' }));

  // Unified Zero-Firebase API Router matching Google Apps Script ApiRouter.gs contract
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
      const result = await handleUnifiedAction(String(action), String(token || ''), payload || {});
      return res.json({ success: true, message: result.message, data: result.data, error: null });
    } catch (err: any) {
      const msg = err?.message || 'Request failed.';
      return res.status(400).json({ success: false, message: msg, data: null, error: msg });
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
    app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript');
      return res.send(`
export default function registerDevSW() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/dev-sw.js?dev-sw', { scope: '/', type: 'module' }).catch(function() {});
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
    console.log(`[NotesBazaar Server] Listening on http://0.0.0.0:${PORT} (mode=${isProduction ? 'prod' : 'dev'}, razorpay=${cfg.mode}, zero-firebase=true)`);
  });
}

startServer().catch((err) => {
  console.error('[NotesBazaar Server] Startup failure:', err);
  process.exit(1);
});
