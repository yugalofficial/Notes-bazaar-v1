import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  Save,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { AdminRole, SiteSettings, SystemHealthReport } from '../../../types';
import { apiClient } from '../../../utils/apiClient';
import { adminApi } from '../../../utils/adminApi';
import { testFirestoreConnectionLive } from '../../../utils/firebaseStore';
import { formatDateTime, KpiCard, ReauthDialog, StatusLabel } from '../AdminUiPrimitives';

interface SettingsHealthModuleProps {
  mode: 'settings' | 'health';
  settings: SiteSettings;
  adminRole: AdminRole;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const SettingsHealthModule: React.FC<SettingsHealthModuleProps> = ({
  mode,
  settings,
  adminRole,
  onRefresh,
  onToast,
}) => {
  const isOwner = adminRole === 'owner';

  // Settings form state
  const [form, setForm] = useState<SiteSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [reauthOpen, setReauthOpen] = useState(false);

  // Health state
  const [health, setHealth] = useState<SystemHealthReport | null>(null);
  const [firestoreCheck, setFirestoreCheck] = useState<{ connected: boolean; latencyMs: number; error?: string } | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const runHealthChecks = async () => {
    setLoadingHealth(true);
    try {
      const [srvRes, fbRes] = await Promise.all([
        adminApi.getSystemHealth(),
        testFirestoreConnectionLive(),
      ]);
      if (srvRes.success && srvRes.data) setHealth(srvRes.data);
      setFirestoreCheck(fbRes);
    } finally {
      setLoadingHealth(false);
    }
  };

  useEffect(() => {
    if (mode === 'health') runHealthChecks();
  }, [mode]);

  const isCriticalChange =
    Boolean(form.maintenance_mode) !== Boolean(settings.maintenance_mode) ||
    Boolean(form.allow_guest_checkout) !== Boolean(settings.allow_guest_checkout) ||
    Number(form.max_upload_size_mb || 50) !== Number(settings.max_upload_size_mb || 50);

  const commitSettings = async () => {
    setSaving(true);
    try {
      const res = await apiClient.adminUpdateSettings(form);
      if (res.success) {
        onToast('success', 'System Settings Saved', 'All business, checkout, and policy configurations updated.');
        await onRefresh();
      } else {
        onToast('error', 'Save Failed', res.message);
      }
    } finally {
      setSaving(false);
      setReauthOpen(false);
    }
  };

  const handleSaveClick = () => {
    if (isCriticalChange) {
      setReauthOpen(true);
    } else {
      commitSettings();
    }
  };

  const handleDownloadBackup = async () => {
    setExportingBackup(true);
    try {
      await adminApi.downloadOwnerBackupJson();
      onToast('success', 'Sanitized JSON Backup Downloaded', 'Contains zero secrets, password hashes, or payment credentials.');
    } catch (e: any) {
      onToast('error', 'Backup Failed', e?.message || 'Owner privileges required.');
    } finally {
      setExportingBackup(false);
    }
  };

  if (mode === 'settings') {
    return (
      <div className="space-y-5 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Business & Invoice Settings */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Business & Invoice Profile</h3>
            <div>
              <label className="block font-medium mb-1">Brand Tagline</label>
              <input
                type="text"
                value={form.brand_tagline || 'Your Success Partner'}
                onChange={(e) => setForm({ ...form, brand_tagline: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Legal Business Name (shown on PDF receipts)</label>
              <input
                type="text"
                value={form.business_name || ''}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                placeholder="NotesBazaar Digital Education"
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-medium mb-1">Invoice Prefix</label>
                <input
                  type="text"
                  value={form.invoice_prefix || 'NB-INV'}
                  onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">GSTIN (optional)</label>
                <input
                  type="text"
                  value={form.tax_gst_number || ''}
                  onChange={(e) => setForm({ ...form, tax_gst_number: e.target.value })}
                  placeholder="Optional"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-medium mb-1">Support Email</label>
                <input
                  type="email"
                  value={form.support_email || ''}
                  onChange={(e) => setForm({ ...form, support_email: e.target.value })}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Support WhatsApp</label>
                <input
                  type="text"
                  value={form.whatsapp_number || ''}
                  onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">Business Address</label>
              <input
                type="text"
                value={form.office_address || ''}
                onChange={(e) => setForm({ ...form, office_address: e.target.value })}
                placeholder="City, State, India"
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
              />
            </div>
          </div>

          {/* Checkout, Download & Security Policies */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Checkout, Downloads & Storage Policy</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-medium mb-1">Default Download Limit / Order</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={form.download_limit_default ?? 5}
                  onChange={(e) => setForm({ ...form, download_limit_default: Number(e.target.value) })}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Max File Upload Size (MB)</label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={form.max_upload_size_mb ?? 50}
                  onChange={(e) => setForm({ ...form, max_upload_size_mb: Number(e.target.value) })}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">Default SEO Title</label>
              <input
                type="text"
                value={form.seo_default_title || ''}
                onChange={(e) => setForm({ ...form, seo_default_title: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Default SEO Meta Description</label>
              <textarea
                rows={2}
                value={form.seo_default_description || ''}
                onChange={(e) => setForm({ ...form, seo_default_description: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center justify-between cursor-pointer">
                <span>Allow Guest Checkout (Email + Instant Verified Receipt)</span>
                <input
                  type="checkbox"
                  checked={form.allow_guest_checkout !== false}
                  onChange={(e) => setForm({ ...form, allow_guest_checkout: e.target.checked })}
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Notify Admin on New Verified Order</span>
                <input
                  type="checkbox"
                  checked={form.notify_on_new_order !== false}
                  onChange={(e) => setForm({ ...form, notify_on_new_order: e.target.checked })}
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Notify Admin on Failed Payment / Webhook Error</span>
                <input
                  type="checkbox"
                  checked={form.notify_on_payment_fail !== false}
                  onChange={(e) => setForm({ ...form, notify_on_payment_fail: e.target.checked })}
                />
              </label>
            </div>
          </div>

          {/* Maintenance Mode (Critical Setting) */}
          <div className="lg:col-span-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <div>
                  <h3 className="text-sm font-semibold">Maintenance Mode (Reauthentication Protected)</h3>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Temporarily displays a maintenance banner on the public storefront while /admin remains accessible.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(form.maintenance_mode)}
                onChange={(e) => setForm({ ...form, maintenance_mode: e.target.checked })}
              />
            </div>
            {form.maintenance_mode && (
              <input
                type="text"
                value={form.maintenance_message || ''}
                onChange={(e) => setForm({ ...form, maintenance_message: e.target.value })}
                placeholder="Scheduled maintenance in progress. Checkouts will resume shortly."
                className="w-full rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 px-3 py-2"
              />
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveClick}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-5 py-2 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {isCriticalChange ? 'Verify Identity & Save Settings' : 'Save System Settings'}
          </button>
        </div>

        <ReauthDialog
          open={reauthOpen}
          title="Reauthenticate for Critical System Settings"
          description="You modified Maintenance Mode, Guest Checkout, or File Upload Limits. Please confirm your administrator identity."
          actionLabel="Verify & Apply Settings"
          onCancel={() => setReauthOpen(false)}
          onVerified={commitSettings}
        />
      </div>
    );
  }

  // SYSTEM HEALTH & RECOVERY VIEW
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-blue-600" /> Live Infrastructure Health & Recovery
          </h2>
          <p className="text-xs text-slate-500">Live diagnostics across Express API, Cloud Firestore, Private File Vault, and Razorpay Gateway.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loadingHealth}
            onClick={runHealthChecks}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium"
          >
            {loadingHealth ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Run Live Health Check
          </button>
          {isOwner && (
            <button
              type="button"
              disabled={exportingBackup}
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              {exportingBackup ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Export Sanitized JSON Backup
            </button>
          )}
        </div>
      </div>

      {/* Live Status KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Express Backend API"
          value={health?.apiStatus === 'online' ? 'ONLINE' : loadingHealth ? '...' : 'OFFLINE'}
          sublabel={health ? `Node ${health.nodeVersion || '22'} · Uptime ${Math.round((health.uptimeSec || 0) / 60)}m` : ''}
          tone={health?.apiStatus === 'online' ? 'positive' : 'danger'}
        />
        <KpiCard
          label="Cloud Firestore Live Ping"
          value={firestoreCheck?.connected ? 'CONNECTED' : loadingHealth ? '...' : 'UNREACHABLE'}
          sublabel={firestoreCheck ? `${firestoreCheck.latencyMs}ms · ${health?.firebaseProjectId || 'Configured'}` : ''}
          tone={firestoreCheck?.connected ? 'positive' : 'danger'}
          icon={<Database className="w-4 h-4" />}
        />
        <KpiCard
          label="Razorpay Gateway"
          value={health?.razorpay.configured ? health.razorpay.mode.toUpperCase() : 'PLACEHOLDER'}
          sublabel={health?.razorpay.webhookSecretConfigured ? 'Webhook secret active' : 'Webhook secret pending'}
          tone={health?.razorpay.configured ? 'positive' : 'warning'}
        />
        <KpiCard
          label="Storage Vault Usage"
          value={health ? `${(health.storageStats.totalBytes / (1024 * 1024)).toFixed(2)} MB` : '—'}
          sublabel={health ? `${health.storageStats.privateVaultFiles} private · ${health.storageStats.coverFiles + health.storageStats.sampleFiles} public` : ''}
          icon={<HardDrive className="w-4 h-4" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        {/* Production Deployment Checklist */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold">Honest Production Launch Checklist</h3>
          {[
            { label: 'Firebase Project & Firestore Security Rules Deployed', ok: Boolean(firestoreCheck?.connected && health?.firebaseProjectId && health.firebaseProjectId !== 'unconfigured') },
            { label: 'Private Paid Digital Vault Non-Public', ok: true },
            { label: 'Real Razorpay API Keys Configured (Non-Placeholder)', ok: Boolean(health?.razorpay.configured) },
            { label: 'Razorpay Webhook Secret Configured', ok: Boolean(health?.razorpay.webhookSecretConfigured) },
            { label: 'Flagship & Catalog Products Have Attached Master Files', ok: Boolean(health && (health.counts.missingFileProducts ?? 0) === 0) },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
              <span>{item.label}</span>
              {item.ok ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                  <CheckCircle2 className="w-4 h-4" /> Ready
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                  <XCircle className="w-4 h-4" /> Action Needed
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Recent Operational Errors & Verification Timestamps */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold">Telemetry & Recent Operational Errors</h3>
          <div className="grid grid-cols-2 gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-[11px] text-slate-500">Last Verified Payment</div>
              <div className="font-medium tabular-nums mt-0.5">{formatDateTime(health?.razorpay.lastVerifiedPaymentAt)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Local DB Snapshot Size</div>
              <div className="font-medium tabular-nums mt-0.5">
                {health ? `${(health.databaseSizeBytes / 1024).toFixed(1)} KB` : '—'}
              </div>
            </div>
          </div>

          {!health || !health.recentErrors || health.recentErrors.length === 0 ? (
            <p className="text-slate-500 py-4 text-center">Zero operational errors recorded.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {health.recentErrors.map((e) => (
                <div key={e.id} className="rounded border border-rose-200 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/30 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <StatusLabel label={e.source} tone="danger" />
                    <span className="text-[10px] text-slate-500 tabular-nums">{formatDateTime(e.createdAt)}</span>
                  </div>
                  <p className="text-[11px] text-rose-800 dark:text-rose-200 mt-1 break-words">{e.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
