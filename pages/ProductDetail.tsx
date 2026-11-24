import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  Download,
  ZoomIn,
  ZoomOut,
  X,
  ChevronLeft,
  ChevronRight,
  Tag,
  Lock,
  Loader2,
  AlertCircle,
  BookOpen,
  Star,
  CreditCard,
  RefreshCw,
} from 'lucide-react';
import { Note, User } from '../types';
import { apiClient, triggerBrowserPdfDownload } from '../utils/apiClient';
import { BUILTIN_CATALOG_NOTES, getBuiltinNoteById, resolveCanonicalProductId } from '../utils/appScriptService';
import { getSafePreviewImages } from '../utils/sampleNotesPages';
import { applySeoMetadata, setStructuredDataJsonLd } from '../utils/seo';
import ReviewSystem from '../components/ReviewSystem';
import ProductCard from '../components/ProductCard';

declare global {
  interface Window {
    Razorpay?: any;
  }
}

interface ProductDetailProps {
  user: User | null;
}

const loadRazorpayScript = (): Promise<boolean> => {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.getElementById('nb-razorpay-checkout-js');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.id = 'nb-razorpay-checkout-js';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

const ProductDetail: React.FC<ProductDetailProps> = ({ user }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [note, setNote] = useState<Note | null>(() => getBuiltinNoteById(id) || null);
  const [relatedNotes, setRelatedNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  // Full-screen zoom modal
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    finalAmount: number;
  } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');

  // Payment & Download states
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutStage, setCheckoutStage] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string>('');
  const [demoModalOrder, setDemoModalOrder] = useState<{
    orderId: string;
    razorpayOrderId: string;
    amountInr: number;
    productTitle: string;
  } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canonicalId = resolveCanonicalProductId(id);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setActiveImageIdx(0);
    setAppliedCoupon(null);
    setCouponError('');
    setCheckoutError('');

    Promise.all([apiClient.getProduct(canonicalId || id || ''), apiClient.getProducts()])
      .then(([{ product }, allProducts]) => {
        if (!active) return;
        const resolved = product || getBuiltinNoteById(id) || null;
        setNote(resolved);
        const pool = allProducts.length > 0 ? allProducts : BUILTIN_CATALOG_NOTES;
        setRelatedNotes(pool.filter((p) => p.id !== resolved?.id).slice(0, 3));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, canonicalId]);

  useEffect(() => {
    if (!note) return;
    applySeoMetadata({
      title: `${note.title} – NotesBazaar`,
      description: note.description.slice(0, 155),
      canonicalPath: `/product/${note.id}`,
    });
    setStructuredDataJsonLd('nb-product-jsonld', {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: note.title,
      description: note.description,
      sku: note.id,
      brand: { '@type': 'Brand', name: 'NotesBazaar' },
      offers: {
        '@type': 'Offer',
        priceCurrency: note.currency || 'INR',
        price: note.price,
        availability: 'https://schema.org/InStock',
      },
    });
    return () => setStructuredDataJsonLd('nb-product-jsonld', null);
  }, [note]);

  const previewImages = note
    ? getSafePreviewImages(note.examType, note.previewImages, note.title || note.id)
    : [];

  const isOwned = Boolean(
    user &&
      note &&
      (user.purchasedNotes?.includes(note.id) ||
        user.purchasedNotes?.includes(resolveCanonicalProductId(note.id)) ||
        user.role === 'admin')
  );

  // Keyboard navigation in zoom modal
  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
      if (e.key === 'ArrowRight') setActiveImageIdx((i) => (i + 1) % previewImages.length);
      if (e.key === 'ArrowLeft') setActiveImageIdx((i) => (i - 1 + previewImages.length) % previewImages.length);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomOpen, previewImages.length]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note || !couponInput.trim()) return;
    setCouponLoading(true);
    setCouponError('');
    const res = await apiClient.validateCoupon(note.id, couponInput.trim());
    setCouponLoading(false);
    if (res.success && res.data?.valid) {
      setAppliedCoupon({
        code: res.data.code,
        discountAmount: res.data.discountAmount,
        finalAmount: res.data.finalAmount,
      });
    } else {
      setAppliedCoupon(null);
      setCouponError(res.message || 'Invalid or expired coupon code.');
    }
  };

  const handleVerifiedSuccess = useCallback(
    (verifyData: any) => {
      navigate('/thank-you', {
        state: {
          orderId: verifyData.orderId,
          paymentId: verifyData.paymentId,
          productId: verifyData.productId || note?.id,
          productTitle: verifyData.productTitle || note?.title,
          amount: verifyData.amountInr,
          paymentMethod: verifyData.paymentMethod || 'Razorpay',
          fileStatus: verifyData.fileStatus || note?.fileStatus || 'file_pending',
        },
      });
    },
    [navigate, note]
  );

  const handleBuyNow = async () => {
    if (!note) return;
    setCheckoutError('');

    if (!user) {
      navigate('/login', { state: { redirectTo: `/product/${note.id}` } });
      return;
    }

    setCheckoutBusy(true);
    setCheckoutStage('Creating verified order on server...');

    const orderRes = await apiClient.createOrder({
      productId: note.id,
      couponCode: appliedCoupon?.code,
    });

    if (!orderRes.success || !orderRes.data) {
      setCheckoutBusy(false);
      setCheckoutStage('');
      setCheckoutError(orderRes.message || 'Unable to initiate payment order. Please try again.');
      return;
    }

    const orderData = orderRes.data;

    // 1. Free 100% coupon order
    if (orderData.isFreeWithCoupon || orderData.amountInr === 0) {
      setCheckoutStage('Activating instant library access...');
      const verifyRes = await apiClient.verifyPayment({
        razorpay_order_id: orderData.razorpayOrderId,
        razorpay_payment_id: `pay_free_${Date.now()}`,
        razorpay_signature: 'free_coupon',
      });
      setCheckoutBusy(false);
      setCheckoutStage('');
      if (verifyRes.success && verifyRes.data) {
        handleVerifiedSuccess(verifyRes.data);
      } else {
        setCheckoutError(verifyRes.message || 'Could not activate coupon order.');
      }
      return;
    }

    // 2. Demo / Preview Test Mode (when server has no live Razorpay keys configured yet)
    if (orderData.mode === 'demo' || !orderData.keyId || orderData.keyId === 'rzp_test_demo_mode') {
      setCheckoutBusy(false);
      setCheckoutStage('');
      setDemoModalOrder({
        orderId: orderData.orderId,
        razorpayOrderId: orderData.razorpayOrderId,
        amountInr: orderData.amountInr,
        productTitle: orderData.productTitle,
      });
      return;
    }

    // 3. Official Razorpay Live / Test Checkout
    setCheckoutStage('Loading official Razorpay Checkout...');
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      setCheckoutBusy(false);
      setCheckoutStage('');
      setCheckoutError('Unable to load Razorpay Checkout script. Please check your internet connection and retry.');
      return;
    }

    try {
      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || 'INR',
        name: 'NotesBazaar',
        description: orderData.productTitle,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: user.displayName,
          email: user.email,
          contact: user.phone || '',
        },
        theme: { color: '#0B1F3A' },
        handler: async (response: any) => {
          setCheckoutBusy(true);
          setCheckoutStage('Verifying payment signature with server...');
          const verifyRes = await apiClient.verifyPayment({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
          setCheckoutBusy(false);
          setCheckoutStage('');
          if (verifyRes.success && verifyRes.data) {
            handleVerifiedSuccess(verifyRes.data);
          } else {
            setCheckoutError(
              verifyRes.message ||
                'Payment captured but verification delayed. Check My Orders or contact support with your Payment ID.'
            );
          }
        },
        modal: {
          ondismiss: () => {
            setCheckoutBusy(false);
            setCheckoutStage('');
          },
        },
      });

      rzp.on('payment.failed', (failResp: any) => {
        setCheckoutBusy(false);
        setCheckoutStage('');
        setCheckoutError(
          failResp?.error?.description || 'Payment failed or was cancelled. You can retry safely.'
        );
      });

      rzp.open();
    } catch (err: any) {
      setCheckoutBusy(false);
      setCheckoutStage('');
      setCheckoutError(err?.message || 'Could not open Razorpay Checkout.');
    }
  };

  const handleConfirmDemoCheckout = async () => {
    if (!demoModalOrder) return;
    setCheckoutBusy(true);
    setCheckoutStage('Verifying test order and unlocking library...');
    const verifyRes = await apiClient.verifyPayment({
      razorpay_order_id: demoModalOrder.razorpayOrderId,
      razorpay_payment_id: `pay_test_${Date.now()}`,
      razorpay_signature: 'test_mode_verified',
    });
    setCheckoutBusy(false);
    setCheckoutStage('');
    setDemoModalOrder(null);
    if (verifyRes.success && verifyRes.data) {
      handleVerifiedSuccess(verifyRes.data);
    } else {
      setCheckoutError(verifyRes.message || 'Test order verification failed.');
    }
  };

  const handleDownloadNow = async () => {
    if (!note) return;
    setDownloading(true);
    setDownloadMsg(null);
    const res = await apiClient.downloadProduct(note.id);
    setDownloading(false);
    if (res.success && res.data?.authorized) {
      triggerBrowserPdfDownload(res.data);
      setDownloadMsg({
        type: 'success',
        text: `Download started (${res.data.remainingDownloads} downloads remaining).`,
      });
    } else {
      setDownloadMsg({
        type: 'error',
        text: res.message || 'Unable to authorize download.',
      });
    }
  };

  if (loading && !note) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 h-[460px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          <div className="lg:col-span-5 h-[460px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!note) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <BookOpen size={44} className="mx-auto text-slate-300 dark:text-slate-600" />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Study Pack Not Found</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This product may have been archived or moved. Browse our active exam catalog instead.
        </p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold"
        >
          <ArrowLeft size={16} /> Back to All Notes
        </Link>
      </div>
    );
  }

  const finalPrice = appliedCoupon ? appliedCoupon.finalAmount : note.price;
  const hasOriginal = Boolean(note.originalPrice && note.originalPrice > finalPrice);
  const discountPct = hasOriginal
    ? Math.round(((note.originalPrice! - finalPrice) / note.originalPrice!) * 100)
    : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 w-full">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6 overflow-x-auto whitespace-nowrap">
        <Link to="/" className="hover:text-primary transition-colors">Home</Link>
        <span>/</span>
        <Link to="/shop" className="hover:text-primary transition-colors">All Notes</Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-slate-200 font-semibold truncate">{note.title}</span>
      </nav>

      {/* Main Responsive 2-Column Product Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* LEFT COLUMN: Sample Pages Gallery + Details + Reviews */}
        <div className="lg:col-span-7 space-y-8 min-w-0">
          {/* Interactive Sample Page Viewer */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="relative aspect-[4/3] sm:aspect-[16/11] bg-slate-100 dark:bg-slate-950 overflow-hidden group">
              <img
                src={previewImages[activeImageIdx] || previewImages[0]}
                alt={`${note.title} – Sample Page ${activeImageIdx + 1}`}
                onClick={() => {
                  setZoomScale(1);
                  setZoomOpen(true);
                }}
                className="w-full h-full object-contain p-2 sm:p-4 cursor-zoom-in transition-transform duration-300"
              />

              <button
                onClick={() => {
                  setZoomScale(1);
                  setZoomOpen(true);
                }}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-900 text-white text-xs font-semibold backdrop-blur-sm cursor-pointer"
              >
                <ZoomIn size={14} /> Zoom Preview
              </button>

              {previewImages.length > 1 && (
                <>
                  <button
                    onClick={() => setActiveImageIdx((i) => (i - 1 + previewImages.length) % previewImages.length)}
                    aria-label="Previous sample page"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    onClick={() => setActiveImageIdx((i) => (i + 1) % previewImages.length)}
                    aria-label="Next sample page"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnail Strip */}
            {previewImages.length > 1 && (
              <div className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 overflow-x-auto">
                {previewImages.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActiveImageIdx(idx)}
                    className={`relative w-16 h-16 sm:w-20 sm:h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                      idx === activeImageIdx
                        ? 'border-blue-600 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt={`Page ${idx + 1}`} className="w-full h-full object-cover object-top" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile Quick Title + Specs (Visible below gallery on < lg, hidden on desktop since right panel is alongside) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-7 space-y-6">
            <div>
              <h2 className="text-lg sm:text-xl font-bold font-heading text-slate-900 dark:text-white mb-2.5">
                About This Study Pack
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {note.description}
              </p>
            </div>

            {note.keyTopics && note.keyTopics.length > 0 && (
              <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-3.5">
                  Topics &amp; Chapters Covered
                </h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {note.keyTopics.map((topic, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                      <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {note.examSuitability && note.examSuitability.length > 0 && (
              <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-3">
                  Ideal For These Examinations
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                  {note.examSuitability.join(' · ')}
                </p>
              </div>
            )}
          </div>

          {/* Verified Reviews */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-7">
            <ReviewSystem
              productId={note.id}
              user={user}
              onReviewStatsUpdate={(avg, count) =>
                setNote((prev) => (prev ? { ...prev, rating: avg, reviewsCount: count } : prev))
              }
            />
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Contiguous Purchase Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5 min-w-0">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
            {/* Unboxed Metadata Kicker */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>
                {[note.examType, note.pagesCount, note.productType || 'Digital PDF'].filter(Boolean).join(' · ')}
              </span>
              {note.reviewsCount > 0 && note.rating > 0 && (
                <span className="inline-flex items-center gap-1 text-slate-800 dark:text-slate-200 tabular-nums">
                  <Star size={13} className="text-amber-500 fill-amber-500" />
                  {note.rating.toFixed(1)} ({note.reviewsCount})
                </span>
              )}
            </div>

            <div>
              <h1 className="text-2xl sm:text-[26px] font-extrabold font-heading text-slate-900 dark:text-white leading-tight">
                {note.title}
              </h1>
              {note.updatedLabel && (
                <p className="text-xs sm:text-sm font-medium text-blue-700 dark:text-blue-400 mt-1.5">
                  {note.updatedLabel}
                </p>
              )}
            </div>

            {/* Pricing Block */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  ₹{finalPrice}
                </span>
                {hasOriginal && (
                  <span className="text-base text-slate-400 line-through tabular-nums">₹{note.originalPrice}</span>
                )}
                {discountPct >= 5 && (
                  <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    Save {discountPct}%
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                One-time payment · Instant digital library access · Up to {note.downloadLimit || 5} secure downloads
              </p>
            </div>

            {/* Coupon Code Input (only if not already owned) */}
            {!isOwned && (
              <div className="space-y-2">
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <div className="relative flex-grow">
                    <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Have a coupon code?"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={couponLoading || !couponInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {couponLoading ? '...' : 'Apply'}
                  </button>
                </form>
                {appliedCoupon && (
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>
                      Coupon {appliedCoupon.code} applied (-₹{appliedCoupon.discountAmount})
                    </span>
                    <button
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                      }}
                      className="underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {couponError && <p className="text-xs font-semibold text-red-600 dark:text-red-400">{couponError}</p>}
              </div>
            )}

            {/* Status Alerts */}
            {checkoutError && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            {downloadMsg && (
              <div
                className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2 ${
                  downloadMsg.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300'
                }`}
              >
                {downloadMsg.type === 'success' ? (
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                )}
                <span>{downloadMsg.text}</span>
              </div>
            )}

            {/* Primary Action CTA */}
            {isOwned ? (
              <div className="space-y-2.5">
                <button
                  onClick={handleDownloadNow}
                  disabled={downloading}
                  className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {downloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
                  {downloading ? 'Authorizing PDF...' : 'Download Verified PDF'}
                </button>
                <Link
                  to="/dashboard/library"
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Open in My Library
                </Link>
              </div>
            ) : (
              <button
                onClick={handleBuyNow}
                disabled={checkoutBusy}
                className="w-full py-3.5 px-5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors shadow-md disabled:opacity-60 cursor-pointer"
              >
                {checkoutBusy ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>{checkoutStage || 'Processing...'}</span>
                  </>
                ) : (
                  <>
                    <CreditCard size={18} />
                    <span>{user ? `Buy Now · ₹${finalPrice}` : `Sign In to Buy · ₹${finalPrice}`}</span>
                  </>
                )}
              </button>
            )}

            {/* Authentic File Availability Note when PDF is pending admin upload */}
            {note.fileStatus === 'file_pending' && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 rounded-xl p-3 leading-relaxed">
                <strong>Admin Upload Notice:</strong> Digital entitlement activates immediately upon purchase; the
                final PDF file is currently marked <em>file_pending</em> until uploaded via Admin Panel.
              </p>
            )}

            {/* Trust Guarantees */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Official Razorpay payment verification (UPI, Cards, NetBanking)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Lock size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Private Google Drive storage &amp; entitlement-protected downloads</span>
              </div>
              <div className="flex items-center gap-2.5">
                <RefreshCw size={16} className="text-slate-500 shrink-0" />
                <span>Automatic order reconciliation if UPI redirect is interrupted</span>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Related Study Packs */}
      {relatedNotes.length > 0 && (
        <section className="mt-14 pt-10 border-t border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h2 className="text-xl sm:text-2xl font-extrabold font-heading text-slate-900 dark:text-white">
              More Exam Study Packs
            </h2>
            <Link to="/shop" className="text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline">
              Browse All
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedNotes.map((item) => (
              <ProductCard
                key={item.id}
                note={item}
                owned={Boolean(user?.purchasedNotes?.includes(item.id))}
              />
            ))}
          </div>
        </section>
      )}

      {/* Compact Mobile Sticky Buy Bar (sits cleanly above mobile bottom nav, ≤ 64px) */}
      <div className="md:hidden fixed bottom-[60px] left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">₹{finalPrice}</span>
            {hasOriginal && (
              <span className="text-xs text-slate-400 line-through tabular-nums">₹{note.originalPrice}</span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{note.pagesCount || 'Instant PDF'}</p>
        </div>
        {isOwned ? (
          <button
            onClick={handleDownloadNow}
            disabled={downloading}
            className="px-5 min-h-[42px] rounded-xl bg-emerald-600 text-white font-bold text-sm shrink-0 cursor-pointer"
          >
            {downloading ? 'Loading...' : 'Download PDF'}
          </button>
        ) : (
          <button
            onClick={handleBuyNow}
            disabled={checkoutBusy}
            className="px-5 min-h-[42px] rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-sm shrink-0 cursor-pointer"
          >
            {checkoutBusy ? 'Processing...' : user ? `Buy Now · ₹${finalPrice}` : 'Sign In & Buy'}
          </button>
        )}
      </div>

      {/* Full-Screen Zoom Modal */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/92 backdrop-blur-sm flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Sample page zoom viewer"
        >
          <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 text-white">
            <span className="text-xs sm:text-sm font-semibold">
              Sample Page {activeImageIdx + 1} of {previewImages.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setZoomScale((s) => Math.max(1, Number((s - 0.5).toFixed(1))))}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut size={16} />
              </button>
              <span className="text-xs font-mono w-12 text-center tabular-nums">{Math.round(zoomScale * 100)}%</span>
              <button
                onClick={() => setZoomScale((s) => Math.min(3, Number((s + 0.5).toFixed(1))))}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn size={16} />
              </button>
              <button
                onClick={() => setZoomOpen(false)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-red-600 ml-2 cursor-pointer"
                aria-label="Close zoom preview"
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <div className="flex-grow overflow-auto flex items-center justify-center p-4">
            <img
              src={previewImages[activeImageIdx]}
              alt="Zoomed note preview"
              style={{ transform: `scale(${zoomScale})`, transformOrigin: 'center center' }}
              className="max-h-[82vh] max-w-full rounded-lg transition-transform duration-200"
            />
          </div>
        </div>
      )}

      {/* Controlled Test / Preview Checkout Modal (explicitly labeled, only when live Razorpay keys are not set) */}
      {demoModalOrder && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Razorpay Test Preview Mode
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  Complete Test Checkout
                </h3>
              </div>
              <button
                onClick={() => setDemoModalOrder(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Product</span>
                <span className="font-semibold text-slate-900 dark:text-white text-right">{demoModalOrder.productTitle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Order ID</span>
                <span className="font-mono text-xs text-slate-700 dark:text-slate-300">{demoModalOrder.orderId}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Amount</span>
                <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">₹{demoModalOrder.amountInr}</span>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Live Razorpay keys (<code className="font-mono">RAZORPAY_KEY_ID</code> /{' '}
              <code className="font-mono">RAZORPAY_KEY_SECRET</code>) are not configured on this server yet.
              Confirming below simulates a verified test order so you can test the complete library &amp; download flow end-to-end.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => setDemoModalOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDemoCheckout}
                disabled={checkoutBusy}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
              >
                {checkoutBusy ? 'Verifying...' : 'Confirm Test Order'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductDetail;
