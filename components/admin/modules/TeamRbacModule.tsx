import React, { useEffect, useState } from 'react';
import { Loader2, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import type { AdminAccountRecord, AdminRole } from '../../../types';
import { ADMIN_ROLE_META } from '../../../utils/adminPermissions';
import { adminApi } from '../../../utils/adminApi';
import { formatDateTime, ReauthDialog, StatusLabel } from '../AdminUiPrimitives';

interface TeamRbacModuleProps {
  currentAdminEmail: string;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

const ALL_ROLES: AdminRole[] = ['owner', 'product_manager', 'order_manager', 'customer_support', 'content_manager'];

export const TeamRbacModule: React.FC<TeamRbacModuleProps> = ({ currentAdminEmail, onToast }) => {
  const [team, setTeam] = useState<AdminAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [uidInput, setUidInput] = useState('');
  const [roleInput, setRoleInput] = useState<AdminRole>('product_manager');
  const [statusInput, setStatusInput] = useState<'active' | 'disabled'>('active');

  const [pendingReauth, setPendingReauth] = useState<{
    title: string;
    description: string;
    run: () => Promise<void>;
  } | null>(null);

  const loadTeam = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listAdminTeam();
      if (res.success && res.data) {
        setTeam(res.data.team);
      } else {
        onToast('error', 'Team Load Failed', res.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeam();
  }, []);

  const openAdd = () => {
    setEmailInput('');
    setNameInput('');
    setUidInput('');
    setRoleInput('product_manager');
    setStatusInput('active');
    setModalOpen(true);
  };

  const openEdit = (m: AdminAccountRecord) => {
    setEmailInput(m.email);
    setNameInput(m.displayName || '');
    setUidInput(m.uid);
    setRoleInput(m.role);
    setStatusInput(m.status);
    setModalOpen(true);
  };

  const requestSaveMember = () => {
    if (!emailInput.trim() || !emailInput.includes('@')) {
      onToast('error', 'Valid email is required');
      return;
    }
    setPendingReauth({
      title: `Confirm RBAC Role Update for ${emailInput.trim()}`,
      description: `Assigning "${ADMIN_ROLE_META[roleInput].label}" (${statusInput}) takes effect immediately across server endpoints and Firestore rules.`,
      run: async () => {
        const res = await adminApi.upsertAdminTeamMember({
          uid: uidInput.trim() || undefined,
          email: emailInput.trim().toLowerCase(),
          displayName: nameInput.trim() || undefined,
          role: roleInput,
          status: statusInput,
        });
        if (res.success) {
          onToast('success', 'Admin Team Updated', res.message);
          setModalOpen(false);
          await loadTeam();
        } else {
          onToast('error', 'Update Failed', res.message);
        }
      },
    });
  };

  const requestRemoveMember = (m: AdminAccountRecord) => {
    setPendingReauth({
      title: `Revoke admin access for ${m.email}?`,
      description: 'This user will immediately lose all /admin dashboard permissions.',
      run: async () => {
        const res = await adminApi.removeAdminTeamMember(m.uid);
        if (res.success) {
          onToast('success', 'Admin Access Revoked', m.email);
          await loadTeam();
        } else {
          onToast('error', 'Remove Failed', res.message);
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-blue-600" /> Admin Team & Role-Based Access Control (RBAC)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Active owner session: <span className="font-mono">{currentAdminEmail}</span>. Every role change requires owner reauthentication and is permanently logged.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" /> Add / Invite Admin
        </button>
      </div>

      {/* Team Table */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading administrator roster...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Administrator</th>
                  <th className="px-4 py-2.5 font-medium">RBAC Role</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Last Active</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {team.map((m) => (
                  <tr key={m.uid}>
                    <td className="px-4 py-3">
                      <div className="font-medium flex items-center gap-2">
                        {m.displayName || m.email.split('@')[0]}
                        {m.isFounder && <StatusLabel label="Founder" tone="info" />}
                      </div>
                      <div className="text-[11px] text-slate-500">{m.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{ADMIN_ROLE_META[m.role].label}</div>
                      <div className="text-[10px] text-slate-500 max-w-xs truncate">{ADMIN_ROLE_META[m.role].description}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel label={m.status} tone={m.status === 'active' ? 'success' : 'danger'} />
                    </td>
                    <td className="px-4 py-3 text-slate-500 tabular-nums whitespace-nowrap">{formatDateTime(m.lastActiveAt || m.createdAt)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {!m.isFounder ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px]"
                          >
                            Edit Role
                          </button>
                          <button
                            type="button"
                            onClick={() => requestRemoveMember(m)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Protected Owner</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Role Permissions Matrix */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h3 className="text-sm font-semibold">5-Role Permission Matrix</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 text-xs">
          {ALL_ROLES.map((r) => (
            <div key={r} className="rounded-md border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="font-semibold">{ADMIN_ROLE_META[r].label}</div>
              <p className="text-[11px] text-slate-500 leading-relaxed">{ADMIN_ROLE_META[r].description}</p>
              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[10px] font-mono text-slate-600 dark:text-slate-400">
                {ADMIN_ROLE_META[r].permissions.map((perm) => (
                  <div key={perm}>• {perm}</div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Invite / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">{uidInput ? 'Edit Administrator Role' : 'Add Administrator'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Google / Admin Email *</label>
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="teammate@example.com"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Display Name</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Content Editor"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Assigned Role</label>
                <select
                  value={roleInput}
                  onChange={(e) => setRoleInput(e.target.value as AdminRole)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>{ADMIN_ROLE_META[r].label}</option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">{ADMIN_ROLE_META[roleInput].description}</p>
              </div>
              <div>
                <label className="block font-medium mb-1">Account Status</label>
                <select
                  value={statusInput}
                  onChange={(e) => setStatusInput(e.target.value as any)}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded border px-3 py-1.5 text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={requestSaveMember}
                className="rounded bg-slate-900 dark:bg-blue-600 text-white px-4 py-1.5 text-xs font-semibold"
              >
                Continue to Owner Verification
              </button>
            </div>
          </div>
        </div>
      )}

      <ReauthDialog
        open={Boolean(pendingReauth)}
        title={pendingReauth?.title || ''}
        description={pendingReauth?.description || ''}
        onCancel={() => setPendingReauth(null)}
        onVerified={async () => {
          if (pendingReauth) await pendingReauth.run();
          setPendingReauth(null);
        }}
      />
    </div>
  );
};
