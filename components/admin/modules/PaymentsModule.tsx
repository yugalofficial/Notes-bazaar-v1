import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Webhook,
  Zap,
} from 'lucide-react';
import type { AdminRole, Order, PaymentRecord, WebhookEventRecord } from '../../../types';
import { adminApi, type RazorpayGatewayConfigStatus } from '../../../utils/adminApi';
import { EmptyState, formatDateTime, formatInr, KpiCard, ReauthDialog, StatusLabel } from '../AdminUiPrimitives';

interface PaymentsModuleProps {
  orders: Order[];
  payments: PaymentRecord[];
  webhookEvents: WebhookEventRecord[];
  paymentConfig: RazorpayGatewayConfigStatus | null;
  adminRole: AdminRole;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const PaymentsModule: React.FC<PaymentsModuleProps> = ({
  orders,
  payments,
  webhookEvents,
  paymentConfig,
  adminRole,
  onRefresh,
  onToast,
}) => {
  const isOwner = adminRole === 'owner';

  // Owner-only Razorpay Credential Form (write-only secrets; never pre-filled from server)
  const [keyIdInput, setKeyIdInput] = useState(paymentConfig?.keyId || 'rzp_test_REPLACE_WITH_YOUR_KEY_ID');
  const [keySecretInput, setKeySecretInput] = useState('');
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [savingKeys, setSavingKeys] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [reauthAction, setReauthAction] = useState<'save_keys' | 'reset_keys' | null>(null);

  const [tab, setTab] = useState<'gateway' | 'transactions' | 'refunds' | 'webhooks'>('gateway');

  const stats = useMemo(() => {
    const paidOrders = orders.filter((o) => o.status === 'paid');
    const pendingOrders = orders.filter((o) => o.status === 'pending');
    const failedOrders = orders.filter((o) => o.status === 'failed');
    const refundedOrders = orders.filter((o) => o.status === 'refunded');
    const requestedRefunds = refundedOrders.filter((o) => o.refund_status === 'requested');
    const completedRefunds = refundedOrders.filter((o) => o.refund_status !== 'requested');
    return {
      verifiedCount: paidOrders.length,
      verifiedVolume: paidOrders.reduce((s, o) => s + Number(o.amount || 0), 0),
      pendingCount: pendingOrders.length,
      failedCount: failedOrders.length,
      requestedRefunds,
      completedRefunds,
      refundedOrders,
    };
  }, [orders]);

  const executeSaveKeys = async () => {
    setSavingKeys(true);
    try {
      const res = await adminApi.savePaymentGatewayConfig({
        keyId: keyIdInput.trim(),
        keySecret: keySecretInput.trim() || undefined,
        webhookSecret: webhookSecretInput.trim() || undefined,
      });
      if (res.success) {
        setKeySecretInput('');
        setWebhookSecretInput('');
        onToast('success', 'Razorpay Configuration Updated', res.message);
        await onRefresh();
      } else {
        onToast('error', 'Configuration Rejected', res.message);
      }
    } finally {
      setSavingKeys(false);
      setReauthAction(null);
    }
  };

  const executeResetKeys = async () => {
    setSavingKeys(true);
    try {
      const res = await adminApi.savePaymentGatewayConfig({ resetToPlaceholder: true });
      if (res.success) {
        setKeyIdInput('rzp_test_REPLACE_WITH_YOUR_KEY_ID');
        setKeySecretInput('');
        setWebhookSecretInput('');
        onToast('info', 'Reset to Dummy Placeholder Keys', res.message);
        await onRefresh();
      } else {
        onToast('error', 'Reset Failed', res.message);
      }
    } finally {
      setSavingKeys(false);
      setReauthAction(null);
    }
  };

  const handleTestLiveConnection = async () => {
    setTestingConn(true);
    try {
      const res = await adminApi.testPaymentGatewayConnection();
      if (res.success) {
        onToast('success', 'Razorpay API Verified', res.message);
      } else {
        onToast('warning', 'Razorpay Connection Check', res.message);
      }
    } finally {
      setTestingConn(false);
    }
  };

  const handleReconcile = async () => {
    setReconciling(true);
    try {
      const res = await adminApi.reconcilePayments();
      if (res.success && res.data) {
        onToast(
          'success',
          'Reconciliation Completed',
          `Checked ${res.data.checked} pending order(s), updated ${res.data.updated}.`
        );
        await onRefresh();
      } else {
        onToast('warning', 'Reconciliation Notice', res.message);
      }
    } finally {
      setReconciling(false);
    }
  };

  const copyText = (txt: string, label: string) => {
    navigator.clipboard?.writeText(txt).then(() => onToast('info', `${label} Copied`));
  };

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Gateway Mode"
          value={
            paymentConfig?.liveReady
              ? paymentConfig.mode === 'live'
                ? 'LIVE'
                : 'TEST'
              : 'PLACEHOLDER'
          }
          sublabel={paymentConfig?.liveReady ? `Source: ${paymentConfig.source}` : 'Replace dummy keys to accept payments'}
          tone={paymentConfig?.liveReady ? 'positive' : 'warning'}
          icon={<CreditCard className="w-4 h-4" />}
        />
        <KpiCard
          label="Verified Payments"
          value={stats.verifiedCount}
          sublabel={formatInr(stats.verifiedVolume)}
          tone="positive"
        />
        <KpiCard label="Pending / Unpaid" value={stats.pendingCount} sublabel="Eligible for reconciliation" tone={stats.pendingCount > 0 ? 'warning' : 'neutral'} />
        <KpiCard label="Failed Attempts" value={stats.failedCount} tone={stats.failedCount > 0 ? 'danger' : 'neutral'} />
        <KpiCard
          label="Refunds"
          value={`${stats.completedRefunds.length} done / ${stats.requestedRefunds.length} req`}
          sublabel={`${webhookEvents.length} webhook event(s)`}
        />
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['gateway', 'Razorpay API Keys & Setup'],
              ['transactions', `Transactions (${orders.length})`],
              ['refunds', `Refunds (${stats.refundedOrders.length})`],
              ['webhooks', `Webhook Logs (${webhookEvents.length})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === k
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={reconciling}
          onClick={handleReconcile}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          {reconciling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Reconcile Pending Orders with Razorpay
        </button>
      </div>

      {/* Tab 1: Gateway API Configuration */}
      {tab === 'gateway' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-600" />
                  Razorpay API Credentials (Server-Side Encrypted Vault)
                </h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Dummy placeholder keys are pre-configured so the platform stays safe until launch. Replace them here with your real Razorpay Test (<code className="font-mono">rzp_test_...</code>) or Live (<code className="font-mono">rzp_live_...</code>) keys anytime — real Checkout, HMAC signature verification, Webhooks, Reconciliation, and Refunds activate immediately with zero simulation.
                </p>
              </div>
              <StatusLabel
                label={paymentConfig?.liveReady ? `${paymentConfig.mode.toUpperCase()} READY` : 'DUMMY PLACEHOLDER'}
                tone={paymentConfig?.liveReady ? 'success' : 'warning'}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs pt-2">
              <div className="md:col-span-2">
                <label className="block font-medium mb-1">Razorpay Key ID (Public Key)</label>
                <input
                  type="text"
                  value={keyIdInput}
                  disabled={!isOwner}
                  onChange={(e) => setKeyIdInput(e.target.value)}
                  placeholder="rzp_test_REPLACE_WITH_YOUR_KEY_ID"
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs disabled:opacity-60"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Current active Key ID: <code className="font-mono">{paymentConfig?.keyId || 'rzp_test_REPLACE_WITH_YOUR_KEY_ID'}</code>
                </p>
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Razorpay Key Secret (Write-Only — Encrypted AES-256-GCM)
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={keySecretInput}
                  disabled={!isOwner}
                  onChange={(e) => setKeySecretInput(e.target.value)}
                  placeholder={paymentConfig?.hasKeySecret ? '•••••••••••• (stored securely — enter to replace)' : 'Enter real Razorpay Key Secret'}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs disabled:opacity-60"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Secret status: {paymentConfig?.hasKeySecret ? 'Saved on server (never returned to browser)' : 'Not configured yet (placeholder)'}
                </p>
              </div>

              <div>
                <label className="block font-medium mb-1">
                  Razorpay Webhook Secret (Write-Only)
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={webhookSecretInput}
                  disabled={!isOwner}
                  onChange={(e) => setWebhookSecretInput(e.target.value)}
                  placeholder={paymentConfig?.hasWebhookSecret ? '•••••••••••• (stored securely — enter to replace)' : 'Enter Razorpay Webhook Secret'}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs disabled:opacity-60"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Webhook secret: {paymentConfig?.hasWebhookSecret ? 'Active for HMAC-SHA256 verification' : 'Pending setup'}
                </p>
              </div>
            </div>

            {!isOwner && (
              <div className="rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                Only the <strong>Owner</strong> role can update or reset Razorpay API keys. Your current role ({adminRole}) has read-only gateway status access.
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                {isOwner && (
                  <>
                    <button
                      type="button"
                      disabled={savingKeys}
                      onClick={() => setReauthAction('save_keys')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-4 py-2 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50"
                    >
                      {savingKeys ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                      Save & Activate Razorpay Keys
                    </button>
                    <button
                      type="button"
                      disabled={savingKeys}
                      onClick={() => setReauthAction('reset_keys')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset to Dummy Placeholder
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={testingConn}
                onClick={handleTestLiveConnection}
                className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-3.5 py-2 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-950/70 disabled:opacity-50"
              >
                {testingConn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                Test Live Razorpay Connection
              </button>
            </div>
          </div>

          {/* Webhook Endpoint Instructions Card */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Webhook className="w-4 h-4 text-blue-600" />
              Webhook & Security Guarantees
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 mb-1">Razorpay Webhook Endpoint URL</div>
              <div className="flex items-center gap-1.5">
                <code className="flex-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] break-all">
                  {paymentConfig?.webhookEndpointUrl || `${window.location.origin}/api/webhooks/razorpay`}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(paymentConfig?.webhookEndpointUrl || `${window.location.origin}/api/webhooks/razorpay`, 'Webhook URL')}
                  className="p-2 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2 text-[11px] text-slate-600 dark:text-slate-400">
              <div className="font-semibold text-slate-900 dark:text-slate-100">Subscribe to these Razorpay events:</div>
              <ul className="space-y-1 font-mono">
                <li>• payment.captured</li>
                <li>• order.paid</li>
                <li>• payment.failed</li>
                <li>• refund.processed</li>
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>HMAC-SHA256 signature verification enforced server-side</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Duplicate webhook event idempotency enabled</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Zero secret keys exposed in browser or JSON backups</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Transactions Ledger */}
      {tab === 'transactions' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {payments.length === 0 && orders.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No payment transactions yet" description="Real Razorpay verified captures, pending checkouts, and failed attempts will list here." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Order / Payment Ref</th>
                    <th className="px-4 py-2.5 font-medium">Customer</th>
                    <th className="px-4 py-2.5 font-medium">Method</th>
                    <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        <div>{o.id}</div>
                        <div className="text-slate-400">{o.payment_id || o.razorpay_order_id || '—'}</div>
                      </td>
                      <td className="px-4 py-2.5">{o.user_email}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{o.payment_method || 'Razorpay'}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatInr(o.amount)}</td>
                      <td className="px-4 py-2.5">
                        <StatusLabel
                          label={o.status}
                          tone={o.status === 'paid' ? 'success' : o.status === 'pending' ? 'warning' : o.status === 'refunded' ? 'info' : 'danger'}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 tabular-nums whitespace-nowrap">{formatDateTime(o.updated_at || o.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Refunds */}
      {tab === 'refunds' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {stats.refundedOrders.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No refunds recorded" description="Legitimate refunds executed via Orders → Issue Razorpay Refund appear here with requested vs completed status." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Order / Refund ID</th>
                    <th className="px-4 py-2.5 font-medium">Customer</th>
                    <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                    <th className="px-4 py-2.5 font-medium">Refund State</th>
                    <th className="px-4 py-2.5 font-medium">Reason</th>
                    <th className="px-4 py-2.5 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {stats.refundedOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        <div>{o.id}</div>
                        <div className="text-slate-400">{o.refund_id || '—'}</div>
                      </td>
                      <td className="px-4 py-2.5">{o.user_email}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatInr(o.refund_amount ?? o.amount)}</td>
                      <td className="px-4 py-2.5">
                        <StatusLabel
                          label={o.refund_status === 'requested' ? 'Requested (Pending Bank)' : 'Completed'}
                          tone={o.refund_status === 'requested' ? 'warning' : 'success'}
                        />
                      </td>
                      <td className="px-4 py-2.5 max-w-[220px] truncate">{o.refund_reason || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-500 tabular-nums whitespace-nowrap">{formatDateTime(o.refunded_at || o.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Webhook Logs */}
      {tab === 'webhooks' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {webhookEvents.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No Razorpay webhook events received yet" description="Configure the webhook endpoint above in your Razorpay Dashboard to log live verified events here." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Event ID</th>
                    <th className="px-4 py-2.5 font-medium">Type</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Order / Payment</th>
                    <th className="px-4 py-2.5 font-medium">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {webhookEvents.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px]">{w.eventId}</td>
                      <td className="px-4 py-2.5 font-mono">{w.eventType}</td>
                      <td className="px-4 py-2.5">
                        <StatusLabel
                          label={w.status}
                          tone={w.status === 'processed' ? 'success' : w.status === 'duplicate' ? 'neutral' : 'danger'}
                        />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{w.razorpayOrderId || w.razorpayPaymentId || w.message || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-500 tabular-nums whitespace-nowrap">{formatDateTime(w.receivedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ReauthDialog
        open={reauthAction !== null}
        title={reauthAction === 'reset_keys' ? 'Reset Razorpay Vault to Dummy Placeholders?' : 'Confirm Razorpay API Key Update'}
        description={
          reauthAction === 'reset_keys'
            ? 'Paid checkout and Razorpay refunds will pause until real keys are entered again.'
            : 'Saving real Razorpay keys immediately activates live/test payment processing, signature verification, and refunds on the server.'
        }
        actionLabel={reauthAction === 'reset_keys' ? 'Verify & Reset Keys' : 'Verify & Save Keys'}
        onCancel={() => setReauthAction(null)}
        onVerified={reauthAction === 'reset_keys' ? executeResetKeys : executeSaveKeys}
      />
    </div>
  );
};
