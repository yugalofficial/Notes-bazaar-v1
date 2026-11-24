import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Mail, Lock, AlertCircle, Loader2, ArrowRight, Clock } from 'lucide-react';
import { User } from '../types';
import { apiClient } from '../utils/apiClient';
import { checkAdminLockout, recordFailedAdminAttempt, resetAdminLockout } from '../utils/security';
import { NotesBazaarLogo } from '../components/NotesBazaarLogo';

interface AdminLoginProps {
  user: User | null;
}

const AdminLogin: React.FC<AdminLoginProps> = ({ user }) => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    const syncLockout = () => {
      const status = checkAdminLockout();
      setLockoutSeconds(status.locked ? status.remainingSeconds : 0);
    };
    syncLockout();
    const id = setInterval(syncLockout, 1000);
    return () => clearInterval(id);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const lock = checkAdminLockout();
    if (lock.locked) {
      setLockoutSeconds(lock.remainingSeconds);
      setError(`Too many failed admin attempts. Locked for ${lock.remainingSeconds}s.`);
      return;
    }

    setLoading(true);
    const res = await apiClient.login({
      email: email.trim(),
      password,
      requireAdmin: true,
    });
    setLoading(false);

    if (res.success && res.data?.user?.role === 'admin') {
      resetAdminLockout();
      navigate('/admin', { replace: true });
    } else {
      const attempt = recordFailedAdminAttempt();
      if (attempt.locked) {
        setLockoutSeconds(attempt.remainingSeconds);
        setError(`Too many failed attempts. Admin login temporarily locked for ${attempt.remainingSeconds} seconds.`);
      } else {
        setError(res.message || 'Invalid administrator credentials.');
      }
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-12 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <NotesBazaarLogo variant="seal" size={54} />
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            <ShieldCheck size={14} /> Protected Administrator Portal
          </div>
          <h1 className="text-2xl font-extrabold font-heading text-slate-900 dark:text-white">
            Admin Console Sign In
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Role-verified login with server-side session token and immutable audit logging.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {lockoutSeconds > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2 font-semibold tabular-nums">
            <Clock size={15} /> Security cooldown active: {lockoutSeconds}s remaining
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Admin Email
            </label>
            <div className="relative">
              <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                disabled={lockoutSeconds > 0}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@notesbazaar.co"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Admin Password
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                disabled={lockoutSeconds > 0}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || lockoutSeconds > 0}
            className="w-full py-3 rounded-xl bg-[#0B1F3A] hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 size={17} className="animate-spin" /> : <ArrowRight size={17} />}
            {loading ? 'Verifying Role...' : 'Sign In to Admin Console'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          Looking for your student notes?{' '}
          <Link to="/login" className="font-bold text-blue-700 dark:text-blue-400 hover:underline">
            Student Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
