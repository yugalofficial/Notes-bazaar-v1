import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Download, BookOpen, ArrowRight, Loader2, AlertCircle, ShieldCheck } from 'lucide-react';
import confetti from 'canvas-confetti';
import { apiClient, triggerBrowserPdfDownload } from '../utils/apiClient';

interface ThankYouState {
  orderId?: string;
  paymentId?: string;
  productId?: string;
  productTitle?: string;
  amount?: number;
  paymentMethod?: string;
  fileStatus?: 'ready' | 'file_pending';
}

const ThankYou: React.FC = () => {
  const location = useLocation();
  const state = (location.state as ThankYouState | null) || {};
  const [downloading, setDownloading] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    try {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.65 } });
    } catch {}
  }, []);

  const handleAuthorizedDownload = async () => {
    if (!state.productId) return;
    setDownloading(true);
    setDownloadFeedback(null);
    const res = await apiClient.downloadProduct(state.productId);
    setDownloading(false);
    if (res.success && res.data?.authorized) {
      triggerBrowserPdfDownload(res.data);
      setDownloadFeedback({
        type: 'success',
        text: `PDF download started (${res.data.remainingDownloads} downloads remaining).`,
      });
    } else {
      setDownloadFeedback({
        type: 'error',
        text: res.message || 'Unable to download PDF right now. Access it anytime inside My Library.',
      });
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
          <CheckCircle2 size={36} />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
            Payment Verified on Server
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white">
            Thank You for Your Order!
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Your digital entitlement is now active inside your NotesBazaar Library.
          </p>
        </div>

        <div className="bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 text-left space-y-2.5 text-sm">
          {state.productTitle && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Study Pack</span>
              <span className="font-bold text-slate-900 dark:text-white text-right">{state.productTitle}</span>
            </div>
          )}
          {state.orderId && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Order ID</span>
              <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">{state.orderId}</span>
            </div>
          )}
          {state.paymentId && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Payment Reference</span>
              <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">{state.paymentId}</span>
            </div>
          )}
          {state.amount !== undefined && (
            <div className="flex justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Amount Paid</span>
              <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">₹{state.amount}</span>
            </div>
          )}
        </div>

        {downloadFeedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs sm:text-sm text-left flex items-start gap-2 ${
              downloadFeedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300'
            }`}
          >
            {downloadFeedback.type === 'success' ? (
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
            )}
            <span>{downloadFeedback.text}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          {state.productId && (
            <button
              onClick={handleAuthorizedDownload}
              disabled={downloading}
              className="flex-1 py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {downloading ? <Loader2 size={17} className="animate-spin" /> : <Download size={17} />}
              {downloading ? 'Authorizing PDF...' : 'Download Verified PDF'}
            </button>
          )}
          <Link
            to="/dashboard/library"
            className="flex-1 py-3 px-5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <BookOpen size={17} /> Open My Library
          </Link>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600" /> Confirmation &amp; access details recorded in My Orders
          </span>
          <Link to="/shop" className="font-semibold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1 hover:underline">
            Explore More Notes <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ThankYou;
