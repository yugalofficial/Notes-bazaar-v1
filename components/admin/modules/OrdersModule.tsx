import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  RefreshCcw,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { Order, SiteSettings } from '../../../types';
import { adminApi } from '../../../utils/adminApi';
import { apiClient } from '../../../utils/apiClient';
import { exportRowsToCsv, generateOrderInvoicePdf } from '../../../utils/adminCsv';
import { ConfirmDialog, EmptyState, formatDateTime, formatInr, StatusLabel } from '../AdminUiPrimitives';

interface OrdersModuleProps {
  orders: Order[];
  settings?: SiteSettings;
  initialSearch?: string;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const OrdersModule: React.FC<OrdersModuleProps> = ({
  orders,
  settings,
  initialSearch = '',
  onRefresh,
  onToast,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<'ALL' | Order['status']>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [refundOrderTarget, setRefundOrderTarget] = useState<Order | null>(null);
  const [cancelOrderTarget, setCancelOrderTarget] = useState<Order | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (dateFrom && new Date(o.created_at) < new Date(`${dateFrom}T00:00:00`)) return false;
      if (dateTo && new Date(o.created_at) > new Date(`${dateTo}T23:59:59.999`)) return false;
      if (q) {
        const hay = `${o.id} ${o.user_email} ${o.customer_name || ''} ${o.product_title} ${o.payment_id || ''} ${o.razorpay_order_id || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openDetail = (o: Order) => {
    setActiveOrder(o);
    setNoteDraft(o.internal_notes || '');
  };

  const handleSaveNotes = async () => {
    if (!activeOrder) return;
    setSavingNote(true);
    try {
      const res = await adminApi.updateOrderStatusSafe(activeOrder.id, {
        internal_notes: noteDraft,
        reason: 'Updated internal order notes',
      });
      if (res.success) {
        onToast('success', 'Order Notes Saved');
        await onRefresh();
        setActiveOrder((prev) => (prev ? { ...prev, internal_notes: noteDraft } : null));
      } else {
        onToast('error', 'Failed to Save Notes', res.message);
      }
    } finally {
      setSavingNote(false);
    }
  };

  const handleResetDownloads = async (order: Order) => {
    setBusyAction(true);
    try {
      const res = await apiClient.adminResetDownloads(order.id, order.product_id);
      if (res.success) {
        onToast('success', 'Download Counter Reset', `Download count reset for ${order.user_email}.`);
        await onRefresh();
      } else {
        onToast('error', 'Reset Failed', res.message);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `notesbazaar-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Order ID', 'Date', 'Customer Email', 'Product', 'Amount (INR)', 'Discount', 'Coupon', 'Payment ID', 'Razorpay Order', 'Status', 'Delivery', 'Refund Status', 'Refund ID'],
      filtered.map((o) => [
        o.id,
        o.created_at,
        o.user_email,
        o.product_title,
        o.amount,
        o.discount_amount || 0,
        o.coupon_code || '',
        o.payment_id || '',
        o.razorpay_order_id || '',
        o.status,
        o.delivery_status || '',
        o.refund_status || 'none',
        o.refund_id || '',
      ])
    );
    onToast('success', 'Orders CSV Exported', `${filtered.length} order(s).`);
  };

  return (
    <div className="space-y-4">
      {/* Integrity Notice */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <ShieldAlert className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          <strong>Payment Integrity Enforced:</strong> Unverified orders can never be manually marked as paid. Refunds execute exclusively via the server-side Razorpay Refunds API and record a mandatory audit reason.
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search order ID, email, pay_id..."
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setPage(1);
            }}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="paid">Paid (Verified)</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="refunded">Refunded</option>
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
          />
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV ({filtered.length})
        </button>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No orders found"
          description="Real customer checkouts and free study pack claims will appear here automatically."
        />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Order ID / Date</th>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">Product</th>
                  <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Payment Ref</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginated.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono font-semibold">{o.id}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(o.created_at)}</div>
                    </td>
                    <td className="px-4 py-3 max-w-[180px]">
                      <div className="truncate font-medium">{o.customer_name || o.user_email.split('@')[0]}</div>
                      <div className="text-[11px] text-slate-500 truncate">{o.user_email}</div>
                    </td>
                    <td className="px-4 py-3 max-w-[210px]">
                      <div className="truncate">{o.product_title}</div>
                      {o.coupon_code && <div className="text-[10px] font-mono text-emerald-600">Coupon: {o.coupon_code}</div>}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap font-semibold tabular-nums">{formatInr(o.amount)}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-500">
                      {o.payment_id || o.razorpay_order_id || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <StatusLabel
                          label={o.status}
                          tone={
                            o.status === 'paid'
                              ? 'success'
                              : o.status === 'pending'
                                ? 'warning'
                                : o.status === 'refunded'
                                  ? 'info'
                                  : 'danger'
                          }
                        />
                        {o.refund_status && o.refund_status !== 'none' && (
                          <span className="text-[10px] text-slate-500">Refund: {o.refund_status}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(o)}
                          title="Inspect order"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => generateOrderInvoicePdf(o, settings)}
                          title="Download PDF receipt"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                Page {page} of {totalPages} ({filtered.length} orders)
              </span>
              <div className="flex gap-1.5">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-2.5 py-1 disabled:opacity-40">
                  Prev
                </button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border px-2.5 py-1 disabled:opacity-40">
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Order Detail Slide-Over */}
      {activeOrder && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold font-mono">{activeOrder.id}</h3>
                <p className="text-[11px] text-slate-500 tabular-nums">{formatDateTime(activeOrder.created_at)}</p>
              </div>
              <button type="button" onClick={() => setActiveOrder(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3.5">
                <div>
                  <div className="text-slate-500 text-[11px]">Customer</div>
                  <div className="font-medium mt-0.5">{activeOrder.customer_name || 'Student'}</div>
                  <div className="text-slate-500 break-all">{activeOrder.user_email}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Amount & Method</div>
                  <div className="font-semibold text-sm tabular-nums mt-0.5">{formatInr(activeOrder.amount)}</div>
                  <div className="text-slate-500">{activeOrder.payment_method || 'Razorpay'}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Razorpay Payment ID</div>
                  <div className="font-mono text-[11px] mt-0.5 break-all">{activeOrder.payment_id || 'Not captured'}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[11px]">Razorpay Order ID</div>
                  <div className="font-mono text-[11px] mt-0.5 break-all">{activeOrder.razorpay_order_id || '—'}</div>
                </div>
                <div className="col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-slate-500 text-[11px]">Product</div>
                  <div className="font-medium mt-0.5">{activeOrder.product_title} ({activeOrder.product_id})</div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => generateOrderInvoicePdf(activeOrder, settings)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileText className="w-3.5 h-3.5" /> Download Receipt PDF
                </button>
                {activeOrder.status === 'paid' && (
                  <>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleResetDownloads(activeOrder)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset Download Limit
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefundOrderTarget(activeOrder)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 text-white px-3 py-1.5 font-semibold hover:bg-rose-700"
                    >
                      <RefreshCcw className="w-3.5 h-3.5" /> Issue Razorpay Refund
                    </button>
                  </>
                )}
                {activeOrder.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => setCancelOrderTarget(activeOrder)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 text-rose-700 px-3 py-1.5 font-medium hover:bg-rose-50"
                  >
                    Cancel Pending Order
                  </button>
                )}
              </div>

              {/* Internal Admin Notes */}
              <div className="space-y-2">
                <label className="block font-semibold">Internal Admin Notes (not visible to customer)</label>
                <textarea
                  rows={3}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Add fulfilment context or support remarks..."
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={handleSaveNotes}
                  className="rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 font-semibold disabled:opacity-50"
                >
                  {savingNote ? 'Saving...' : 'Save Notes'}
                </button>
              </div>

              {/* Order Audit Timeline */}
              <div>
                <h4 className="font-semibold mb-2">Order Audit History</h4>
                {!activeOrder.audit_history || activeOrder.audit_history.length === 0 ? (
                  <p className="text-slate-500">No administrative status changes recorded for this order.</p>
                ) : (
                  <div className="space-y-2 border-l border-slate-200 dark:border-slate-800 pl-3">
                    {activeOrder.audit_history.map((h, idx) => (
                      <div key={idx} className="text-[11px]">
                        <div className="font-semibold">
                          {h.action} ({h.fromStatus} → {h.toStatus})
                        </div>
                        <div className="text-slate-500">
                          {h.actor} · {formatDateTime(h.timestamp)}
                        </div>
                        {h.reason && <div className="text-slate-600 dark:text-slate-300 mt-0.5">Reason: {h.reason}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Refund Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(refundOrderTarget)}
        title={`Refund Order ${refundOrderTarget?.id || ''}?`}
        description="This calls the real server-side Razorpay Refunds API (or revokes a ₹0 order) and immediately revokes download access. Requires real Razorpay credentials for paid orders."
        danger
        requireReason
        reasonPlaceholder="Explain why this refund is being issued (customer duplicate charge, request, etc.)..."
        confirmLabel="Execute Real Refund"
        loading={busyAction}
        onCancel={() => setRefundOrderTarget(null)}
        onConfirm={async (reason) => {
          if (!refundOrderTarget) return;
          setBusyAction(true);
          try {
            const res = await adminApi.refundOrder(refundOrderTarget.id, reason);
            if (res.success) {
              onToast('success', 'Refund Processed', res.message);
              setRefundOrderTarget(null);
              setActiveOrder(null);
              await onRefresh();
            } else {
              onToast('error', 'Refund Rejected', res.message);
            }
          } finally {
            setBusyAction(false);
          }
        }}
      />

      {/* Cancel Pending Order Dialog */}
      <ConfirmDialog
        open={Boolean(cancelOrderTarget)}
        title={`Cancel Pending Order ${cancelOrderTarget?.id || ''}?`}
        description="Marks this unpaid checkout attempt as cancelled with an audit reason."
        danger
        requireReason
        confirmLabel="Cancel Order"
        loading={busyAction}
        onCancel={() => setCancelOrderTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelOrderTarget) return;
          setBusyAction(true);
          try {
            const res = await adminApi.updateOrderStatusSafe(cancelOrderTarget.id, {
              status: 'cancelled',
              delivery_status: 'revoked',
              reason,
            });
            if (res.success) {
              onToast('success', 'Order Cancelled');
              setCancelOrderTarget(null);
              setActiveOrder(null);
              await onRefresh();
            } else {
              onToast('error', 'Cancel Failed', res.message);
            }
          } finally {
            setBusyAction(false);
          }
        }}
      />
    </div>
  );
};
