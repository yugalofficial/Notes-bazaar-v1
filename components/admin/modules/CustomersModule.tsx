import React, { useMemo, useState } from 'react';
import { Download, Eye, Search, UserCheck, UserX, X } from 'lucide-react';
import type { Order, SupportTicket, User } from '../../../types';
import { apiClient } from '../../../utils/apiClient';
import { exportRowsToCsv } from '../../../utils/adminCsv';
import { ConfirmDialog, EmptyState, formatDateTime, formatInr, formatShortDate, StatusLabel } from '../AdminUiPrimitives';

interface CustomersModuleProps {
  customers: User[];
  orders: Order[];
  tickets: SupportTicket[];
  initialSearch?: string;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const CustomersModule: React.FC<CustomersModuleProps> = ({
  customers,
  orders,
  tickets,
  initialSearch = '',
  onRefresh,
  onToast,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [segment, setSegment] = useState<'ALL' | 'PAYING' | 'FREE_ONLY' | 'SUSPENDED'>('ALL');
  const [selected, setSelected] = useState<User | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<User | null>(null);

  const enriched = useMemo(() => {
    return customers.map((u) => {
      const email = u.email.toLowerCase();
      const userOrders = orders.filter((o) => o.user_email.toLowerCase() === email);
      const paidOrders = userOrders.filter((o) => o.status === 'paid');
      const totalSpent = paidOrders.reduce((s, o) => s + Number(o.amount || 0), 0);
      const userTickets = tickets.filter((t) => t.email.toLowerCase() === email);
      return {
        user: u,
        orders: userOrders,
        paidOrders,
        totalSpent,
        tickets: userTickets,
      };
    });
  }, [customers, orders, tickets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((e) => {
      if (segment === 'PAYING' && e.totalSpent <= 0) return false;
      if (segment === 'FREE_ONLY' && (e.totalSpent > 0 || e.user.status === 'suspended')) return false;
      if (segment === 'SUSPENDED' && e.user.status !== 'suspended') return false;
      if (q) {
        const hay = `${e.user.displayName} ${e.user.email} ${e.user.uid} ${e.user.phone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, segment, search]);

  const openCustomer = (u: User) => {
    setSelected(u);
    setNotesDraft(u.internalNotes || '');
  };

  const handleSaveNotes = async () => {
    if (!selected) return;
    setSavingNotes(true);
    try {
      const res = await apiClient.adminManageUser(selected.email, 'update_notes', { internalNotes: notesDraft });
      if (res.success) {
        onToast('success', 'Customer Notes Saved');
        await onRefresh();
        setSelected((prev) => (prev ? { ...prev, internalNotes: notesDraft } : null));
      } else {
        onToast('error', 'Save Failed', res.message);
      }
    } finally {
      setSavingNotes(false);
    }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `notesbazaar-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      ['UID', 'Name', 'Email', 'Phone', 'Status', 'Verified Orders', 'Total Spent (INR)', 'Unlocked Notes', 'Joined'],
      filtered.map((e) => [
        e.user.uid,
        e.user.displayName,
        e.user.email,
        e.user.phone || '',
        e.user.status || 'active',
        e.paidOrders.length,
        e.totalSpent,
        e.user.purchasedNotes?.length || 0,
        e.user.createdAt || '',
      ])
    );
    onToast('success', 'Customers CSV Exported', `${filtered.length} customer(s).`);
  };

  const selectedEntry = selected ? enriched.find((e) => e.user.email.toLowerCase() === selected.email.toLowerCase()) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone..."
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          {(
            [
              ['ALL', 'All Customers'],
              ['PAYING', 'Paying Buyers'],
              ['FREE_ONLY', 'Free / Registered'],
              ['SUSPENDED', 'Suspended'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSegment(k)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                segment === k
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV ({filtered.length})
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No customers match this segment" description="Registered students and verified buyers appear here automatically." />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium text-right">Verified Orders</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actual Spend</th>
                  <th className="px-4 py-2.5 font-medium text-right">Unlocked Packs</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Joined</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map(({ user, paidOrders, totalSpent }) => (
                  <tr key={user.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-medium">{user.displayName}</div>
                      <div className="text-[11px] text-slate-500">{user.email}</div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{paidOrders.length}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatInr(totalSpent)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{user.purchasedNotes?.length || 0}</td>
                    <td className="px-4 py-3">
                      <StatusLabel label={user.status || 'active'} tone={user.status === 'suspended' ? 'danger' : 'success'} />
                    </td>
                    <td className="px-4 py-3 text-slate-500 tabular-nums whitespace-nowrap">{formatShortDate(user.createdAt)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openCustomer(user)}
                          title="Inspect profile"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setToggleTarget(user)}
                          title={user.status === 'suspended' ? 'Reactivate account' : 'Suspend account'}
                          className={`p-1.5 rounded ${user.status === 'suspended' ? 'text-emerald-600 hover:bg-emerald-50' : 'text-rose-600 hover:bg-rose-50'}`}
                        >
                          {user.status === 'suspended' ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Customer Detail Drawer */}
      {selected && selectedEntry && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">{selected.displayName}</h3>
                <p className="text-[11px] text-slate-500">{selected.email}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">Actual Spend</div>
                  <div className="text-base font-semibold tabular-nums mt-0.5">{formatInr(selectedEntry.totalSpent)}</div>
                </div>
                <div className="rounded border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">Verified Orders</div>
                  <div className="text-base font-semibold tabular-nums mt-0.5">{selectedEntry.paidOrders.length}</div>
                </div>
                <div className="rounded border border-slate-200 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">Support Tickets</div>
                  <div className="text-base font-semibold tabular-nums mt-0.5">{selectedEntry.tickets.length}</div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-2">Verified Order History ({selectedEntry.orders.length})</h4>
                {selectedEntry.orders.length === 0 ? (
                  <p className="text-slate-500">No orders placed yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                    {selectedEntry.orders.map((o) => (
                      <div key={o.id} className="px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{o.product_title}</div>
                          <div className="text-[10px] font-mono text-slate-400">{o.id} · {formatDateTime(o.created_at)}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-semibold tabular-nums">{formatInr(o.amount)}</div>
                          <StatusLabel label={o.status} tone={o.status === 'paid' ? 'success' : 'neutral'} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="block font-semibold">Internal CRM Notes</label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Private support context for this customer..."
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={handleSaveNotes}
                  className="rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 font-semibold disabled:opacity-50"
                >
                  {savingNotes ? 'Saving...' : 'Save CRM Notes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toggleTarget && (
        <ConfirmDialog
          open={Boolean(toggleTarget)}
          title={toggleTarget.status === 'suspended' ? `Reactivate ${toggleTarget.email}?` : `Suspend ${toggleTarget.email}?`}
          description={
            toggleTarget.status === 'suspended'
              ? 'Customer will regain login and library access.'
              : 'Suspended accounts are blocked from signing in until reactivated. Historical order records remain untouched.'
          }
          danger={toggleTarget.status !== 'suspended'}
          confirmLabel={toggleTarget.status === 'suspended' ? 'Reactivate Account' : 'Suspend Account'}
          onCancel={() => setToggleTarget(null)}
          onConfirm={async () => {
            const action = toggleTarget.status === 'suspended' ? 'activate' : 'suspend';
            const res = await apiClient.adminManageUser(toggleTarget.email, action);
            if (res.success) {
              onToast('success', action === 'suspend' ? 'Account Suspended' : 'Account Reactivated', toggleTarget.email);
              await onRefresh();
            } else {
              onToast('error', 'Action Failed', res.message);
            }
            setToggleTarget(null);
          }}
        />
      )}
    </div>
  );
};
