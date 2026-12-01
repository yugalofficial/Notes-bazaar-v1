import React, { useMemo, useState } from 'react';
import { Download, Loader2, Mail, Megaphone, Plus, Star, Trash2, Users } from 'lucide-react';
import type { Campaign, NewsletterSubscriber, Note, Order, SiteSettings } from '../../../types';
import { apiClient } from '../../../utils/apiClient';
import { adminApi } from '../../../utils/adminApi';
import { exportRowsToCsv } from '../../../utils/adminCsv';
import { EmptyState, formatDateTime, formatInr, StatusLabel } from '../AdminUiPrimitives';

interface MarketingModuleProps {
  products: Note[];
  campaigns: Campaign[];
  orders: Order[];
  subscribers: NewsletterSubscriber[];
  settings: SiteSettings;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const MarketingModule: React.FC<MarketingModuleProps> = ({
  products,
  campaigns,
  orders,
  subscribers,
  settings,
  onRefresh,
  onToast,
}) => {
  const [tab, setTab] = useState<'campaigns' | 'curation' | 'newsletter' | 'abandoned' | 'seo'>('campaigns');
  const [newCampTitle, setNewCampTitle] = useState('');
  const [newCampCoupon, setNewCampCoupon] = useState('');
  const [newCampProductId, setNewCampProductId] = useState(products[0]?.id || 'ALL');
  const [newCampExpires, setNewCampExpires] = useState('');
  const [busy, setBusy] = useState(false);

  const abandonedOrders = useMemo(() => orders.filter((o) => o.status === 'pending'), [orders]);

  const handleCreateCampaign = async () => {
    if (!newCampTitle.trim()) {
      onToast('error', 'Campaign title is required');
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.adminManageCampaign('upsert', {
        title: newCampTitle.trim(),
        couponCode: newCampCoupon.trim().toUpperCase(),
        productId: newCampProductId,
        expiresAt: newCampExpires ? new Date(newCampExpires).toISOString() : '',
        isActive: true,
      });
      if (res.success) {
        setNewCampTitle('');
        setNewCampCoupon('');
        setNewCampExpires('');
        onToast('success', 'Campaign Created');
        await onRefresh();
      } else {
        onToast('error', 'Failed to Save Campaign', res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFeatured = async (p: Note) => {
    const next = !(p.isFeatured || p.isBestseller);
    const res = await adminApi.bulkUpdateProducts([p.id], next ? 'feature' : 'unfeature');
    if (res.success) {
      onToast('success', next ? 'Marked as Featured' : 'Removed from Featured', p.title);
      await onRefresh();
    } else {
      onToast('error', 'Update Failed', res.message);
    }
  };

  const handleExportSubscribers = () => {
    exportRowsToCsv(
      `notesbazaar-newsletter-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Email', 'Name', 'Status', 'Source', 'Consent Timestamp'],
      subscribers.map((s) => [s.id, s.email, s.name || '', s.status, s.source, s.consentAt])
    );
    onToast('success', 'Subscribers Exported', `${subscribers.length} record(s).`);
  };

  return (
    <div className="space-y-4">
      {/* Honest Email Provider Notice */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <Mail className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          <strong>Email Dispatch Transparency:</strong> NotesBazaar does not fabricate bulk email sends. Export consented subscribers as CSV or connect a transactional email provider (SMTP / Resend / Apps Script MailApp) before running email blasts.
        </span>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['campaigns', `Campaigns (${campaigns.length})`],
            ['curation', 'Featured & Bestsellers'],
            ['newsletter', `Newsletter (${subscribers.length})`],
            ['abandoned', `Abandoned Checkouts (${abandonedOrders.length})`],
            ['seo', 'Social & SEO Preview'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
              tab === k
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'campaigns' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <div className="font-semibold flex items-center gap-1.5">
              <Megaphone className="w-4 h-4 text-blue-600" /> Create Promotional Campaign Banner
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newCampTitle}
                onChange={(e) => setNewCampTitle(e.target.value)}
                placeholder="Campaign headline (e.g., SSC 2026 Exam Week Offer)"
                className="md:col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
              />
              <input
                type="text"
                value={newCampCoupon}
                onChange={(e) => setNewCampCoupon(e.target.value.toUpperCase())}
                placeholder="Coupon code (optional)"
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono"
              />
              <input
                type="datetime-local"
                value={newCampExpires}
                onChange={(e) => setNewCampExpires(e.target.value)}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={newCampProductId}
                onChange={(e) => setNewCampProductId(e.target.value)}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
              >
                <option value="ALL">Target: Entire Catalog</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={handleCreateCampaign}
                className="inline-flex items-center gap-1.5 rounded bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 font-semibold disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Launch Campaign
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {campaigns.length === 0 ? (
              <div className="p-6"><EmptyState title="No promotional campaigns" description="Create a countdown or offer banner above." /></div>
            ) : (
              campaigns.map((c) => (
                <div key={c.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold">{c.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.couponCode ? `Coupon: ${c.couponCode} · ` : ''}
                      {c.expiresAt ? `Ends ${formatDateTime(c.expiresAt)}` : 'No end date'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusLabel label={c.isActive ? 'Active' : 'Paused'} tone={c.isActive ? 'success' : 'neutral'} />
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.adminManageCampaign('upsert', { ...c, isActive: !c.isActive });
                        await onRefresh();
                      }}
                      className="rounded border px-2.5 py-1 text-[11px]"
                    >
                      {c.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.adminManageCampaign('delete', { id: c.id });
                        onToast('info', 'Campaign Removed');
                        await onRefresh();
                      }}
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'curation' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {products.map((p) => {
            const featured = Boolean(p.isFeatured || p.isBestseller);
            return (
              <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium truncate">{p.title}</div>
                  <div className="text-[11px] text-slate-500">{p.category} · {p.price === 0 ? 'Free' : formatInr(p.price)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFeatured(p)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium shrink-0 ${
                    featured
                      ? 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${featured ? 'fill-amber-500 text-amber-500' : ''}`} />
                  {featured ? 'Featured / Bestseller' : 'Feature on Homepage'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'newsletter' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleExportSubscribers}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" /> Export Consented Subscribers CSV
            </button>
          </div>
          {subscribers.length === 0 ? (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="No newsletter subscribers yet"
              description="Visitors who explicitly check the opt-in consent box on the storefront footer appear here with their consent timestamp."
            />
          ) : (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Subscriber</th>
                    <th className="px-4 py-2.5 font-medium">Source</th>
                    <th className="px-4 py-2.5 font-medium">Consent Timestamp</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {subscribers.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{s.email}</div>
                        {s.name && <div className="text-[11px] text-slate-500">{s.name}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">{s.source}</td>
                      <td className="px-4 py-2.5 text-slate-500 tabular-nums">{formatDateTime(s.consentAt)}</td>
                      <td className="px-4 py-2.5">
                        <StatusLabel label={s.status} tone={s.status === 'subscribed' ? 'success' : 'neutral'} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.toggleNewsletterSubscriber(s.id);
                            await onRefresh();
                          }}
                          className="rounded border px-2.5 py-1 text-[11px]"
                        >
                          {s.status === 'subscribed' ? 'Mark Unsubscribed' : 'Resubscribe'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'abandoned' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {abandonedOrders.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No abandoned / pending checkouts" description="Unpaid checkout orders started by customers appear here automatically." />
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Order</th>
                  <th className="px-4 py-2.5 font-medium">Customer Email</th>
                  <th className="px-4 py-2.5 font-medium">Product</th>
                  <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {abandonedOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-2.5 font-mono">{o.id}</td>
                    <td className="px-4 py-2.5">{o.user_email}</td>
                    <td className="px-4 py-2.5">{o.product_title}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-medium">{formatInr(o.amount)}</td>
                    <td className="px-4 py-2.5 text-slate-500 tabular-nums">{formatDateTime(o.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'seo' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div className="font-semibold">Live Search & Social Share Card Preview</div>
          <p className="text-slate-500">Edit default SEO title and meta description under System Settings → SEO & Defaults.</p>
          <div className="max-w-lg rounded-lg border border-slate-200 dark:border-slate-700 p-4 bg-slate-50 dark:bg-slate-950 space-y-1">
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">notesbazaar.in</div>
            <div className="text-base font-semibold text-blue-700 dark:text-blue-400">
              {settings.seo_default_title || 'NotesBazaar — Exam-Ready Digital Study Notes & PDFs'}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {settings.seo_default_description || 'Download curated SSC, UPSC, Railway, Banking, and Academic PDF notes with instant verified Razorpay delivery.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
