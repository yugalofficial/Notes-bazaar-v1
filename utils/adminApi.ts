/**
 * NotesBazaar Enterprise Admin REST Client
 *
 * Calls authenticated /api/admin/* endpoints using Firebase Bearer ID tokens
 * with session-token fallback. Zero secret credentials are ever stored in the browser.
 */

import { getAuthToken } from './apiClient';
import { getFirebaseIdToken } from './firebaseStore';
import type {
  AdminAccountRecord,
  AdminRole,
  CmsContentData,
  CmsState,
  DigitalFileAsset,
  SystemHealthReport,
} from '../types';

export interface RazorpayGatewayConfigStatus {
  liveReady: boolean;
  isPlaceholder: boolean;
  mode: 'live' | 'test' | 'unconfigured';
  source: 'admin_vault' | 'env' | 'placeholder';
  keyId: string;
  hasKeySecret: boolean;
  hasWebhookSecret: boolean;
  updatedAt?: string;
  updatedBy?: string;
  webhookEndpointUrl: string;
  placeholderKeyId: string;
}

async function buildAdminHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest', ...extra };
  const firebaseToken = await getFirebaseIdToken();
  if (firebaseToken) {
    headers['Authorization'] = `Bearer ${firebaseToken}`;
  }
  const sessionToken = getAuthToken();
  if (sessionToken) {
    headers['X-Session-Token'] = sessionToken;
  }
  return headers;
}

