import React, { useMemo, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import type { AdminDashboardData } from '../../../types';
import { exportRowsToCsv } from '../../../utils/adminCsv';
import { formatInr, KpiCard } from '../AdminUiPrimitives';

interface ReportsModuleProps {
  data: AdminDashboardData;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const ReportsModule: React.FC<ReportsModuleProps> = ({ data, onToast }) => {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all' | 'custom'>('30d');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const scopedOrders = useMemo(() => {
    const now = Date.now();
    return data.orders.filter((o) => {
      const ts = new Date(o.created_at).getTime();
      if (Number.isNaN(ts)) return false;
      if (range === '7d') return ts >= now - 7 * 86400_000;
      if (range === '30d') return ts >= now - 30 * 86400_000;
      if (range === '90d') return ts >= now - 90 * 86400_000;
      if (range === 'custom') {
        if (fromDate && ts < new Date(`${fromDate}T00:00:00`).getTime()) return false;
        if (toDate && ts > new Date(`${toDate}T23:59:59.999`).getTime()) return false;
      }
      return true;
    });
  }, [data.orders, range, fromDate, toDate]);

  const summary = useMemo(() => {
    const paid = scopedOrders.filter((o) => o.status === 'paid');
    const refunded = scopedOrders.filter((o) => o.status === 'refunded');
    const failed = scopedOrders.filter((o) => o.status === 'failed');
    const gross = [...paid, ...refunded].reduce((s, o) => s + Number(o.amount || 0), 0);
    const refundTotal = refunded.reduce((s, o) => s + Number(o.refund_amount ?? o.amount ?? 0), 0);
    const net = paid.reduce((s, o) => s + Number(o.amount || 0), 0);
    const paidOnly = paid.filter((o) => Number(o.amount || 0) > 0);
    const aov = paidOnly.length > 0 ? net / paidOnly.length : 0;
    const attempts = paid.length + failed.length;
    const paymentSuccessRate = attempts > 0 ? (paid.length / attempts) * 100 : null;
    return { paid, refunded, failed, gross, refundTotal, net, aov, paymentSuccessRate };
  }, [scopedOrders]);

  const stamp = new Date().toISOString().slice(0, 10);

  const exportSets = [
    {
      id: 'sales',
      title: 'Sales & Revenue Report',
      description: 'All verified paid orders with subtotal, coupon discount, tip, and net INR collected.',
      count: summary.paid.length,
      run: () =>
        exportRowsToCsv(
          `notesbazaar-sales-report-${stamp}.csv`,
          ['Order ID', 'Date', 'Customer', 'Product', 'Subtotal', 'Discount', 'Coupon', 'Net Paid (INR)', 'Payment ID', 'Method'],
          summary.paid.map((o) => [o.id, o.created_at, o.user_email, o.product_title, o.subtotal ?? o.amount, o.discount_amount || 0, o.coupon_code || '', o.amount, o.payment_id, o.payment_method || ''])
        ),
    },
    {
      id: 'orders',
      title: 'Complete Orders Ledger',
      description: 'Every paid, pending, failed, cancelled, and refunded order in the selected window.',
      count: scopedOrders.length,
      run: () =>
        exportRowsToCsv(
          `notesbazaar-orders-report-${stamp}.csv`,
          ['Order ID', 'Date', 'Email', 'Product', 'Amount', 'Status', 'Delivery', 'Payment ID', 'Refund Status'],
          scopedOrders.map((o) => [o.id, o.created_at, o.user_email, o.product_title, o.amount, o.status, o.delivery_status || '', o.payment_id || '', o.refund_status || 'none'])
        ),
    },
    {
      id: 'products',
      title: 'Product Performance Report',
      description: 'Catalog units, verified sales volume, and net revenue per study pack.',
      count: data.products.length,
      run: () =>
        exportRowsToCsv(
          `notesbazaar-products-performance-${stamp}.csv`,
          ['Product ID', 'Title', 'Category', 'Price', 'Status', 'Verified Sales', 'Net Revenue (INR)'],
          data.products.map((p) => {
            const pPaid = summary.paid.filter((o) => o.product_id === p.id);
            return [p.id, p.title, p.category, p.price, p.status || (p.isArchived ? 'archived' : 'published'), pPaid.length, pPaid.reduce((s, o) => s + Number(o.amount || 0), 0)];
          })
        ),
    },
    {
      id: 'customers',
      title: 'Customer CRM Report',
      description: 'Registered accounts, verified order counts, and lifetime INR spend.',
      count: data.customers.length,
      run: () =>
        exportRowsToCsv(
          `notesbazaar-customers-report-${stamp}.csv`,
          ['UID', 'Name', 'Email', 'Status', 'Verified Orders', 'Total Spend (INR)', 'Joined'],
          data.customers.map((u) => {
            const uPaid = data.orders.filter((o) => o.user_email.toLowerCase() === u.email.toLowerCase() && o.status === 'paid');
            return [u.uid, u.displayName, u.email, u.status || 'active', uPaid.length, uPaid.reduce((s, o) => s + Number(o.amount || 0), 0), u.createdAt || ''];
          })
        ),
    },
    {
      id: 'coupons',
      title: 'Coupon Redemptions Report',
      description: 'Actual redemptions, total discounts granted, and attributed verified revenue.',
      count: data.coupons.length,
      run: () =>
        exportRowsToCsv(
          `notesbazaar-coupons-report-${stamp}.csv`,
          ['Code', 'Type', 'Value', 'Active', 'Redemptions (Range)', 'Discount Granted (INR)', 'Revenue Generated (INR)'],
          data.coupons.map((c) => {
            const used = summary.paid.filter((o) => String(o.coupon_code || '').toUpperCase() === c.code.toUpperCase());
            return [
              c.code,
              c.discountType,
              c.discountValue,
              c.isActive ? 'Yes' : 'No',
              used.length,
              used.reduce((s, o) => s + Number(o.discount_amount || 0), 0),
              used.reduce((s, o) => s + Number(o.amount || 0), 0),
            ];
          })
        ),
    },
    {
      id: 'refunds',
      title: 'Refunds & Audit Report',
      description: 'Refunded orders with Razorpay refund reference, status, and audit reason.',
      count: summary.refunded.length,
      run: () =>
        exportRowsToCsv(
          `notesbazaar-refunds-report-${stamp}.csv`,
          ['Order ID', 'Customer', 'Refund Amount', 'Refund Status', 'Razorpay Refund ID', 'Reason', 'Refunded At'],
          summary.refunded.map((o) => [o.id, o.user_email, o.refund_amount ?? o.amount, o.refund_status || 'processed', o.refund_id || '', o.refund_reason || '', o.refunded_at || o.updated_at])
        ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Range Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['7d', 'Last 7 Days'],
              ['30d', 'Last 30 Days'],
              ['90d', 'Last 90 Days'],
              ['all', 'All Time'],
              ['custom', 'Custom Range'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setRange(k)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                range === k
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="flex items-center gap-1.5 text-xs">
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1" />
            <span>to</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1" />
          </div>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard label="Gross Sales" value={formatInr(summary.gross)} />
        <KpiCard label="Refunds" value={formatInr(summary.refundTotal)} tone={summary.refundTotal > 0 ? 'warning' : 'neutral'} />
        <KpiCard label="Net Verified Sales" value={formatInr(summary.net)} tone="positive" />
        <KpiCard label="Average Order Value" value={formatInr(summary.aov)} />
        <KpiCard
          label="Payment Success Rate"
          value={summary.paymentSuccessRate !== null ? `${summary.paymentSuccessRate.toFixed(1)}%` : 'N/A'}
          sublabel={`${summary.paid.length} paid · ${summary.failed.length} failed`}
        />
      </div>

      {/* Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {exportSets.map((item) => (
          <div key={item.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-blue-600" />
                  {item.title}
                </h3>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">{item.count} rows</span>
              </div>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{item.description}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                item.run();
                onToast('success', `${item.title} Downloaded`, `${item.count} row(s) exported as CSV.`);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Export Timestamped CSV
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
