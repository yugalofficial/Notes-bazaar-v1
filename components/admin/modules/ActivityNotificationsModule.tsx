import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, Lock, Search } from 'lucide-react';
import type { ActivityLog, AdminNotification } from '../../../types';
import { EmptyState, formatDateTime, StatusLabel } from '../AdminUiPrimitives';

interface ActivityNotificationsModuleProps {
  logs: ActivityLog[];
  notifications: AdminNotification[];
  onMarkNotificationRead: (id?: string, markAll?: boolean) => void;
}

export const ActivityNotificationsModule: React.FC<ActivityNotificationsModuleProps> = ({
  logs,
  notifications,
  onMarkNotificationRead,
}) => {
  const [tab, setTab] = useState<'audit' | 'notifications'>('audit');
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (!q) return true;
      const hay = `${l.action} ${l.userEmail} ${l.actorRole || ''} ${l.details} ${l.reason || ''} ${l.targetId || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [logs, search]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => (!unreadOnly ? true : !n.read));
  }, [notifications, unreadOnly]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`rounded-md border px-3.5 py-1.5 text-xs font-medium ${
              tab === 'audit'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Tamper-Resistant Audit Log ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('notifications')}
            className={`rounded-md border px-3.5 py-1.5 text-xs font-medium ${
              tab === 'notifications'
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Notifications ({unreadCount} unread)
          </button>
        </div>

        {tab === 'audit' ? (
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter actor, action, reason..."
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        ) : (
          <div className="flex items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
              <span>Unread only</span>
            </label>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => onMarkNotificationRead(undefined, true)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>
        )}
      </div>

      {tab === 'audit' && (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <Lock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Audit logs are append-only (updates and deletes are disabled in both Express and Firestore security rules).</span>
          </div>

          {filteredLogs.length === 0 ? (
            <EmptyState title="No matching audit events" description="All admin mutations, logins, refunds, and setting updates are logged here." />
          ) : (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Timestamp</th>
                      <th className="px-4 py-2.5 font-medium">Actor / Role</th>
                      <th className="px-4 py-2.5 font-medium">Action</th>
                      <th className="px-4 py-2.5 font-medium">Details & Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLogs.slice(0, 150).map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 text-slate-500 tabular-nums whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <div className="font-medium">{l.userEmail}</div>
                          {l.actorRole && <div className="text-[10px] font-mono text-slate-400">{l.actorRole}</div>}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <StatusLabel
                            label={l.action}
                            tone={
                              l.action.includes('FAILED') || l.action.includes('DENIED') || l.action.includes('DELETE')
                                ? 'danger'
                                : l.action.includes('REFUND') || l.action.includes('KEYS')
                                  ? 'warning'
                                  : 'neutral'
                            }
                          />
                        </td>
                        <td className="px-4 py-2.5 max-w-md">
                          <div className="text-slate-700 dark:text-slate-300 break-words">{l.details}</div>
                          {(l.previousValue || l.newValue) && (
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                              {l.previousValue ? `${l.previousValue} → ` : ''}{l.newValue}
                            </div>
                          )}
                          {l.reason && <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">Reason: {l.reason}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredNotifications.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Bell className="w-5 h-5" />} title="All caught up" description="Real-time operational notifications (paid orders, failed payments, refunds, new signups, support tickets) appear here." />
            </div>
          ) : (
            filteredNotifications.map((n) => (
              <div key={n.id} className={`px-4 py-3 flex items-start justify-between gap-3 text-xs ${n.read ? 'opacity-70' : ''}`}>
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusLabel
                      label={n.type}
                      tone={n.severity === 'error' ? 'danger' : n.severity === 'warning' ? 'warning' : n.severity === 'success' ? 'success' : 'info'}
                    />
                    <span className="font-semibold">{n.title}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{n.message}</p>
                  <div className="text-[10px] text-slate-400 tabular-nums">{formatDateTime(n.createdAt)}</div>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => onMarkNotificationRead(n.id, false)}
                    className="shrink-0 rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px]"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
