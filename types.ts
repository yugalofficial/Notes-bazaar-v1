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

export interface Note {
  id: string;
  title: string;
  category: string;
  examType: ExamType;
  productType?: string;
  description: string;
  price: number;
  originalPrice?: number;
  currency?: string;
  previewImages: string[];
  fileUrl: string; // Empty publicly when backed by private Drive; downloads use authorized endpoint
  driveFileId?: string;
  fileName?: string;
  fileSizeLabel?: string;
  fileStatus?: 'ready' | 'file_pending';
  rating: number;
  reviewsCount: number;
  isBestseller: boolean;
  studentsBought?: string;
  pagesCount?: string;
  updatedLabel?: string;
  examSuitability?: string[];
  keyTopics?: string[];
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
  purchasedNotes: string[];
  membershipType: 'none' | 'basic' | 'pro' | 'elite';
  membershipExpiry?: number;
  referralCode?: string;
  phone?: string;
  status?: 'active' | 'suspended';
  emailVerified?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Order {
  id: string;
  uid?: string;
  user_email: string;
  amount: number;
  subtotal?: number;
  discount_amount?: number;
  coupon_code?: string;
  currency?: string;
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  delivery_status?: 'pending' | 'delivered' | 'awaiting_pdf' | 'revoked';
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
  usageLimit?: number;
  usedCount: number;
  expiresAt?: string;
  isActive: boolean;
  createdAt: string;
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

export interface SupportTicket {
  id: string;
  uid?: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  orderId?: string;
  category?: 'payment' | 'download' | 'account' | 'general';
  status: 'open' | 'in_progress' | 'resolved';
  adminReply?: string;
  created_at: string;
  updated_at?: string;
}

export interface SiteSettings {
  business_name?: string;
  brand_tagline?: string;
  website_url?: string;
  razorpay_key: string;
  razorpay_mode?: 'test' | 'demo' | 'live';
  razorpay_configured?: boolean;
  paypal_client_id?: string;
  enable_razorpay: boolean;
  enable_paypal?: boolean;
  appscript_api_url?: string;
  appscript_webhook_url?: string;
  download_limit_default?: number;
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
  action: string;
  details: string;
  createdAt: string;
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
  flagshipProductReady?: boolean;
  flagshipPdfAttached?: boolean;
  mailRemainingDailyQuota?: number;
  checkedAt?: string;
}

export interface AdminDashboardData {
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
    totalDownloads: number;
    openTickets: number;
  };
  dailySeries: Array<{ date: string; revenue: number }>;
  productRevenue: Record<string, number>;
  products: Note[];
  orders: Order[];
  payments: any[];
  customers: User[];
  coupons: any[];
  campaigns: any[];
  tickets: any[];
  auditLogs: ActivityLog[];
  setup: BackendSetupHealth;
}
