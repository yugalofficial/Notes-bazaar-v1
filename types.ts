export enum ExamType {
  SSC = 'SSC',
  BANKING = 'Banking',
  UPSC = 'UPSC',
  RAILWAYS = 'Railways',
  STATE_PSC = 'State PSC',
  ALL = 'General'
}

export enum PaymentMode {
  RAZORPAY = 'razorpay',
  PAYPAL = 'paypal',
  WHATSAPP = 'whatsapp'
}

export type AdminRole =
  | 'owner'
  | 'product_manager'
  | 'order_manager'
  | 'customer_support'
  | 'content_manager';

export type ProductStatus = 'published' | 'draft' | 'scheduled' | 'archived';

export interface ProductFileVersion {
  version: number;
  storedName: string;
  fileName: string;
  fileType: string;
  sizeBytes: number;
  sizeLabel: string;
  uploadedBy: string;
  uploadedAt: string;
  notes?: string;
}

export interface ProductVariantPlan {
  id: 'standard' | 'pro_bundle';
  name: string;
  price: number;
  description?: string;
  isActive: boolean;
}

export interface ProductAttachment {
  id: string;
  name: string;
  fileType: string;
  sizeLabel: string;
  isFreeSample?: boolean;
  storedName?: string;
}

export interface Note {
  id: string;
  title: string;
  slug?: string;
  category: string;
  examType: ExamType;
  productType?: string;
  description: string;
  richDescription?: string;
  price: number;
  originalPrice?: number;
  currency?: string;
  previewImages: string[];
  fileUrl: string; // Empty publicly when backed by private vault; downloads use authorized endpoint
  driveFileId?: string;
  localPdfFile?: string;
  fileName?: string;
  fileType?: string;
  fileSizeLabel?: string;
  fileStatus?: 'ready' | 'file_pending';
  hasFreeSample?: boolean;
  fileVersions?: ProductFileVersion[];
  attachments?: ProductAttachment[];
  variantPlans?: ProductVariantPlan[];
  rating: number;
  reviewsCount: number;
  isBestseller: boolean;
  isFeatured?: boolean;
  studentsBought?: string;
  pagesCount?: string;
  updatedLabel?: string;
  examSuitability?: string[];
  keyTopics?: string[];
  tags?: string[];
  collections?: string[];
  status?: ProductStatus;
  publishAt?: string;
  seoTitle?: string;
  metaDescription?: string;
  isEnabled?: boolean;
  isArchived?: boolean;
  downloadLimit?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface User {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  adminRole?: AdminRole;
  purchasedNotes: string[];
  membershipType: 'none' | 'basic' | 'pro' | 'elite';
  membershipExpiry?: number;
  referralCode?: string;
  phone?: string;
  status?: 'active' | 'suspended';
  emailVerified?: boolean;
  internalNotes?: string;
  verifiedOrderCount?: number;
  totalSpentInr?: number;
  lastOrderAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderAuditEntry {
  timestamp: string;
  actor: string;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  reason: string;
}

export interface Order {
  id: string;
  uid?: string;
  user_email: string;
  customer_name?: string;
  amount: number;
  subtotal?: number;
  discount_amount?: number;
  tip_amount?: number;
  coupon_code?: string;
  plan_id?: string;
  currency?: string;
  status: 'paid' | 'pending' | 'failed' | 'cancelled' | 'refunded';
  delivery_status?: 'pending' | 'delivered' | 'awaiting_pdf' | 'revoked';
  refund_status?: 'none' | 'requested' | 'processed' | 'failed';
  product_id: string;
  product_title?: string;
  payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
  provider?: string;
  payment_method?: string;
  verified_by_server?: boolean;
  download_count?: number;
  refund_id?: string;
  refund_reason?: string;
  refund_amount?: number;
  refunded_at?: string;
  internal_notes?: string;
  audit_history?: OrderAuditEntry[];
  created_at: string;
  updated_at?: string;
}

export interface LibraryItem {
  entitlementId: string;
  orderId: string;
  grantedAt: string;
  downloadCount: number;
  downloadLimit: number;
  lastDownloadedAt?: string;
  product: Note;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount?: number;
  maxDiscount?: number;
  applicableProductId?: string; // empty or 'ALL' applies store-wide
  applicableCategory?: string; // empty or 'ALL' applies to all categories
  usageLimit?: number;
  perCustomerLimit?: number;
  firstOrderOnly?: boolean;
  usedCount: number;
  startsAt?: string;
  expiresAt?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Campaign {
  id: string;
  title: string;
  subtitle?: string;
  productId?: string;
  offerPrice?: number;
  couponCode?: string;
  startsAt?: string;
  expiresAt: string;
  isActive: boolean;
  createdAt: string;
}

export interface DownloadRecord {
  id: string;
  uid: string;
  userEmail: string;
  productId: string;
  productTitle: string;
  orderId?: string;
  downloadedAt: string;
}

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface SupportTicket {
  id: string;
  uid?: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  orderId?: string;
  category?: 'payment' | 'download' | 'account' | 'general';
  priority?: TicketPriority;
  assignedAdmin?: string;
  internalNotes?: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  repliedAt?: string;
  repliedBy?: string;
  created_at: string;
  updated_at?: string;
}

export interface SiteSettings {
  business_name?: string;
  brand_tagline?: string;
  website_url?: string;
  currency?: string;
  tax_gst_number?: string;
  tax_rate_percent?: number;
  invoice_prefix?: string;
  razorpay_key: string;
  razorpay_mode?: 'test' | 'demo' | 'live';
  razorpay_configured?: boolean;
  razorpay_webhook_configured?: boolean;
  paypal_client_id?: string;
  enable_razorpay: boolean;
  enable_paypal?: boolean;
  appscript_api_url?: string;
  appscript_webhook_url?: string;
  download_limit_default?: number;
  download_link_expiry_hours?: number;
  max_upload_size_mb?: number;
  default_product_status?: 'published' | 'draft';
  maintenance_mode?: boolean;
  maintenance_message?: string;
  allow_guest_checkout?: boolean;
  notify_on_new_order?: boolean;
  notify_on_payment_fail?: boolean;
  notify_on_new_ticket?: boolean;
  seo_default_title?: string;
  seo_default_description?: string;
  seo_og_image?: string;
  hero_title?: string;
  hero_subtitle?: string;
  announcement_enabled?: boolean;
  announcement_text?: string;
  campaign_title?: string;
  campaign_expires_at?: string;
  campaign_product_id?: string;
  promo_code?: string;
  promo_discount_percent?: number;
  contact_email?: string;
  support_email?: string;
  contact_phone?: string;
  whatsapp_number?: string;
  office_address?: string;
}

export interface Review {
  id: string;
  uid: string;
  userName: string;
  userEmail: string;
  productId: string;
  rating: number;
  comment: string;
  verifiedPurchase?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ActivityLog {
  id: string;
  uid?: string;
  userEmail?: string;
  actorRole?: AdminRole | 'system' | 'customer';
  action: string;
  targetType?: string;
  targetId?: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
  details: string;
  createdAt: string;
}

export interface AdminNotification {
  id: string;
  type: 'order_paid' | 'payment_failed' | 'refund' | 'new_customer' | 'upload_error' | 'webhook_error' | 'support_ticket' | 'system';
  severity: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  relatedId?: string;
  module?: string;
  read: boolean;
  createdAt: string;
}

export interface DigitalFileAsset {
  id: string;
  storedName: string;
  fileName: string;
  folder: 'private_vault' | 'public_samples' | 'public_covers' | 'library';
  category: string;
  fileType: string;
  sizeBytes: number;
  sizeLabel: string;
  isPrivate: boolean;
  linkedProductIds: string[];
  linkedProductTitles: string[];
  isUnused: boolean;
  previewUrl?: string;
  uploadedBy?: string;
  updatedAt: string;
}

export interface PaymentRecord {
  payment_record_id: string;
  order_id: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  user_email: string;
  amount_inr: number;
  currency: string;
  method: string;
  status: string;
  created_at: string;
}

export interface WebhookEventRecord {
  id: string;
  eventType: string;
  eventId: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: 'processed' | 'duplicate' | 'invalid_signature' | 'error';
  message: string;
  receivedAt: string;
}

export interface AdminAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  status: 'active' | 'disabled';
  isFounder?: boolean;
  invitedBy?: string;
  lastActiveAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CmsFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface CmsLinkItem {
  label: string;
  url: string;
}

export interface CmsContentData {
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  featuredSectionTitle: string;
  featuredSectionSubtitle: string;
  bestsellerSectionTitle: string;
  latestSectionTitle: string;
  collectionsHeading: string;
  aboutHeading: string;
  aboutBody: string;
  termsContent: string;
  privacyContent: string;
  refundPolicyContent: string;
  supportEmail: string;
  supportPhone: string;
  whatsappUrl: string;
  officeAddress: string;
  socialLinks: {
    youtube: string;
    telegram: string;
    instagram: string;
    twitter: string;
  };
  footerLinks: CmsLinkItem[];
  faqs: CmsFaqItem[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface CmsState {
  draft: CmsContentData;
  published: CmsContentData;
  hasUnpublishedChanges: boolean;
  publishedAt?: string;
  publishedBy?: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  name?: string;
  source: string;
  status: 'subscribed' | 'unsubscribed';
  consentGiven: boolean;
  consentAt: string;
  unsubscribedAt?: string;
}

export interface SystemHealthReport {
  checkedAt: string;
  apiStatus: 'online' | 'degraded';
  nodeVersion?: string;
  uptimeSec?: number;
  databaseFileReady: boolean;
  databaseSizeBytes: number;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  storageStats: {
    privateVaultFiles: number;
    privateVaultBytes: number;
    sampleFiles: number;
    sampleBytes: number;
    coverFiles: number;
    coverBytes: number;
    totalBytes: number;
  };
  razorpay: {
    configured: boolean;
    mode: 'live' | 'test' | 'demo' | 'unconfigured';
    webhookSecretConfigured: boolean;
    lastVerifiedPaymentAt: string | null;
    webhookErrorsCount: number;
  };
  emailService: {
    configured: boolean;
    provider: string;
    note: string;
  };
  counts: {
    products: number;
    missingFileProducts?: number;
    orders: number;
    customers: number;
    entitlements: number;
    openTickets: number;
    unreadNotifications: number;
    recentErrors: number;
  };
  recentErrors?: Array<{ id: string; source: string; message: string; createdAt: string }>;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T | null;
  error: string | null;
}

export interface BackendSetupHealth {
  healthy: boolean;
  backendType?: 'apps_script' | 'local_express';
  spreadsheetUrl?: string;
  privateDriveFolderUrl?: string;
  missingTabs?: string[];
  totalTabs?: number;
  razorpayConfigured?: boolean;
  razorpayMode?: string;
  razorpayWebhookConfigured?: boolean;
  flagshipProductReady?: boolean;
  flagshipPdfAttached?: boolean;
  mailRemainingDailyQuota?: number;
  checkedAt?: string;
}

export interface AdminDashboardData {
  adminRole?: AdminRole;
  metrics: {
    grossSales: number;
    netSales: number;
    refundedAmount: number;
    totalOrders: number;
    paidOrders: number;
    pendingOrders: number;
    failedOrders: number;
    refundedOrders: number;
    totalCustomers: number;
    totalProducts: number;
    publishedProducts?: number;
    draftProducts?: number;
    freeDownloads?: number;
    totalDownloads: number;
    activeEntitlements?: number;
    openTickets: number;
    averageOrderValue?: number;
    checkoutConversionRate?: number | null;
  };
  dailySeries: Array<{ date: string; revenue: number; orders?: number }>;
  productRevenue: Record<string, number>;
  products: Note[];
  orders: Order[];
  payments: PaymentRecord[];
  webhookEvents?: WebhookEventRecord[];
  customers: User[];
  coupons: Coupon[];
  campaigns: Campaign[];
  tickets: SupportTicket[];
  auditLogs: ActivityLog[];
  notifications?: AdminNotification[];
  adminUsers?: AdminAccountRecord[];
  newsletterSubscribers?: NewsletterSubscriber[];
  cms?: CmsState;
  settings?: SiteSettings;
  setup: BackendSetupHealth;
}