async function adminFetch<T = any>(
  url: string,
  options: { method?: string; body?: any } = {}
): Promise<{ success: boolean; message: string; data?: T }> {
  const headers = await buildAdminHeaders(options.body !== undefined ? { 'Content-Type': 'application/json' } : {});
  const resp = await fetch(url, {
    method: options.method || 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const parsed = await resp.json().catch(() => ({ success: false, message: `Server returned HTTP ${resp.status}` }));
  return {
    success: Boolean(parsed?.success && resp.ok),
    message: parsed?.message || (resp.ok ? 'OK' : `Request failed (${resp.status})`),
    data: parsed?.data,
  };
}

export const adminApi = {
  // Products advanced ops
  duplicateProduct: (productId: string) =>
    adminFetch('/api/admin/products/duplicate', { method: 'POST', body: { productId } }),

  bulkUpdateProducts: (
    productIds: string[],
    operation: 'publish' | 'unpublish' | 'archive' | 'feature' | 'unfeature' | 'delete'
  ) => adminFetch('/api/admin/products/bulk', { method: 'POST', body: { productIds, operation } }),

  importProductsCsv: (rows: Record<string, any>[]) =>
    adminFetch<{ imported: number; updated: number; errors: string[] }>('/api/admin/products/import-csv', {
      method: 'POST',
      body: { rows },
    }),

  // Digital file & library manager
  listFiles: () =>
    adminFetch<{
      files: DigitalFileAsset[];
      summary: {
        totalFiles: number;
        totalBytes: number;
        totalSizeLabel: string;
        unusedCount: number;
        privateCount: number;
        publicCount: number;
      };
    }>('/api/admin/files'),

  uploadLibraryFiles: async (
    files: File[],
    folder: 'private_vault' | 'public_samples' | 'public_covers',
    category: string,
    onProgress?: (pct: number) => void
  ): Promise<{ success: boolean; message: string; data?: { uploaded: any[] } }> => {
    const headers = await buildAdminHeaders();
    const formData = new FormData();
    formData.append('folder', folder);
    formData.append('category', category || 'General');
    files.forEach((f) => formData.append('files', f));

    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/files/upload');
      xhr.withCredentials = true;
      Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0 && onProgress) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          resolve({
            success: xhr.status >= 200 && xhr.status < 300 && Boolean(parsed.success),
            message: parsed.message || 'Upload complete.',
            data: parsed.data,
          });
        } catch {
          resolve({ success: false, message: `Invalid upload response (${xhr.status}).` });
        }
      };
      xhr.onerror = () => resolve({ success: false, message: 'Network error while uploading files.' });
      xhr.send(formData);
    });
  },

  uploadProductMasterFile: async (
    productId: string,
    file: File,
    onProgress?: (pct: number) => void
  ): Promise<{ success: boolean; message: string; data?: any }> => {
    const headers = await buildAdminHeaders();
    const formData = new FormData();
    formData.append('productId', productId);
    formData.append('file', file);

    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/upload-file');
      xhr.withCredentials = true;
      Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0 && onProgress) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          resolve({
            success: xhr.status >= 200 && xhr.status < 300 && Boolean(parsed.success),
            message: parsed.message || 'File uploaded.',
            data: parsed.data,
          });
        } catch {
          resolve({ success: false, message: `Invalid upload response (${xhr.status}).` });
        }
      };
      xhr.onerror = () => resolve({ success: false, message: 'Network error while uploading file.' });
      xhr.send(formData);
    });
  },

  deleteFile: (folder: string, storedName: string) =>
    adminFetch(`/api/admin/files/${encodeURIComponent(folder)}/${encodeURIComponent(storedName)}`, {
      method: 'DELETE',
    }),

  fetchFilePreviewBlobUrl: async (folder: string, storedName: string): Promise<{ url: string; contentType: string }> => {
    const headers = await buildAdminHeaders();
    const resp = await fetch(
      `/api/admin/files/preview/${encodeURIComponent(folder)}/${encodeURIComponent(storedName)}`,
      { headers, credentials: 'include' }
    );
    if (!resp.ok) {
      const errJson = await resp.json().catch(() => ({}));
      throw new Error(errJson.message || `Preview unavailable (HTTP ${resp.status})`);
    }
    const contentType = resp.headers.get('content-type') || 'application/octet-stream';
    const blob = await resp.blob();
    return { url: URL.createObjectURL(blob), contentType };
  },

  // Orders & Payments
  refundOrder: (orderId: string, reason: string) =>
    adminFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/refund`, {
      method: 'POST',
      body: { reason },
    }),

  updateOrderStatusSafe: (orderId: string, payload: { status?: string; delivery_status?: string; internal_notes?: string; reason: string }) =>
    adminFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'POST',
      body: payload,
    }),

  reconcilePayments: (orderId?: string) =>
    adminFetch<{ checked: number; updated: number; errors: string[] }>('/api/admin/payments/reconcile', {
      method: 'POST',
      body: orderId ? { orderId } : {},
    }),

  getPaymentGatewayConfig: () => adminFetch<RazorpayGatewayConfigStatus>('/api/admin/payments/config'),

  savePaymentGatewayConfig: (payload: {
    keyId?: string;
    keySecret?: string;
    webhookSecret?: string;
    resetToPlaceholder?: boolean;
  }) =>
    adminFetch<RazorpayGatewayConfigStatus>('/api/admin/payments/config', {
      method: 'POST',
      body: payload,
    }),

  testPaymentGatewayConnection: () =>
    adminFetch<{ connected: boolean; mode: string; latencyMs: number; ordersChecked?: number }>(
      '/api/admin/payments/test-connection',
      { method: 'POST' }
    ),

  // Website CMS
  getCmsState: () => adminFetch<CmsState>('/api/admin/cms'),
  saveCmsDraft: (draft: CmsContentData) => adminFetch<CmsState>('/api/admin/cms/draft', { method: 'POST', body: draft }),
  publishCms: (draft?: CmsContentData) => adminFetch<CmsState>('/api/admin/cms/publish', { method: 'POST', body: draft }),

  // Public CMS & Newsletter
  getPublishedCms: async (): Promise<CmsContentData | null> => {
    try {
      const resp = await fetch('/api/cms/published', { credentials: 'include' });
      const parsed = await resp.json();
      if (!parsed?.success || !parsed?.data) return null;
      return parsed.data.content || parsed.data;
    } catch {
      return null;
    }
  },

  subscribeNewsletter: async (email: string, name: string, consentAccepted: boolean, source = 'footer') => {
    const resp = await fetch('/api/newsletter/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      credentials: 'include',
      body: JSON.stringify({ email, name, consentAccepted, source }),
    });
    return resp.json();
  },

  toggleNewsletterSubscriber: (id: string) =>
    adminFetch(`/api/admin/newsletter/${encodeURIComponent(id)}/toggle`, { method: 'POST' }),

  // Team & RBAC (Owner only)
  listAdminTeam: () => adminFetch<{ team: AdminAccountRecord[] }>('/api/admin/team'),
  upsertAdminTeamMember: (payload: { uid?: string; email: string; displayName?: string; role: AdminRole; status?: 'active' | 'disabled' }) =>
    adminFetch<{ member: AdminAccountRecord }>('/api/admin/team', { method: 'POST', body: payload }),
  removeAdminTeamMember: (uid: string) =>
    adminFetch(`/api/admin/team/${encodeURIComponent(uid)}`, { method: 'DELETE' }),

  // Notifications
  markNotificationsRead: (id?: string, markAll = false) =>
    adminFetch('/api/admin/notifications/read', { method: 'POST', body: { id, markAll } }),

  // System Health & Owner Backup
  getSystemHealth: () => adminFetch<SystemHealthReport>('/api/admin/system-health'),

  downloadOwnerBackupJson: async (): Promise<void> => {
    const headers = await buildAdminHeaders();
    const resp = await fetch('/api/admin/backup-export', { headers, credentials: 'include' });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.message || 'Owner privileges required to export backup.');
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notesbazaar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
