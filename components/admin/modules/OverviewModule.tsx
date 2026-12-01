import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  CreditCard,
  Database,
  Download,
  IndianRupee,
  Loader2,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminDashboardData, AdminRole, Note, Order } from '../../../types';
import type { AdminModuleKey } from '../../../utils/adminPermissions';
import type { RazorpayGatewayConfigStatus } from '../../../utils/adminApi';
import { seedLaunchCatalogToFirestore } from '../../../utils/firebaseStore';
import { EmptyState, formatDateTime, formatInr, KpiCard, StatusLabel } from '../AdminUiPrimitives';

type DatePreset = 'today' | '7d' | '30d' | 'this_month' | 'last_month' | 'all' | 'custom';

interface OverviewModuleProps {
  data: AdminDashboardData;
  adminRole: AdminRole;
  paymentConfig: RazorpayGatewayConfigStatus | null;
  onNavigate: (mod: AdminModuleKey) => void;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const OverviewModule: React.FC<OverviewModuleProps> = ({
  data,
  paymentConfig,
  onNavigate,
  onRefresh,
  onToast,
}) => {
  const [preset, setPreset] = useState<DatePreset>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [seeding, setSeeding] = useState(false);

  const dateBounds = useMemo(() => {
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    let start: Date | null = null;

    if (preset === 'today') {
      start = new Date(now);
      start.setHours(0, 0, 0, 0);
    } else if (preset === '7d') {
      start = new Date(now.getTime() - 6 * 86400_000);
      start.setHours(0, 0, 0, 0);
    } else if (preset === '30d') {
      start = new Date(now.getTime() - 29 * 86400_000);
      start.setHours(0, 0, 0, 0);
    } else if (preset === 'this_month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (preset === 'last_month') {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lmEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { start, end: lmEnd };
    } else if (preset === 'custom') {
      start = customStart ? new Date(`${customStart}T00:00:00`) : null;
      const customEndDate = customEnd ? new Date(`${customEnd}T23:59:59.999`) : end;
      return { start, end: customEndDate };
    }
    return { start, end };
  }, [preset, customStart, customEnd]);

  const filteredOrders = useMemo(() => {
    return data.orders.filter((o) => {
      const ts = new Date(o.created_at).getTime();
      if (Number.isNaN(ts)) return false;
      if (dateBounds.start && ts < dateBounds.start.getTime()) return false;
      if (dateBounds.end && ts > dateBounds.end.getTime()) return false;
      return true;
    });
  }, [data.orders, dateBounds]);

  const metrics = useMemo(() => {
    const paidOrders = filteredOrders.filter((o) => o.status === 'paid');
    const pendingOrders = filteredOrders.filter((o) => o.status === 'pending');
    const refundedOrders = filteredOrders.filter((o) => o.status === 'refunded');
    const failedOrders = filteredOrders.filter((o) => o.status === 'failed');

    const grossSales = [...paidOrders, ...refundedOrders].reduce((s, o) => s + Number(o.amount || 0), 0);
    const refundTotal = refundedOrders.reduce((s, o) => s + Number(o.refund_amount ?? o.amount ?? 0), 0);
    const netSales = paidOrders.reduce((s, o) => s + Number(o.amount || 0), 0);
    const paidNonFree = paidOrders.filter((o) => Number(o.amount || 0) > 0);
    const freeOrders = paidOrders.filter((o) => Number(o.amount || 0) === 0);
    const aov = paidNonFree.length > 0 ? netSales / paidNonFree.length : 0;

    const checkoutAttempts = paidOrders.length + pendingOrders.length + failedOrders.length;
    const checkoutConversion = checkoutAttempts > 0 ? (paidOrders.length / checkoutAttempts) * 100 : null;

    const publishedProducts = data.products.filter(
      (p) => !p.isArchived && p.isEnabled !== false && p.status !== 'draft' && p.status !== 'archived'
    ).length;
    const draftProducts = data.products.length - publishedProducts;

    return {
      grossSales,
      netSales,
      refundTotal,
      paidCount: paidOrders.length,
      pendingCount: pendingOrders.length,
      refundedCount: refundedOrders.length,
      failedCount: failedOrders.length,
      freeCount: freeOrders.length,
      aov,
      checkoutConversion,
      totalCustomers: data.customers.length,
      totalProducts: data.products.length,
      publishedProducts,
      draftProducts,
    };
  }, [filteredOrders, data.products, data.customers]);

  const trendSeries = useMemo(() => {
    const map = new Map<string, { date: string; revenue: number; orders: number }>();
    filteredOrders.forEach((o) => {
      if (o.status !== 'paid') return;
      const dayKey = new Date(o.created_at).toISOString().slice(0, 10);
      const cur = map.get(dayKey) || { date: dayKey, revenue: 0, orders: 0 };
      cur.revenue += Number(o.amount || 0);
      cur.orders += 1;
      map.set(dayKey, cur);
    });
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        ...d,
        label: new Date(`${d.date}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      }));
  }, [filteredOrders]);

  const productPerf = useMemo(() => {
    const counts = new Map<string, { sales: number; revenue: number }>();
    filteredOrders
      .filter((o) => o.status === 'paid')
      .forEach((o) => {
        const cur = counts.get(o.product_id) || { sales: 0, revenue: 0 };
        cur.sales += 1;
        cur.revenue += Number(o.amount || 0);
        counts.set(o.product_id, cur);
      });

    const enriched = data.products.map((p) => {
      const st = counts.get(p.id) || { sales: 0, revenue: 0 };
      return { product: p, sales: st.sales, revenue: st.revenue };
    });

    const topSelling = [...enriched]
      .filter((x) => x.sales > 0)
      .sort((a, b) => b.revenue - a.revenue || b.sales - a.sales)
      .slice(0, 5);

    const lowActivity = enriched
      .filter((x) => x.sales === 0 && !x.product.isArchived && x.product.isEnabled !== false)
      .slice(0, 5);

    return { topSelling, lowActivity };
  }, [filteredOrders, data.products]);

  const operationalAlerts = useMemo(() => {
    const alerts: Array<{
      id: string;
      severity: 'warning' | 'danger' | 'info';
      title: string;
      detail: string;
      actionLabel: string;
      target: AdminModuleKey;
    }> = [];

    if (!paymentConfig?.liveReady) {
      alerts.push({
        id: 'rzp-placeholder',
        severity: 'warning',
        title: 'Razorpay Using Dummy Placeholder Keys',
        detail:
          'Paid checkout & Razorpay refunds remain disabled until you replace the placeholder keys with your real Razorpay Test or Live keys. Zero payments are simulated.',
        actionLabel: 'Configure Razorpay Keys',
        target: 'payments',
      });
    }

    const pendingFiles = data.products.filter((p) => p.fileStatus !== 'ready' && !p.isArchived);
    if (pendingFiles.length > 0) {
      alerts.push({
        id: 'missing-files',
        severity: 'warning',
        title: `${pendingFiles.length} Published Product(s) Missing Master File`,
        detail: 'Upload PDF/DOCX/ZIP digital files so buyers receive immediate secure delivery.',
        actionLabel: 'Manage Products',
        target: 'products',
      });
    }

    const openTickets = data.tickets.filter((t) => t.status !== 'resolved');
    if (openTickets.length > 0) {
      alerts.push({
        id: 'open-tickets',
        severity: 'info',
        title: `${openTickets.length} Open Support Ticket(s)`,
        detail: 'Customer inquiries awaiting reply or resolution.',
        actionLabel: 'Open Support Queue',
        target: 'support',
      });
    }

    if (metrics.failedCount > 0) {
      alerts.push({
        id: 'failed-payments',
        severity: 'danger',
        title: `${metrics.failedCount} Failed Payment(s) in Selected Range`,
        detail: 'Review payment logs or run Razorpay reconciliation for failed attempts.',
        actionLabel: 'Inspect Payments',
        target: 'payments',
      });
    }

    return alerts;
  }, [paymentConfig, data.products, data.tickets, metrics.failedCount]);

  const handleSeedFirestore = async () => {
    setSeeding(true);
    try {
      const res = await seedLaunchCatalogToFirestore();
      onToast(
        'success',
        'Firestore Catalog Synced',
        `Seeded ${res.seededProducts} new products and ${res.seededCategories} categories into Cloud Firestore.`
      );
      await onRefresh();
    } catch (err: any) {
      onToast('error', 'Firestore Sync Failed', err?.message || 'Unable to sync catalog to Firestore.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['today', 'Today'],
              ['7d', '7 Days'],
              ['30d', '30 Days'],
              ['this_month', 'This Month'],
              ['last_month', 'Last Month'],
              ['all', 'All Time'],
              ['custom', 'Custom'],
            ] as Array<[DatePreset, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium border transition-colors ${
                preset === key
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs tabular-nums"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs tabular-nums"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleSeedFirestore}
            disabled={seeding}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
            Sync Launch Catalog to Firestore
          </button>
        </div>
      </div>

      {/* Operational Alerts Banner Stack */}
      {operationalAlerts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {operationalAlerts.map((a) => (
            <div
              key={a.id}
              className={`rounded-lg border px-4 py-3 flex items-start justify-between gap-3 ${
                a.severity === 'danger'
                  ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30'
                  : a.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    a.severity === 'danger'
                      ? 'text-rose-600'
                      : a.severity === 'warning'
                        ? 'text-amber-600'
                        : 'text-blue-600'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{a.title}</div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">{a.detail}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(a.target)}
                className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {a.actionLabel}
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Primary KPI Grid — 100% Real Server & Firestore Data */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          label="Net Sales (Verified)"
          value={formatInr(metrics.netSales)}
          sublabel={`Gross ${formatInr(metrics.grossSales)}`}
          icon={<IndianRupee className="w-4 h-4" />}
          tone="positive"
          onClick={() => onNavigate('orders')}
        />
        <KpiCard
          label="Successful Orders"
          value={metrics.paidCount}
          sublabel={`${metrics.freeCount} free · ${metrics.pendingCount} pending`}
          icon={<ShoppingBag className="w-4 h-4" />}
          onClick={() => onNavigate('orders')}
        />
        <KpiCard
          label="Average Order Value"
          value={formatInr(metrics.aov)}
          sublabel={metrics.checkoutConversion !== null ? `Checkout conv. ${metrics.checkoutConversion.toFixed(1)}%` : 'No checkout attempts yet'}
          icon={<TrendingUp className="w-4 h-4" />}
        />
        <KpiCard
          label="Refunds"
          value={formatInr(metrics.refundTotal)}
          sublabel={`${metrics.refundedCount} refunded order(s)`}
          icon={<RefreshCw className="w-4 h-4" />}
          tone={metrics.refundedCount > 0 ? 'warning' : 'neutral'}
          onClick={() => onNavigate('payments')}
        />
        <KpiCard
          label="Customers"
          value={metrics.totalCustomers}
          sublabel={`${data.newsletterSubscribers?.filter((s) => s.status === 'subscribed').length || 0} newsletter opt-ins`}
          icon={<Users className="w-4 h-4" />}
          onClick={() => onNavigate('customers')}
        />
        <KpiCard
          label="Catalog Products"
          value={`${metrics.publishedProducts}/${metrics.totalProducts}`}
          sublabel={`${metrics.draftProducts} draft/archived`}
          icon={<Package className="w-4 h-4" />}
          onClick={() => onNavigate('products')}
        />
      </div>

      {/* Revenue Chart + Gateway Status */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Verified Revenue Trend</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Actual server-verified orders only (zero estimated or simulated revenue)</p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">{trendSeries.length} active day(s)</span>
          </div>

          {trendSeries.length === 0 ? (
            <EmptyState
              icon={<TrendingUp className="w-5 h-5" />}
              title="No verified transactions in this period"
              description="Once real customers complete Razorpay checkout or free claims, daily verified revenue and order volume will plot here automatically."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="nbRevFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
                  <Tooltip
                    formatter={(val: any, name: any) => [name === 'revenue' ? formatInr(Number(val)) : val, name === 'revenue' ? 'Revenue' : 'Orders']}
                    contentStyle={{ borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#2563EB" strokeWidth={2} fill="url(#nbRevFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Gateway & Fulfillment Snapshot */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Payment & Delivery Readiness</h2>
              <CreditCard className="w-4 h-4 text-slate-400" />
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Razorpay Gateway</span>
                {paymentConfig?.liveReady ? (
                  <StatusLabel label={paymentConfig.mode === 'live' ? 'Live Mode Active' : 'Test Mode Active'} tone="success" />
                ) : (
                  <StatusLabel label="Dummy Placeholder Keys" tone="warning" />
                )}
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Webhook Verification</span>
                {paymentConfig?.hasWebhookSecret ? (
                  <StatusLabel label="Configured" tone="success" />
                ) : (
                  <StatusLabel label="Pending Secret" tone="neutral" />
                )}
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Total Digital Downloads</span>
                <span className="font-semibold tabular-nums">{data.metrics.totalDownloads}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Active Entitlements</span>
                <span className="font-semibold tabular-nums">{data.metrics.activeEntitlements ?? data.metrics.paidOrders}</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-500">Pending Checkouts</span>
                <span className="font-semibold tabular-nums">{metrics.pendingCount}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="w-full rounded-md bg-slate-900 dark:bg-blue-600 text-white py-2 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors"
          >
            {paymentConfig?.liveReady ? 'Manage Razorpay Payments & Webhooks' : 'Replace Dummy Keys with Real Razorpay Keys'}
          </button>
        </div>
      </div>

      {/* Bottom Operational Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Recent Orders */}
        <div className="xl:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Orders</h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              View all orders
            </button>
          </div>
          {filteredOrders.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">No orders recorded in this date range.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Order</th>
                    <th className="px-4 py-2.5 font-medium">Customer</th>
                    <th className="px-4 py-2.5 font-medium">Product</th>
                    <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredOrders.slice(0, 7).map((o: Order) => (
                    <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono text-[11px] whitespace-nowrap">{o.id}</td>
                      <td className="px-4 py-2.5 max-w-[160px] truncate">{o.user_email}</td>
                      <td className="px-4 py-2.5 max-w-[200px] truncate">{o.product_title}</td>
                      <td className="px-4 py-2.5 text-right font-medium tabular-nums whitespace-nowrap">{formatInr(o.amount)}</td>
                      <td className="px-4 py-2.5">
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
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Top Selling & Low Activity Products */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-5">
          <div>
            <h2 className="text-sm font-semibold mb-2.5">Top-Selling Products</h2>
            {productPerf.topSelling.length === 0 ? (
              <p className="text-xs text-slate-500">No verified paid product sales in this period yet.</p>
            ) : (
              <div className="space-y-2">
                {productPerf.topSelling.map(({ product, sales, revenue }: { product: Note; sales: number; revenue: number }) => (
                  <div key={product.id} className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{product.title}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">{sales} verified sale(s)</div>
                    </div>
                    <div className="font-semibold tabular-nums shrink-0">{formatInr(revenue)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold mb-2">Zero-Sales Active Products</h2>
            {productPerf.lowActivity.length === 0 ? (
              <p className="text-xs text-slate-500">All active products recorded activity.</p>
            ) : (
              <div className="space-y-1.5">
                {productPerf.lowActivity.map(({ product }) => (
                  <div key={product.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-slate-600 dark:text-slate-400">{product.title}</span>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">{formatInr(product.price)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
