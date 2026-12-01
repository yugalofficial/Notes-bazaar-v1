import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Mail, Lock, AlertCircle, Loader2, ArrowRight, Clock } from 'lucide-react';
import { User } from '../types';
import { apiClient, setCachedUser } from '../utils/apiClient';
import { signInWithGoogleFirebase, signOutFirebase } from '../utils/firebaseStore';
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
  const [googleLoading, setGoogleLoading] = useState(false);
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

  const handleGoogleAdminSignIn = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const { user: signedInUser } = await signInWithGoogleFirebase();
      if (signedInUser.role !== 'admin') {
        await signOutFirebase().catch(() => {});
        setCachedUser(null);
        setError(`Access denied: "${signedInUser.email}" is not registered as a NotesBazaar administrator.`);
        return;
      }
      resetAdminLockout();
      setCachedUser(signedInUser);
      navigate('/admin', { replace: true });
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in was cancelled before completing.');
      } else if (code === 'auth/unauthorized-domain') {
        setError('Add this domain in Firebase Console -> Authentication -> Settings -> Authorized domains to enable Google Admin sign-in.');
      } else {
        setError(err?.message || 'Google administrator sign-in failed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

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
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-400">
            <ShieldCheck size={14} /> Private Administrator Console
          </div>
          <h1 className="text-2xl font-extrabold font-heading text-slate-900 dark:text-white">
            Admin Sign In
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Authorized founder &amp; administrator access verified via Firebase Auth and Firestore security rules.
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

        <button
          type="button"
          onClick={handleGoogleAdminSignIn}
          disabled={googleLoading || loading}
          className="w-full py-3.5 px-4 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-sm flex items-center justify-center gap-3 transition-all shadow-md disabled:opacity-60 cursor-pointer"
        >
          {googleLoading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <svg className="w-5 h-5 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
              <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
              <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z" />
              <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
            </svg>
          )}
          <span>{googleLoading ? 'Verifying Admin Role...' : 'Sign in with Google (Firebase Admin)'}</span>
        </button>

        <div className="relative flex items-center justify-center">
          <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
          <span className="bg-white dark:bg-slate-900 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap">
            Server Credentials Fallback
          </span>
          <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
        </div>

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
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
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
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || googleLoading || lockoutSeconds > 0}
            className="w-full py-3 rounded-xl bg-[#0B1F3A] hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 size={17} className="animate-spin" /> : <ArrowRight size={17} />}
            {loading ? 'Verifying Role...' : 'Sign In with Password'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          Return to storefront{' '}
          <Link to="/" className="font-bold text-violet-700 dark:text-violet-400 hover:underline">
            NotesBazaar Home
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
