import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  MailCheck,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ArrowRight,
  KeyRound,
} from 'lucide-react';
import { apiClient } from '../utils/apiClient';
import { NotesBazaarLogo } from '../components/NotesBazaarLogo';
import { User } from '../types';

interface VerifyEmailProps {
  user: User | null;
}

interface VerifyLocationState {
  email?: string;
  verificationCode?: string;
  verificationToken?: string;
  verificationUrl?: string;
  justRegistered?: boolean;
}

const VerifyEmail: React.FC<VerifyEmailProps> = ({ user }) => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const navState = (location.state as VerifyLocationState | null) || {};

  const tokenFromUrl = searchParams.get('token') || '';
  const [email, setEmail] = useState(navState.email || user?.email || '');
  const [code, setCode] = useState(navState.verificationCode || '');
  const [previewCode, setPreviewCode] = useState(navState.verificationCode || '');
  const [previewToken, setPreviewToken] = useState(navState.verificationToken || '');

  const [verifying, setVerifying] = useState(Boolean(tokenFromUrl));
  const [resending, setResending] = useState(false);
  const [verified, setVerified] = useState(Boolean(user?.emailVerified));
  const [error, setError] = useState('');
  const [info, setInfo] = useState(
    navState.justRegistered
      ? 'Your account is created! Verify your email below to unlock full account security and receipts.'
      : ''
  );

  const attemptedUrlTokenRef = useRef(false);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
    if (user?.emailVerified) {
      setVerified(true);
    }
  }, [user, email]);

  useEffect(() => {
    if (!tokenFromUrl || attemptedUrlTokenRef.current) return;
    attemptedUrlTokenRef.current = true;
    setVerifying(true);
    setError('');
    apiClient.verifyEmail({ verificationToken: tokenFromUrl }).then((res) => {
      setVerifying(false);
      if (res.success && res.data?.verified) {
        setVerified(true);
        setInfo('Your email address has been verified successfully.');
      } else {
        setError(res.message || 'This verification link is invalid or has expired.');
      }
    });
  }, [tokenFromUrl]);

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleanCode = code.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter the email address associated with your account.');
      return;
    }
    if (cleanCode.length < 4) {
      setError('Please enter your 6-character verification code.');
      return;
    }
    setVerifying(true);
    const res = await apiClient.verifyEmail({ email: cleanEmail, code: cleanCode });
    setVerifying(false);
    if (res.success && res.data?.verified) {
      setVerified(true);
      setInfo('Your email address is now verified!');
    } else {
      setError(res.message || 'Verification code is invalid or expired.');
    }
  };

  const handleInstantTokenVerify = async () => {
    if (!previewToken) return;
    setError('');
    setInfo('');
    setVerifying(true);
    const res = await apiClient.verifyEmail({ verificationToken: previewToken });
    setVerifying(false);
    if (res.success && res.data?.verified) {
      setVerified(true);
      setInfo('Email address verified successfully!');
    } else {
      setError(res.message || 'Verification token expired. Request a new code below.');
    }
  };

  const handleResend = async () => {
    setError('');
    setInfo('');
    const targetEmail = email.trim().toLowerCase() || user?.email || '';
    if (!targetEmail) {
      setError('Enter your email address first to receive a fresh verification code.');
      return;
    }
    setResending(true);
    const res = await apiClient.resendVerification(targetEmail);
    setResending(false);
    if (res.success) {
      if (res.data?.alreadyVerified) {
        setVerified(true);
        setInfo('This email address is already verified.');
      } else {
        if (res.data?.verificationCode) {
          setPreviewCode(res.data.verificationCode);
          setCode(res.data.verificationCode);
        }
        if (res.data?.verificationToken) {
          setPreviewToken(res.data.verificationToken);
        }
        setInfo(res.message || 'A fresh verification code has been issued.');
      }
    } else {
      setError(res.message || 'Unable to resend verification code right now.');
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xl shadow-slate-900/5 p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <NotesBazaarLogo variant="seal" size={56} />
          </div>
          <h1 className="text-2xl font-extrabold font-heading text-slate-900 dark:text-white">
            {verified ? 'Email Verified' : 'Verify Your Email'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {verified
              ? 'Your NotesBazaar account is verified and ready for secure downloads and receipts.'
              : 'Confirm your email address using the 6-character code or verification link.'}
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            <span>{info}</span>
          </div>
        )}

        {verifying && tokenFromUrl ? (
          <div className="py-8 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
            <Loader2 size={28} className="animate-spin text-blue-600" />
            <p className="text-sm font-semibold">Validating your verification link...</p>
          </div>
        ) : verified ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 flex items-center gap-3">
              <MailCheck size={24} className="text-emerald-600 shrink-0" />
              <div className="text-xs sm:text-sm">
                <p className="font-bold text-slate-900 dark:text-white">{email || user?.email || 'Verified Account'}</p>
                <p className="text-emerald-700 dark:text-emerald-400">Email verification complete</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(user ? '/dashboard' : '/login', { replace: true })}
              className="w-full py-3 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>{user ? 'Continue to My Dashboard' : 'Sign In to Your Account'}</span>
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {previewCode && (
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                    Verification Code Issued
                  </span>
                  <span className="font-mono text-base font-extrabold tracking-widest text-slate-900 dark:text-white bg-white dark:bg-slate-900 px-2.5 py-0.5 rounded-lg border border-blue-200 dark:border-blue-800">
                    {previewCode}
                  </span>
                </div>
                {previewToken && (
                  <button
                    type="button"
                    onClick={handleInstantTokenVerify}
                    disabled={verifying}
                    className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {verifying ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                    Verify Email Instantly
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Account Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  6-Character Verification Code
                </label>
                <div className="relative">
                  <KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. A1B2C3"
                    maxLength={12}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono tracking-widest uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={verifying}
                className="w-full py-3 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {verifying ? <Loader2 size={16} className="animate-spin" /> : <MailCheck size={16} />}
                {verifying ? 'Verifying...' : 'Confirm Verification Code'}
              </button>
            </form>

            <div className="flex items-center justify-between pt-2 text-xs">
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={13} className={resending ? 'animate-spin' : ''} />
                {resending ? 'Sending...' : 'Resend verification code'}
              </button>
              {user && (
                <Link to="/dashboard" className="font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                  Skip for now →
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VerifyEmail;
