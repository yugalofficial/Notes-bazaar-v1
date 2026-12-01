import React, { useState, useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Download, BookOpen, ArrowRight, Loader2, AlertCircle, ShieldCheck, Mail } from 'lucide-react';
import confetti from 'canvas-confetti';
import { apiClient } from '../utils/apiClient';
import { getBuiltinNoteById } from '../utils/appScriptService';

interface ThankYouState {
  orderId?: string;
  paymentId?: string;
  productId?: string;
  productTitle?: string;
  amount?: number;
  paymentMethod?: string;
  fileStatus?: 'ready' | 'file_pending';
  customerEmail?: string;
  emailDispatched?: boolean;
  emailDeliveryMode?: string;
  guestDownloadToken?: string;
}

const ThankYou: React.FC = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const routeState = (location.state as ThankYouState | null) || {};

  // Support BOTH in-app checkout navigation state AND direct email download links (?orderId=...&productId=...&dlToken=...)
  const orderId = routeState.orderId || searchParams.get('orderId') || undefined;
  const productId = routeState.productId || searchParams.get('productId') || undefined;
  const guestDownloadToken = routeState.guestDownloadToken || searchParams.get('dlToken') || undefined;
  const fallbackNote = productId ? getBuiltinNoteById(productId) : undefined;
  const productTitle = routeState.productTitle || fallbackNote?.title || undefined;
  const paymentId = routeState.paymentId;
  const amount = routeState.amount;
  const customerEmail = routeState.customerEmail;
  const emailDispatched = routeState.emailDispatched;
  const emailDeliveryMode = routeState.emailDeliveryMode;

  const [downloading, setDownloading] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    try {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.65 } });
    } catch {}
  }, []);

  const handleAuthorizedDownload = async () => {
    if (!productId) return;
    setDownloading(true);
    setDownloadFeedback(null);
    const res = await apiClient.downloadAuthorizedFile(
      productId,
      guestDownloadToken,
      fallbackNote?.fileName || `${productId}.pdf`
    );
    setDownloading(false);
    if (res.success) {
      setDownloadFeedback({
        type: 'success',
        text: res.message || 'Verified PDF download started.',
      });
    } else {
      setDownloadFeedback({
        type: 'error',
        text: res.message || 'Unable to download PDF right now. Access it anytime inside My Library.',
      });
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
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
            Your digital study pack is verified and ready for immediate download.
          </p>
        </div>

        {/* Email Delivery Confirmation Banner */}
        {customerEmail && (
          <div className="p-4 rounded-xl bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800/60 text-left flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-violet-700 text-white flex items-center justify-center shrink-0 mt-0.5">
              <Mail size={17} />
            </div>
            <div className="min-w-0 text-xs sm:text-sm space-y-0.5">
              <p className="font-bold text-slate-900 dark:text-white">
                {emailDispatched ? 'PDF & Receipt Sent to Your Email' : 'Delivery Email Recorded'}
              </p>
              <p className="text-slate-600 dark:text-slate-300 break-all">
                Recipient: <span className="font-mono font-semibold text-violet-700 dark:text-violet-300">{customerEmail}</span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {emailDeliveryMode === 'pdf_attachment'
                  ? 'Your study pack PDF was attached directly to your confirmation email along with a secure 72-hour backup link.'
                  : 'Check your inbox (and spam/promotions folder) for your order receipt and instant one-click download link.'}
              </p>
            </div>
          </div>
        )}

        <div className="bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 text-left space-y-2.5 text-sm">
          {productTitle && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Study Pack</span>
              <span className="font-bold text-slate-900 dark:text-white text-right">{productTitle}</span>
            </div>
          )}
          {orderId && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Order ID</span>
              <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">{orderId}</span>
            </div>
          )}
          {paymentId && (
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Payment Reference</span>
              <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">{paymentId}</span>
            </div>
          )}
          {amount !== undefined && (
            <div className="flex justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Amount Paid</span>
              <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">₹{amount}</span>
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
          {productId && (
            <button
              type="button"
              onClick={handleAuthorizedDownload}
              disabled={downloading}
              className="flex-1 py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer shadow-sm"
            >
              {downloading ? <Loader2 size={17} className="animate-spin" /> : <Download size={17} />}
              <span>{downloading ? 'Authorizing PDF...' : 'Download Verified PDF'}</span>
            </button>
          )}
          <Link
            to="/dashboard/library"
            className="flex-1 py-3.5 px-5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <BookOpen size={17} /> Open My Library
          </Link>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600" /> Server-verified Razorpay transaction &amp; audit logged
          </span>
          <Link to="/shop" className="font-semibold text-violet-700 dark:text-violet-400 inline-flex items-center gap-1 hover:underline">
            Explore More Notes <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ThankYou;
