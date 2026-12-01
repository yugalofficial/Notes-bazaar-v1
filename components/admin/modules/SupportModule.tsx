import React, { useMemo, useState } from 'react';
import { Copy, HelpCircle, Loader2, Mail, Save, Search } from 'lucide-react';
import type { SupportTicket, TicketPriority } from '../../../types';
import { apiClient } from '../../../utils/apiClient';
import { EmptyState, formatDateTime, StatusLabel } from '../AdminUiPrimitives';

interface SupportModuleProps {
  tickets: SupportTicket[];
  adminEmail: string;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const SupportModule: React.FC<SupportModuleProps> = ({
  tickets,
  adminEmail,
  onRefresh,
  onToast,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'open' | 'in_progress' | 'resolved'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TicketPriority>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id || null);

  const [replyDraft, setReplyDraft] = useState('');
  const [internalNotesDraft, setInternalNotesDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<SupportTicket['status']>('in_progress');
  const [priorityDraft, setPriorityDraft] = useState<TicketPriority>('medium');
  const [assignedDraft, setAssignedDraft] = useState(adminEmail);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'ALL' && (t.priority || 'medium') !== priorityFilter) return false;
      if (q) {
        const hay = `${t.id} ${t.name} ${t.email} ${t.subject} ${t.orderId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, priorityFilter, search]);

  const activeTicket = useMemo(() => tickets.find((t) => t.id === selectedId) || null, [tickets, selectedId]);

  const selectTicket = (t: SupportTicket) => {
    setSelectedId(t.id);
    setReplyDraft(t.adminReply || '');
    setInternalNotesDraft(t.internalNotes || '');
    setStatusDraft(t.status);
    setPriorityDraft((t.priority || 'medium') as TicketPriority);
    setAssignedDraft(t.assignedAdmin || adminEmail);
  };

  const handleSaveTicket = async () => {
    if (!activeTicket) return;
    setSaving(true);
    try {
      const res = await apiClient.adminUpdateTicket(activeTicket.id, statusDraft, replyDraft, {
        priority: priorityDraft,
        assignedAdmin: assignedDraft,
        internalNotes: internalNotesDraft,
      });
      if (res.success) {
        onToast('success', 'Support Ticket Updated', `Saved reply & status (${statusDraft}).`);
        await onRefresh();
      } else {
        onToast('error', 'Update Failed', res.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyReply = () => {
    if (!activeTicket || !replyDraft.trim()) return;
    const text = `Hi ${activeTicket.name},\n\nRegarding your NotesBazaar support request (${activeTicket.id} — ${activeTicket.subject}):\n\n${replyDraft.trim()}\n\nWarm regards,\nNotesBazaar Support`;
    navigator.clipboard?.writeText(text).then(() => {
      onToast('info', 'Reply Copied to Clipboard', `Ready to paste into your email/WhatsApp reply to ${activeTicket.email}.`);
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <Mail className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          <strong>Honest Reply Workflow:</strong> No outbound SMTP server is attached in this environment. Saving a reply updates the ticket record in NotesBazaar; use <strong>Copy Formatted Reply</strong> to send it directly via your email client or WhatsApp without faking delivery.
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket, email, order ID..."
            className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as any)}
          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
        >
          <option value="ALL">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<HelpCircle className="w-5 h-5" />} title="No support tickets in this queue" description="Customer help requests submitted through Contact & Support appear here." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Queue List */}
          <div className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto">
            {filtered.map((t) => {
              const isSelected = activeTicket?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTicket(t)}
                  className={`w-full text-left p-3.5 transition-colors ${
                    isSelected ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold">{t.id}</span>
                    <div className="flex items-center gap-1">
                      <StatusLabel
                        label={t.priority || 'medium'}
                        tone={t.priority === 'urgent' || t.priority === 'high' ? 'danger' : 'neutral'}
                      />
                      <StatusLabel
                        label={t.status}
                        tone={t.status === 'resolved' ? 'success' : t.status === 'in_progress' ? 'info' : 'warning'}
                      />
                    </div>
                  </div>
                  <div className="text-xs font-semibold mt-1 truncate">{t.subject}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">{t.name} · {t.email}</div>
                  <div className="text-[10px] text-slate-400 mt-1 tabular-nums">{formatDateTime(t.created_at)}</div>
                </button>
              );
            })}
          </div>

          {/* Detail & Reply Panel */}
          <div className="lg:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs">
            {!activeTicket ? (
              <div className="py-12 text-center text-slate-500">Select a ticket from the queue to inspect and respond.</div>
            ) : (
              <div className="space-y-4">
                <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{activeTicket.subject}</h3>
                    <span className="font-mono text-[11px] text-slate-400">{activeTicket.id}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    From: <strong>{activeTicket.name}</strong> ({activeTicket.email})
                    {activeTicket.orderId && <span className="ml-2 font-mono text-blue-600">Order: {activeTicket.orderId}</span>}
                  </div>
                  <div className="mt-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {activeTicket.message}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium mb-1">Status</label>
                    <select
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value as any)}
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Priority</label>
                    <select
                      value={priorityDraft}
                      onChange={(e) => setPriorityDraft(e.target.value as any)}
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Assigned Admin</label>
                    <input
                      type="text"
                      value={assignedDraft}
                      onChange={(e) => setAssignedDraft(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium mb-1">Customer Reply Draft</label>
                  <textarea
                    rows={4}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder="Write your clear, helpful resolution for the student..."
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-medium mb-1">Internal Team Notes</label>
                  <textarea
                    rows={2}
                    value={internalNotesDraft}
                    onChange={(e) => setInternalNotesDraft(e.target.value)}
                    placeholder="Private notes visible only to NotesBazaar admins..."
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    disabled={!replyDraft.trim()}
                    onClick={handleCopyReply}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Formatted Reply
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveTicket}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-4 py-1.5 font-semibold disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save Ticket Update
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
