/**
 * NotesBazaar Centralized API Client (Zero-Firebase)
 *
 * Connects cleanly to:
 * 1. Deployed Google Apps Script Web App URL (configured via VITE_NOTESBAZAAR_API_URL or Admin Panel)
 *    using POST text/plain;charset=utf-8 to avoid browser CORS preflight issues.
 * 2. Built-in Express /api/gas backend when running locally or on Node/Vercel without a GAS URL configured.
 * 3. Graceful public-catalog fallback if hosted as a pure static build before a GAS URL is attached.
 */

import {
  AdminDashboardData,
  ApiResponse,
  BackendSetupHealth,
  DownloadRecord,
  ExamType,
  LibraryItem,
  Note,
  Order,
  Review,
  SiteSettings,
  SupportTicket,
  User,
} from '../types';
import { BUILTIN_CATALOG_NOTES, getBuiltinNoteById } from './appScriptService';
import {
  fetchProductByIdFirestore,
  fetchProductReviewsFirestore,
  fetchPublishedProductsFirestore,
  getFirebaseIdToken,
} from './firebaseStore';

const LEGACY_SESSION_TOKEN_KEY = 'nb_session_token_v2';
const SESSION_USER_KEY = 'notesbazaar_active_user';
const APPSCRIPT_URL_KEY = 'notesbazaar_appscript_url';

// Custom session tokens are kept strictly in JS memory; persistent sessions use the server's HttpOnly cookie.
let inMemorySessionToken = '';
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(LEGACY_SESSION_TOKEN_KEY);
  }
} catch {}

export const AUTH_CHANGE_EVENT = 'nb:auth-change';

export function emitAuthChange(user: User | null) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_CHANGE_EVENT, { detail: user }));
  }
}

export function getAuthToken(): string {
  return inMemorySessionToken;
}

export function setAuthToken(token: string | null) {
  inMemorySessionToken = token ? String(token) : '';
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LEGACY_SESSION_TOKEN_KEY);
    }
  } catch {}
}

