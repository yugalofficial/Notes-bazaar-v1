import React, { useMemo, useState } from 'react';
import { Loader2, Plus, Tag, Trash2, X } from 'lucide-react';
import type { Coupon, Note, Order } from '../../../types';
import { apiClient } from '../../../utils/apiClient';
import { ConfirmDialog, EmptyState, formatInr, formatShortDate, StatusLabel } from '../AdminUiPrimitives';

interface CouponsModuleProps {
  coupons: Coupon[];
  products: Note[];
  orders: Order[];
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

const EMPTY_COUPON: Partial<Coupon> = {
  code: '',
  discountType: 'percent',
  discountValue: 15,
  minOrderAmount: 0,
  maxDiscount: 0,
  usageLimit: 100,
  perCustomerLimit: 1,
  applicableProductId: 'ALL',
  applicableCategory: 'ALL',
  firstOrderOnly: false,
  startsAt: '',
  expiresAt: '',
  isActive: true,
};

export const CouponsModule: React.FC<CouponsModuleProps> = ({
  coupons,
  products,
  orders,
  onRefresh,
  onToast,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Partial<Coupon>>(EMPTY_COUPON);
  const [saving, setSaving] = useState(false);
  const [deleteCode, setDeleteCode] = useState<string | null>(null);

  // Real coupon performance computed from verified paid orders
  const perfByCode = useMemo(() => {
    const map = new Map<string, { redemptions: number; discountGiven: number; revenueGenerated: number }>();
    orders
      .filter((o) => o.status === 'paid' && o.coupon_code)
      .forEach((o) => {
        const key = String(o.coupon_code).toUpperCase();
        const cur = map.get(key) || { redemptions: 0, discountGiven: 0, revenueGenerated: 0 };
        cur.redemptions += 1;
        cur.discountGiven += Number(o.discount_amount || 0);
        cur.revenueGenerated += Number(o.amount || 0);
        map.set(key, cur);
      });
    return map;
  }, [orders]);

  const categories = useMemo(() => Array.from(new Set(products.map((p) => p.category))), [products]);

  const handleSave = async () => {
    const cleanCode = String(form.code || '').trim().toUpperCase();
    if (!cleanCode || cleanCode.length < 3) {
      onToast('error', 'Coupon code must be at least 3 characters');
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient.adminManageCoupon('upsert', {
        ...form,
        code: cleanCode,
      });
      if (res.success) {
        onToast('success', 'Coupon Saved', cleanCode);
        setModalOpen(false);
        await onRefresh();
      } else {
        onToast('error', 'Save Failed', res.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (c: Coupon) => {
    const res = await apiClient.adminManageCoupon('upsert', { ...c, isActive: !c.isActive });
    if (res.success) {
      onToast('info', c.isActive ? 'Coupon Paused' : 'Coupon Activated', c.code);
      await onRefresh();
    } else {
      onToast('error', 'Update Failed', res.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Discount Codes & Server-Enforced Promotions</h2>
          <p className="text-xs text-slate-500">All eligibility rules (minimum spend, per-customer caps, first-order-only, expiry) are enforced authoritatively on the server during checkout.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm(EMPTY_COUPON);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" /> Create Coupon
        </button>
      </div>

      {coupons.length === 0 ? (
        <EmptyState icon={<Tag className="w-5 h-5" />} title="No coupons configured" description="Create percentage or fixed INR discount codes for launch offers." />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Code</th>
                  <th className="px-4 py-2.5 font-medium">Discount</th>
                  <th className="px-4 py-2.5 font-medium">Rules</th>
                  <th className="px-4 py-2.5 font-medium text-right">Real Redemptions</th>
                  <th className="px-4 py-2.5 font-medium text-right">Verified Revenue</th>
                  <th className="px-4 py-2.5 font-medium">Validity</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {coupons.map((c) => {
                  const perf = perfByCode.get(c.code.toUpperCase()) || { redemptions: 0, discountGiven: 0, revenueGenerated: 0 };
                  const isExpired = Boolean(c.expiresAt && new Date(c.expiresAt).getTime() < Date.now());
                  return (
                    <tr key={c.code} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold">{c.code}</td>
                      <td className="px-4 py-3 tabular-nums font-medium">
                        {c.discountType === 'percent' ? `${c.discountValue}%` : formatInr(c.discountValue)}
                        {c.maxDiscount > 0 && <span className="text-[10px] text-slate-500 ml-1">(cap {formatInr(c.maxDiscount)})</span>}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-400">
                        {[
                          c.minOrderAmount > 0 ? `Min ${formatInr(c.minOrderAmount)}` : null,
                          c.perCustomerLimit ? `${c.perCustomerLimit}/buyer` : null,
                          c.firstOrderOnly ? '1st order only' : null,
                          c.applicableCategory && c.applicableCategory !== 'ALL' ? `Cat: ${c.applicableCategory}` : null,
                          c.applicableProductId && c.applicableProductId !== 'ALL' ? `Prod: ${c.applicableProductId}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'All products'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {perf.redemptions} / {c.usageLimit || '∞'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium">
                        {formatInr(perf.revenueGenerated)}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {c.expiresAt ? `Ends ${formatShortDate(c.expiresAt)}` : 'No expiry'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel
                          label={isExpired ? 'Expired' : c.isActive ? 'Active' : 'Paused'}
                          tone={isExpired ? 'danger' : c.isActive ? 'success' : 'neutral'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggle(c)}
                            className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px]"
                          >
                            {c.isActive ? 'Pause' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setForm({ ...c });
                              setModalOpen(true);
                            }}
                            className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteCode(c.code)}
                            className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">{form.code ? `Edit Coupon ${form.code}` : 'Create Coupon'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block font-medium mb-1">Coupon Code *</label>
                <input
                  type="text"
                  value={form.code || ''}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                  placeholder="EXAM20"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Discount Type</label>
                <select
                  value={form.discountType || 'percent'}
                  onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value as any }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="flat">Fixed Amount (INR)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Discount Value</label>
                <input
                  type="number"
                  min={1}
                  value={form.discountValue ?? 10}
                  onChange={(e) => setForm((f) => ({ ...f, discountValue: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Min Order Value (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={form.minOrderAmount ?? 0}
                  onChange={(e) => setForm((f) => ({ ...f, minOrderAmount: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Total Usage Limit (0 = unlimited)</label>
                <input
                  type="number"
                  min={0}
                  value={form.usageLimit ?? 0}
                  onChange={(e) => setForm((f) => ({ ...f, usageLimit: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Per-Customer Limit (0 = unlimited)</label>
                <input
                  type="number"
                  min={0}
                  value={form.perCustomerLimit ?? 0}
                  onChange={(e) => setForm((f) => ({ ...f, perCustomerLimit: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Eligible Product</label>
                <select
                  value={form.applicableProductId || 'ALL'}
                  onChange={(e) => setForm((f) => ({ ...f, applicableProductId: e.target.value }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                >
                  <option value="ALL">All Products</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Eligible Category</label>
                <select
                  value={form.applicableCategory || 'ALL'}
                  onChange={(e) => setForm((f) => ({ ...f, applicableCategory: e.target.value }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Start Date (optional)</label>
                <input
                  type="datetime-local"
                  value={form.startsAt ? form.startsAt.slice(0, 16) : ''}
                  onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value ? new Date(e.target.value).toISOString() : '' }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Expiry Date (optional)</label>
                <input
                  type="datetime-local"
                  value={form.expiresAt ? form.expiresAt.slice(0, 16) : ''}
                  onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value ? new Date(e.target.value).toISOString() : '' }))}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.firstOrderOnly)}
                    onChange={(e) => setForm((f) => ({ ...f, firstOrderOnly: e.target.checked }))}
                  />
                  <span>First-order buyers only</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive !== false}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  />
                  <span>Active immediately</span>
                </label>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded border px-3 py-1.5 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded bg-slate-900 dark:bg-blue-600 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Coupon
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteCode && (
        <ConfirmDialog
          open={Boolean(deleteCode)}
          title={`Delete coupon ${deleteCode}?`}
          description="Buyers will no longer be able to apply this code at checkout. Past orders keep their recorded discount."
          danger
          confirmLabel="Delete Coupon"
          onCancel={() => setDeleteCode(null)}
          onConfirm={async () => {
            const res = await apiClient.adminManageCoupon('delete', { code: deleteCode });
            if (res.success) {
              onToast('success', 'Coupon Deleted', deleteCode);
              await onRefresh();
            } else {
              onToast('error', 'Delete Failed', res.message);
            }
            setDeleteCode(null);
          }}
        />
      )}
    </div>
  );
};