export function getCachedUser(): User | null {
  try {
    const raw = localStorage.getItem(SESSION_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: User | null) {
  try {
    if (user) {
      localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {}
  emitAuthChange(user);
}

export function getConfiguredAppsScriptUrl(): string {
  try {
    const saved = localStorage.getItem(APPSCRIPT_URL_KEY);
    if (saved && saved.startsWith('http')) return saved.trim();
  } catch {}
  const envUrl =
    (import.meta as any).env?.VITE_NOTESBAZAAR_API_URL ||
    (import.meta as any).env?.VITE_APPSCRIPT_DELIVERY_WEBHOOK ||
    '';
  return typeof envUrl === 'string' && envUrl.startsWith('http') ? envUrl.trim() : '';
}

export function setConfiguredAppsScriptUrl(url: string) {
  try {
    const trimmed = (url || '').trim();
    if (trimmed) {
      localStorage.setItem(APPSCRIPT_URL_KEY, trimmed);
    } else {
      localStorage.removeItem(APPSCRIPT_URL_KEY);
    }
  } catch {}
}

export function isStaticOnlyHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname || '';
  return host.endsWith('.github.io');
}

function getApiEndpoint(): { url: string; isAppsScript: boolean } {
  const gasUrl = getConfiguredAppsScriptUrl();
  if (gasUrl) {
    return { url: gasUrl, isAppsScript: true };
  }
  return { url: '/api/gas', isAppsScript: false };
}

export function normalizeNote(raw: any): Note {
  const id = String(raw?.id || raw?.product_id || '');
  const builtin = getBuiltinNoteById(id);
  const price = Number(raw?.price ?? builtin?.price ?? 99);
  const originalPrice =
    raw?.originalPrice !== undefined
      ? Number(raw.originalPrice)
      : raw?.original_price !== undefined
        ? Number(raw.original_price)
        : builtin?.originalPrice;

  const previewImages = Array.isArray(raw?.previewImages)
    ? raw.previewImages
    : Array.isArray(raw?.preview_images)
      ? raw.preview_images
      : [];

  return {
    id,
    title: String(raw?.title || builtin?.title || 'NotesBazaar Digital Notes'),
    category: String(raw?.category || builtin?.category || 'General'),
    examType: (raw?.examType || raw?.exam_type || builtin?.examType || ExamType.SSC) as ExamType,
    productType: String(raw?.productType || raw?.product_type || 'Digital PDF'),
    description: String(raw?.description || builtin?.description || ''),
    price,
    originalPrice: originalPrice && originalPrice > price ? originalPrice : undefined,
    currency: String(raw?.currency || 'INR'),
    previewImages: previewImages.filter((u: any) => typeof u === 'string' && !u.includes('picsum.photos')),
    fileUrl: String(raw?.fileUrl || raw?.file_url || ''),
    driveFileId: raw?.driveFileId || raw?.drive_file_id || undefined,
    fileName: String(raw?.fileName || raw?.file_name || builtin?.fileName || ''),
    fileSizeLabel: String(raw?.fileSizeLabel || raw?.file_size_label || ''),
    fileStatus:
      raw?.fileStatus === 'ready' || raw?.file_status === 'ready' || Boolean(raw?.driveFileId || raw?.fileUrl)
        ? 'ready'
        : 'file_pending',
    rating: Number(raw?.rating || 0),
    reviewsCount: Number(raw?.reviewsCount ?? raw?.reviews_count ?? 0),
    isBestseller: Boolean(raw?.isBestseller ?? raw?.is_bestseller ?? builtin?.isBestseller),
    studentsBought: raw?.studentsBought || raw?.students_bought || undefined,
    pagesCount: String(raw?.pagesCount || raw?.pages_count || builtin?.pagesCount || ''),
    updatedLabel: String(raw?.updatedLabel || raw?.updated_label || builtin?.updatedLabel || ''),
    examSuitability: Array.isArray(raw?.examSuitability || raw?.exam_suitability)
      ? raw.examSuitability || raw.exam_suitability
      : builtin?.examSuitability || [],
    keyTopics: Array.isArray(raw?.keyTopics || raw?.key_topics)
      ? raw.keyTopics || raw.key_topics
      : builtin?.keyTopics || [],
    isEnabled: raw?.isEnabled !== false && raw?.is_enabled !== false,
    isArchived: Boolean(raw?.isArchived ?? raw?.is_archived),
    downloadLimit: Number(raw?.downloadLimit ?? raw?.download_limit ?? builtin?.downloadLimit ?? 5),
    createdAt: raw?.createdAt || raw?.created_at || builtin?.createdAt,
    updatedAt: raw?.updatedAt || raw?.updated_at,
  };
}

/**
 * Core transport method with automatic JSON parsing and timeout protection.
 */
export async function apiRequest<T = any>(
  action: string,
  payload: Record<string, any> = {},
  options?: { skipAuth?: boolean; timeoutMs?: number }
): Promise<ApiResponse<T>> {
  const { url, isAppsScript } = getApiEndpoint();
  const token = options?.skipAuth ? '' : getAuthToken();

  // On pure GitHub Pages without an Apps Script URL configured yet, avoid 404 POST errors to /api/gas
  if (!isAppsScript && isStaticOnlyHost()) {
    return {
      success: false,
      message: 'Backend API URL is not configured yet. Set VITE_NOTESBAZAAR_API_URL or connect your Google Apps Script URL in Admin Settings.',
      data: null,
      error: 'BACKEND_NOT_CONFIGURED',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs || 25000);

  try {
    const firebaseIdToken = options?.skipAuth || isAppsScript ? '' : await getFirebaseIdToken();
    const headers: Record<string, string> = {
      // text/plain prevents CORS preflight failure on Google Apps Script Web Apps
      'Content-Type': isAppsScript ? 'text/plain;charset=utf-8' : 'application/json',
    };
    if (!isAppsScript) {
      headers['X-Requested-With'] = 'XMLHttpRequest';
    }
    if (firebaseIdToken) {
      headers['Authorization'] = `Bearer ${firebaseIdToken}`;
    } else if (!isAppsScript && token) {
      headers['X-Session-Token'] = token;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      ...(isAppsScript ? {} : { credentials: 'include' as RequestCredentials }),
      body: JSON.stringify({
        action,
        token,
        payload,
      }),
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        success: false,
        message: 'Unexpected response from server. Verify your Google Apps Script deployment access is set to "Anyone".',
        data: null,
        error: 'INVALID_SERVER_RESPONSE',
      };
    }

    if (typeof parsed?.success === 'boolean') {
      return parsed as ApiResponse<T>;
    }
    return {
      success: response.ok,
      message: parsed?.message || (response.ok ? 'OK' : 'Request failed'),
      data: (parsed?.data ?? parsed) as T,
      error: response.ok ? null : parsed?.error || 'REQUEST_FAILED',
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      success: false,
      message: isAbort
        ? 'The server took too long to respond. Please retry.'
        : err?.message || 'Unable to reach NotesBazaar backend server.',
      data: null,
      error: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function authRestRequest<T = any>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET',
  body?: Record<string, any>,
  options?: { skipAuth?: boolean; timeoutMs?: number }
): Promise<ApiResponse<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs || 20000);
  try {
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (!options?.skipAuth) {
      const firebaseIdToken = await getFirebaseIdToken();
      const memToken = getAuthToken();
      if (firebaseIdToken) headers['Authorization'] = `Bearer ${firebaseIdToken}`;
      if (memToken) headers['X-Session-Token'] = memToken;
    }
    const resp = await fetch(path, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const parsed = await resp.json().catch(() => null);
    if (!parsed) {
      return {
        success: false,
        message: `Unexpected auth server response (HTTP ${resp.status}).`,
        data: null,
        error: 'INVALID_SERVER_RESPONSE',
      };
    }
    return {
      success: Boolean(parsed.success && resp.ok),
      message: parsed.message || (resp.ok ? 'OK' : 'Authentication request failed.'),
      data: (parsed.data ?? null) as T,
      error: parsed.success && resp.ok ? null : parsed.error || parsed.message || 'AUTH_ERROR',
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      success: false,
      message: isAbort ? 'Authentication request timed out. Please retry.' : err?.message || 'Unable to reach auth server.',
      data: null,
      error: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Triggers a browser download cleanly using an anchor element (zero window.open).
 */
export function triggerBrowserPdfDownload(result: {
  deliveryMethod?: string;
  base64Data?: string;
  mimeType?: string;
  fileName?: string;
  downloadUrl?: string;
}) {
  const safeFileName = result.fileName || 'NotesBazaar_Study_Material.pdf';

  if (result.base64Data) {
    const cleanBase64 = result.base64Data.includes(',')
      ? result.base64Data.split(',')[1]
      : result.base64Data;
    const binary = atob(cleanBase64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: result.mimeType || 'application/pdf' });
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = safeFileName;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
    return;
  }

  if (result.downloadUrl) {
    const a = document.createElement('a');
    a.href = result.downloadUrl;
    a.download = safeFileName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}

// ============================================================================
// High-Level Typed API Methods
// ============================================================================

export const apiClient = {
  getBackendMode(): { mode: 'apps_script' | 'local_express' | 'static_unconfigured'; url: string } {
    const gas = getConfiguredAppsScriptUrl();
    if (gas) return { mode: 'apps_script', url: gas };
    if (isStaticOnlyHost()) return { mode: 'static_unconfigured', url: '' };
    return { mode: 'local_express', url: '/api/gas' };
  },

  async health(): Promise<ApiResponse<BackendSetupHealth>> {
    return apiRequest<BackendSetupHealth>('health', {}, { skipAuth: true });
  },

  async initializeBackend(): Promise<ApiResponse<any>> {
    return apiRequest('initialize', {});
  },

  async getProducts(includeDisabled = false): Promise<Note[]> {
    // 1. Live Cloud Firestore catalog first (when seeded by Admin)
    if (!includeDisabled) {
      const firestoreProducts = await fetchPublishedProductsFirestore();
      if (firestoreProducts.length > 0) {
        return firestoreProducts;
      }
    }
    // 2. Express / Apps Script backend catalog
    const res = await apiRequest<{ products: any[] }>('getProducts', { includeDisabled }, { skipAuth: true });
    if (res.success && Array.isArray(res.data?.products) && res.data.products.length > 0) {
      return res.data.products.map(normalizeNote);
    }
    // 3. Built-in 10-product launch catalog fallback
    return BUILTIN_CATALOG_NOTES;
  },

  async getProduct(productId: string): Promise<{ product: Note | null; reviews: Review[] }> {
    const [fsProduct, fsReviews] = await Promise.all([
      fetchProductByIdFirestore(productId).catch(() => null),
      fetchProductReviewsFirestore(productId).catch(() => []),
    ]);
    const res = await apiRequest<{ product: any; reviews: Review[] }>(
      'getProduct',
      { productId },
      { skipAuth: true }
    );
    const serverProduct = res.success && res.data?.product ? normalizeNote(res.data.product) : null;
    const serverReviews = res.success && Array.isArray(res.data?.reviews) ? res.data.reviews : [];

    const mergedProduct = fsProduct
      ? {
          ...fsProduct,
          fileStatus: fsProduct.fileStatus === 'ready' || serverProduct?.fileStatus === 'ready' ? ('ready' as const) : ('file_pending' as const),
          fileSizeLabel:
            fsProduct.fileSizeLabel && fsProduct.fileSizeLabel !== 'Ready · PDF'
              ? fsProduct.fileSizeLabel
              : serverProduct?.fileSizeLabel || fsProduct.fileSizeLabel,
        }
      : serverProduct || getBuiltinNoteById(productId) || null;

    const mergedReviews = fsReviews.length > 0 ? fsReviews : serverReviews;
    return { product: mergedProduct, reviews: mergedReviews };
  },

  async downloadFreeSample(productId: string, suggestedFileName?: string): Promise<{ success: boolean; message: string }> {
    try {
      const resp = await fetch(`/api/samples/${encodeURIComponent(productId)}`, {
        credentials: 'include',
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        return { success: false, message: err?.message || 'Sample preview PDF is not available yet.' };
      }
      const blob = await resp.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = suggestedFileName || `${productId}_Free_Sample.pdf`;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
      return { success: true, message: '2-page free sample PDF downloaded.' };
    } catch {
      return { success: false, message: 'Unable to download sample PDF right now.' };
    }
  },

  async downloadAuthorizedFile(
    productId: string,
    downloadToken?: string,
    suggestedFileName?: string
  ): Promise<{ success: boolean; message: string }> {
    try {
      const fbToken = await getFirebaseIdToken();
      const sessionToken = getAuthToken();
      const qs = new URLSearchParams();
      if (downloadToken) qs.set('dlToken', downloadToken);
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (fbToken) headers['Authorization'] = `Bearer ${fbToken}`;
      else if (sessionToken) headers['X-Session-Token'] = sessionToken;

      const resp = await fetch(`/api/downloads/${encodeURIComponent(productId)}${qs.toString() ? `?${qs.toString()}` : ''}`, {
        headers,
        credentials: 'include',
      });
      if (resp.ok) {
        const blob = await resp.blob();
        const cd = resp.headers.get('content-disposition') || '';
        const match = cd.match(/filename="?([^"]+)"?/i);
        const fileName = match?.[1] || suggestedFileName || `${productId}.pdf`;
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = fileName;
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
        return { success: true, message: 'Study pack downloaded securely.' };
      }
      // Fallback to unified /api/gas downloadProduct endpoint
      const legacy = await this.downloadProduct(productId, downloadToken);
      if (legacy.success && legacy.data) {
        triggerBrowserPdfDownload(legacy.data);
        return { success: true, message: 'Study pack downloaded securely.' };
      }
      const errJson = await resp.json().catch(() => ({}));
      return { success: false, message: errJson?.message || legacy.message || 'Download authorization failed.' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Unable to download file right now.' };
    }
  },

  async syncProductToServer(product: Partial<Note> & { id: string; title: string }): Promise<boolean> {
    try {
      const fbToken = await getFirebaseIdToken();
      const sessionToken = getAuthToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (fbToken) headers['Authorization'] = `Bearer ${fbToken}`;
      if (sessionToken) headers['X-Session-Token'] = sessionToken;
      const resp = await fetch('/api/admin/sync-product', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify(product),
      });
      return resp.ok;
    } catch {
      return false;
    }
  },

  async deleteProductOnServer(productId: string): Promise<boolean> {
    try {
      const fbToken = await getFirebaseIdToken();
      const sessionToken = getAuthToken();
      const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
      if (fbToken) headers['Authorization'] = `Bearer ${fbToken}`;
      if (sessionToken) headers['X-Session-Token'] = sessionToken;
      const resp = await fetch(`/api/admin/product/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      return resp.ok;
    } catch {
      return false;
    }
  },

  async getPublicSettings(): Promise<SiteSettings> {
    const defaults: SiteSettings = {
      business_name: 'NotesBazaar',
      brand_tagline: 'Your Success Partner',
      razorpay_key: '',
      razorpay_mode: 'test',
      enable_razorpay: true,
      enable_paypal: false,
      appscript_api_url: getConfiguredAppsScriptUrl(),
      download_limit_default: 5,
      contact_email: 'support@notesbazaar.co',
    };
    const res = await apiRequest<{ settings: any }>('getPublicSettings', {}, { skipAuth: true });
    if (res.success && res.data?.settings) {
      const s = res.data.settings;
      return {
        ...defaults,
        ...s,
        enable_razorpay: s.enable_razorpay !== 'false' && s.enable_razorpay !== false,
        announcement_enabled: s.announcement_enabled === true || s.announcement_enabled === 'true',
        download_limit_default: Number(s.download_limit_default || 5),
        promo_discount_percent: Number(s.promo_discount_percent || 0),
      };
    }
    return defaults;
  },

  async getCurrentSession(): Promise<User | null> {
    const { isAppsScript } = getApiEndpoint();
    if (!isAppsScript && !isStaticOnlyHost()) {
      const res = await authRestRequest<{ authenticated: boolean; user: User | null }>('/api/auth/session', 'GET');
      if (res.success && res.data?.authenticated && res.data?.user) {
        setCachedUser(res.data.user);
        return res.data.user;
      }
      if (res.error === 'NETWORK_ERROR' || res.error === 'TIMEOUT') {
        return getCachedUser();
      }
      setAuthToken(null);
      setCachedUser(null);
      return null;
    }
    const token = getAuthToken();
    if (!token) return null;
    const res = await apiRequest<{ user: User }>('getMe', {});
    if (res.success && res.data?.user) {
      setCachedUser(res.data.user);
      return res.data.user;
    }
    if (res.error === 'NETWORK_ERROR' || res.error === 'TIMEOUT') {
      return getCachedUser();
    }
    setAuthToken(null);
    setCachedUser(null);
    return null;
  },

  async register(params: { email: string; password: string; displayName: string; phone?: string }) {
    const { isAppsScript } = getApiEndpoint();
    const res = !isAppsScript && !isStaticOnlyHost()
      ? await authRestRequest<{
          token: string;
          user: User;
          verificationRequired?: boolean;
          verificationToken?: string;
          verificationCode?: string;
          verificationUrl?: string;
        }>('/api/auth/register', 'POST', params, { skipAuth: true })
      : await apiRequest<{
          token: string;
          user: User;
          verificationRequired?: boolean;
          verificationToken?: string;
          verificationCode?: string;
          verificationUrl?: string;
        }>('register', params, { skipAuth: true });
    if (res.success && res.data?.token && res.data?.user) {
      setAuthToken(res.data.token);
      setCachedUser(res.data.user);
    }
    return res;
  },

  async login(params: { email: string; password: string; requireAdmin?: boolean }) {
    const { isAppsScript } = getApiEndpoint();
    const res = !isAppsScript && !isStaticOnlyHost()
      ? await authRestRequest<{ token: string; user: User; verificationRequired?: boolean }>(
          '/api/auth/login',
          'POST',
          params,
          { skipAuth: true }
        )
      : await apiRequest<{ token: string; user: User; verificationRequired?: boolean }>('login', params, { skipAuth: true });
    if (res.success && res.data?.token && res.data?.user) {
      setAuthToken(res.data.token);
      setCachedUser(res.data.user);
    }
    return res;
  },

  async logout() {
    const { isAppsScript } = getApiEndpoint();
    if (!isAppsScript && !isStaticOnlyHost()) {
      await authRestRequest('/api/auth/logout', 'POST', {}).catch(() => {});
    } else if (getAuthToken()) {
      await apiRequest('logout', {}).catch(() => {});
    }
    setAuthToken(null);
    setCachedUser(null);
  },

  async verifyEmail(params: string | { verificationToken?: string; email?: string; code?: string }) {
    const body = typeof params === 'string' ? { verificationToken: params } : params;
    const { isAppsScript } = getApiEndpoint();
    const res = !isAppsScript && !isStaticOnlyHost()
      ? await authRestRequest<{ verified: boolean; user?: User }>('/api/auth/verify-email', 'POST', body)
      : await apiRequest<{ verified: boolean; user?: User }>('verifyEmail', body);
    if (res.success && res.data?.user) {
      setCachedUser(res.data.user);
    }
    return res;
  },

  async resendVerification(email?: string) {
    const { isAppsScript } = getApiEndpoint();
    const body = email ? { email } : {};
    return !isAppsScript && !isStaticOnlyHost()
      ? authRestRequest<{
          sent: boolean;
          alreadyVerified?: boolean;
          verificationToken?: string;
          verificationCode?: string;
          verificationUrl?: string;
          user?: User;
        }>('/api/auth/resend-verification', 'POST', body)
      : apiRequest<{
          sent: boolean;
          alreadyVerified?: boolean;
          verificationToken?: string;
          verificationCode?: string;
          verificationUrl?: string;
          user?: User;
        }>('resendVerification', body);
  },

  async requestPasswordReset(email: string) {
    const { isAppsScript } = getApiEndpoint();
    return !isAppsScript && !isStaticOnlyHost()
      ? authRestRequest<{ requested: boolean; message: string; devResetToken?: string }>(
          '/api/auth/forgot-password',
          'POST',
          { email },
          { skipAuth: true }
        )
      : apiRequest<{ requested: boolean; message: string; devResetToken?: string }>(
          'requestPasswordReset',
          { email },
          { skipAuth: true }
        );
  },

  async resetPassword(params: { email: string; resetToken: string; newPassword: string }) {
    const { isAppsScript } = getApiEndpoint();
    return !isAppsScript && !isStaticOnlyHost()
      ? authRestRequest<{ reset: boolean }>('/api/auth/reset-password', 'POST', params, { skipAuth: true })
      : apiRequest<{ reset: boolean }>('resetPassword', params, { skipAuth: true });
  },

  async updateProfile(params: {
    displayName?: string;
    phone?: string;
    currentPassword?: string;
    newPassword?: string;
  }) {
    const { isAppsScript } = getApiEndpoint();
    const res = !isAppsScript && !isStaticOnlyHost()
      ? await authRestRequest<{ user: User }>('/api/auth/account', 'PATCH', params)
      : await apiRequest<{ user: User }>('updateProfile', params);
    if (res.success && res.data?.user) {
      setCachedUser(res.data.user);
    }
    return res;
  },

  async deleteAccount(currentPassword?: string) {
    const { isAppsScript } = getApiEndpoint();
    const res = !isAppsScript && !isStaticOnlyHost()
      ? await authRestRequest<{ deleted: boolean }>('/api/auth/account', 'DELETE', { currentPassword })
      : await apiRequest<{ deleted: boolean }>('deleteAccount', { currentPassword });
    if (res.success) {
      setAuthToken(null);
      setCachedUser(null);
    }
    return res;
  },

  async validateCoupon(productId: string, couponCode: string, planId?: 'standard' | 'pro_bundle') {
    return apiRequest<{
      valid: boolean;
      code: string;
      basePrice: number;
      discountAmount: number;
      finalAmount: number;
    }>('validateCoupon', { productId, couponCode, planId }, { skipAuth: true });
  },

  async createOrder(params: {
    productId: string;
    couponCode?: string;
    planId?: 'standard' | 'pro_bundle';
    tipAmount?: number;
    customerName?: string;
    customerEmail?: string;
  }) {
    return apiRequest<{
      orderId: string;
      razorpayOrderId: string;
      keyId?: string;
      mode: 'live' | 'test' | 'demo' | 'free_coupon';
      isFreeWithCoupon?: boolean;
      amountInr: number;
      amountPaise: number;
      subtotalInr: number;
      discountInr: number;
      tipInr?: number;
      planId?: 'standard' | 'pro_bundle';
      couponCode: string | null;
      currency: string;
      productId: string;
      productTitle: string;
      customerEmail?: string;
      customerName?: string;
    }>('createOrder', params);
  },

  async verifyPayment(params: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature?: string;
    customerEmail?: string;
  }) {
    const res = await apiRequest<{
      verified: boolean;
      idempotent?: boolean;
      orderId: string;
      paymentId: string;
      productId: string;
      productTitle: string;
      amountInr: number;
      paymentMethod?: string;
      fileStatus?: 'ready' | 'file_pending';
      customerEmail?: string;
      emailDispatched?: boolean;
      emailDeliveryMode?: string;
      guestDownloadToken?: string;
    }>('verifyPayment', params);
    if (res.success) {
      // Refresh user session so purchasedNotes immediately updates for signed-in buyers (cookie or memory token)
      await this.getCurrentSession();
    }
    return res;
  },

  async reconcilePayment(params: { orderId?: string; razorpayOrderId?: string }) {
    const res = await apiRequest('reconcilePayment', params);
    if (res.success) {
      await this.getCurrentSession();
    }
    return res;
  },

  async getMyLibrary(): Promise<ApiResponse<{ library: LibraryItem[] }>> {
    const res = await apiRequest<{ library: any[] }>('getMyLibrary', {});
    if (res.success && Array.isArray(res.data?.library)) {
      return {
        ...res,
        data: {
          library: res.data.library.map((item) => ({
            ...item,
            product: normalizeNote(item.product),
          })),
        },
      };
    }
    return res as ApiResponse<{ library: LibraryItem[] }>;
  },

  async getMyOrders(): Promise<ApiResponse<{ orders: Order[] }>> {
    return apiRequest<{ orders: Order[] }>('getMyOrders', {});
  },

  async getMyDownloads(): Promise<ApiResponse<{ downloads: DownloadRecord[] }>> {
    return apiRequest<{ downloads: DownloadRecord[] }>('getMyDownloads', {});
  },

  async getMyTickets(): Promise<ApiResponse<{ tickets: SupportTicket[] }>> {
    return apiRequest<{ tickets: SupportTicket[] }>('getMyTickets', {});
  },

  async downloadProduct(productId: string, downloadToken?: string) {
    return apiRequest<{
      authorized: boolean;
      deliveryMethod: 'base64' | 'drive_authorized_link' | 'direct_url';
      fileName: string;
      mimeType?: string;
      sizeBytes?: number;
      base64Data?: string;
      downloadUrl?: string;
      remainingDownloads: number;
      downloadedAt: string;
    }>('downloadProduct', { productId, downloadToken }, { timeoutMs: 45000 });
  },

  async createSupportTicket(params: {
    name: string;
    email: string;
    subject: string;
    message: string;
    orderId?: string;
    category?: 'payment' | 'download' | 'account' | 'general';
  }) {
    return apiRequest<{ ticket: SupportTicket }>('createSupportTicket', params);
  },

  async getReviews(productId: string): Promise<Review[]> {
    const res = await apiRequest<{ reviews: Review[] }>('getReviews', { productId }, { skipAuth: true });
    return res.success && Array.isArray(res.data?.reviews) ? res.data.reviews : [];
  },

  async saveReview(params: { productId: string; rating: number; comment: string }) {
    return apiRequest<{ reviewId: string; stats: { rating: number; reviewsCount: number }; reviews: Review[] }>(
      'saveReview',
      params
    );
  },

  async deleteReview(reviewId: string) {
    return apiRequest('deleteReview', { reviewId });
  },

  // Admin Methods
  async getAdminDashboard(): Promise<ApiResponse<AdminDashboardData>> {
    const res = await apiRequest<AdminDashboardData>('getAdminDashboard', {});
    if (res.success && res.data && Array.isArray(res.data.products)) {
      res.data.products = res.data.products.map(normalizeNote);
    }
    return res;
  },

  async adminSaveProduct(product: Partial<Note> & { title: string }) {
    return apiRequest<{ product: Note }>('adminSaveProduct', product as Record<string, any>);
  },

  async adminUpsertProduct(product: Record<string, any>) {
    return apiRequest<{ product: Note }>('adminSaveProduct', product);
  },

  async adminDeleteProduct(productId: string, hardDelete = false) {
    return apiRequest('adminDeleteProduct', { productId, hardDelete });
  },

  async adminUploadProduct(params: {
    productId: string;
    fileName?: string;
    mimeType?: string;
    base64Data?: string;
    driveFileId?: string;
  }) {
    return apiRequest<{
      productId: string;
      driveFileId: string;
      fileName: string;
      fileSizeLabel: string;
      fileStatus: 'ready';
    }>('adminUploadProduct', params, { timeoutMs: 60000 });
  },

  async adminUpdateOrder(params: {
    orderId: string;
    operation?: 'refund' | 'reset_downloads' | 'update';
    status?: string;
    deliveryStatus?: string;
    reason?: string;
  }) {
    return apiRequest('adminUpdateOrder', params);
  },

  async adminResetDownloads(orderIdOrEmail: string, _productId?: string) {
    return apiRequest('adminUpdateOrder', {
      orderId: orderIdOrEmail,
      operation: 'reset_downloads',
      reason: 'Admin reset download counter',
    });
  },

  async adminUpdateCustomer(params: {
    userId: string;
    status?: 'active' | 'suspended';
    role?: 'user' | 'admin';
    internalNotes?: string;
    grantProductId?: string;
  }) {
    return apiRequest('adminUpdateCustomer', params);
  },

  async adminManageUser(
    emailOrUid: string,
    action: 'suspend' | 'activate' | 'update_notes',
    extra?: { internalNotes?: string }
  ) {
    return apiRequest('adminUpdateCustomer', {
      userId: emailOrUid,
      ...(action === 'suspend' ? { status: 'suspended' } : {}),
      ...(action === 'activate' ? { status: 'active' } : {}),
      ...(extra?.internalNotes !== undefined ? { internalNotes: extra.internalNotes } : {}),
    });
  },

  async adminManageCoupon(opOrParams: string | Record<string, any>, payload?: Record<string, any>) {
    const body = typeof opOrParams === 'string' ? { ...(payload || {}), operation: opOrParams } : opOrParams;
    return apiRequest('adminManageCoupon', body);
  },

  async adminManageCampaign(opOrParams: string | Record<string, any>, payload?: Record<string, any>) {
    const body = typeof opOrParams === 'string' ? { ...(payload || {}), operation: opOrParams } : opOrParams;
    return apiRequest('adminManageCampaign', body);
  },

  async adminReplyTicket(params: {
    ticketId: string;
    adminReply: string;
    status: 'open' | 'in_progress' | 'resolved';
    priority?: string;
    assignedAdmin?: string;
    internalNotes?: string;
  }) {
    return apiRequest('adminReplyTicket', params);
  },

  async adminUpdateTicket(
    ticketId: string,
    status: 'open' | 'in_progress' | 'resolved',
    adminReply: string,
    extra?: { priority?: string; assignedAdmin?: string; internalNotes?: string }
  ) {
    return apiRequest('adminReplyTicket', { ticketId, status, adminReply, ...(extra || {}) });
  },

  async adminSaveSettings(settings: Partial<SiteSettings>) {
    return apiRequest('adminSaveSettings', { settings });
  },

  async adminUpdateSettings(settings: Partial<SiteSettings>) {
    return apiRequest('adminSaveSettings', { settings });
  },
};
