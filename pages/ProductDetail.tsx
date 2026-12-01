import React, { useState, useEffect, useRef } from 'react';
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
  ChevronDown,
  Lock,
  Loader2,
  AlertCircle,
  BookOpen,
  Star,
  Eye,
  FileText,
  ShoppingCart,
  Zap,
  Share2,
  Check,
  Mail,
} from 'lucide-react';
import { Note, User } from '../types';
import { apiClient } from '../utils/apiClient';
import { BUILTIN_CATALOG_NOTES, getBuiltinNoteById, resolveCanonicalProductId } from '../utils/appScriptService';
import { getSafePreviewImages } from '../utils/sampleNotesPages';
import { claimFreeProductFirestore } from '../utils/firebaseStore';
import { auth } from '../utils/firebase';
import { applySeoMetadata, setStructuredDataJsonLd } from '../utils/seo';
import {
  addToCart,
  computePlanPrice,
  getPlanOptionsForNote,
  openCartDrawer,
  PlanTierId,
} from '../utils/cartStore';
import ReviewSystem from '../components/ReviewSystem';
import ProductCard from '../components/ProductCard';

interface ProductDetailProps {
  user: User | null;
}

type LowerTab = 'samples' | 'reviews' | 'faq';

const PRODUCT_FAQS = [
  {
    q: 'How will I receive the PDF after completing Razorpay payment?',
    a: 'Immediately after server-side Razorpay signature verification, your PDF study pack is dispatched automatically to your email address and unlocked inside your NotesBazaar Library.',
  },
  {
    q: 'Can I checkout without creating an account first?',
    a: 'Yes. On the Secure Checkout screen you can either sign in for lifetime dashboard syncing or enter your name and email as a guest for instant email delivery and a signed download link.',
  },
  {
    q: 'Are these PDFs readable on mobile phones, tablets, and laptops?',
    a: 'Yes. Every study pack is formatted in crisp vector-quality PDF compatible with Android, iOS, iPadOS, Windows, and macOS readers, and supports offline viewing once downloaded.',
  },
  {
    q: 'What if money is debited during UPI checkout but the browser closes?',
    a: 'Every payment is reconciled directly against Razorpay Orders API. Sign in to My Orders or reach out via Contact Support with your Payment ID to unlock your PDF immediately.',
  },
];

const ProductDetail: React.FC<ProductDetailProps> = ({ user }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tabsSectionRef = useRef<HTMLDivElement>(null);

  const [note, setNote] = useState<Note | null>(() => getBuiltinNoteById(id) || null);
  const [relatedNotes, setRelatedNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  // Plan selector state
  const [selectedPlan, setSelectedPlan] = useState<PlanTierId>('standard');

  // Lower tabs & FAQ state
  const [activeTab, setActiveTab] = useState<LowerTab>('samples');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Full-screen zoom modal
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

  // Feedback states
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canonicalId = resolveCanonicalProductId(id);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setActiveImageIdx(0);
    setSelectedPlan('standard');
    setDownloadMsg(null);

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

  const handleDownloadSamplePdf = async () => {
    if (!note) return;
    setDownloadingSample(true);
    setDownloadMsg(null);
    const res = await apiClient.downloadFreeSample(note.id, `${note.id}_Free_Sample_Preview.pdf`);
    setDownloadingSample(false);
    setDownloadMsg({
      type: res.success ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleAddToCart = () => {
    if (!note) return;
    const planOptions = getPlanOptionsForNote(note);
    const chosen = planOptions.find((p) => p.id === selectedPlan) || planOptions[0];
    const planPrice = computePlanPrice(note.price, selectedPlan);

    addToCart({
      productId: note.id,
      title: note.title,
      examType: String(note.examType),
      category: note.category,
      planId: selectedPlan,
      planLabel: chosen.label,
      basePrice: note.price,
      planPrice,
      originalPrice: note.originalPrice,
      thumbnail: previewImages[0] || '',
      pagesCount: note.pagesCount,
    });
    openCartDrawer();
  };

  const handleBuyNow = () => {
    if (!note) return;
    navigate('/checkout', {
      state: {
        productId: note.id,
        planId: note.price === 0 ? 'standard' : selectedPlan,
      },
    });
  };

  const handleClaimAndDownloadFree = async () => {
    if (!note || note.price !== 0) return;
    setDownloading(true);
    setDownloadMsg(null);
    try {
      // If user is signed in with Firebase Auth, record entitlement in Firestore Library too
      if (auth.currentUser) {
        await claimFreeProductFirestore(note).catch(() => {});
      }
      const res = await apiClient.downloadAuthorizedFile(
        note.id,
        undefined,
        note.fileName || `${note.id}.pdf`
      );
      setDownloadMsg({
        type: res.success ? 'success' : 'error',
        text: res.success
          ? 'Free study pack PDF download started! Saved for offline study.'
          : res.message || 'Unable to download free study pack right now.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadNow = async () => {
    if (!note) return;
    setDownloading(true);
    setDownloadMsg(null);
    const res = await apiClient.downloadAuthorizedFile(
      note.id,
      undefined,
      note.fileName || `${note.id}.pdf`
    );
    setDownloading(false);
    setDownloadMsg({
      type: res.success ? 'success' : 'error',
      text: res.success ? res.message : res.message || 'Unable to authorize download.',
    });
  };

  const handleShareProduct = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share && note) {
        await navigator.share({
          title: note.title,
          text: `${note.title} – Exam PDF Study Pack on NotesBazaar`,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fallback to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  if (loading && !note) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 h-[460px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          <div className="lg:col-span-6 h-[460px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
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
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-sm font-semibold"
        >
          <ArrowLeft size={16} /> Back to All Notes
        </Link>
      </div>
    );
  }

  const isFreeProduct = note.price === 0;
  const planOptions = getPlanOptionsForNote(note);
  const selectedPrice = isFreeProduct ? 0 : computePlanPrice(note.price, selectedPlan);
  const adjustedOriginal =
    !isFreeProduct && note.originalPrice && note.originalPrice > note.price
      ? selectedPlan === 'pro_bundle'
        ? note.originalPrice + 199
        : note.originalPrice
      : undefined;
  const hasOriginal = Boolean(adjustedOriginal && adjustedOriginal > selectedPrice);
  const discountPct = hasOriginal
    ? Math.round(((adjustedOriginal! - selectedPrice) / adjustedOriginal!) * 100)
    : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-9 w-full">
      {/* Breadcrumb (Screenshot 1 rhythm) */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-5 overflow-x-auto whitespace-nowrap no-scrollbar"
      >
        <Link to="/" className="hover:text-violet-700 dark:hover:text-violet-400 transition-colors">
          Home
        </Link>
        <ChevronRight size={13} className="text-slate-400 shrink-0" />
        <Link to="/shop" className="hover:text-violet-700 dark:hover:text-violet-400 transition-colors">
          Notes
        </Link>
        <ChevronRight size={13} className="text-slate-400 shrink-0" />
        <Link
          to={`/shop?exam=${encodeURIComponent(String(note.examType))}`}
          className="hover:text-violet-700 dark:hover:text-violet-400 transition-colors"
        >
          {note.examType}
        </Link>
        <ChevronRight size={13} className="text-slate-400 shrink-0" />
        <span className="text-slate-900 dark:text-slate-200 font-semibold truncate">{note.title}</span>
      </nav>

      {/* Main 2-Column Storefront Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
        {/* LEFT COLUMN: Cover Showcase + Dual Preview Buttons + Thumbnails */}
        <div className="lg:col-span-6 space-y-4 min-w-0">
          {/* Showcase Cover Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="relative aspect-[4/3] sm:aspect-[5/4] bg-slate-50 dark:bg-slate-950 overflow-hidden">
              <img
                src={previewImages[activeImageIdx] || previewImages[0]}
                alt={`${note.title} – Preview ${activeImageIdx + 1}`}
                onClick={() => {
                  setZoomScale(1);
                  setZoomOpen(true);
                }}
                className="w-full h-full object-contain p-3 sm:p-5 cursor-zoom-in transition-transform duration-300"
              />

              {/* Single crisp corner discount indicator */}
              {hasOriginal && discountPct >= 10 && (
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-violet-700 text-white text-xs font-extrabold tabular-nums shadow-sm">
                  {discountPct}% OFF
                </span>
              )}

              {previewImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveImageIdx((i) => (i - 1 + previewImages.length) % previewImages.length)}
                    aria-label="Previous sample page"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveImageIdx((i) => (i + 1) % previewImages.length)}
                    aria-label="Next sample page"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-white border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnail Strip */}
            {previewImages.length > 1 && (
              <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                {previewImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`relative w-16 h-14 sm:w-20 sm:h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                      idx === activeImageIdx
                        ? 'border-violet-700 ring-2 ring-violet-600/20'
                        : 'border-slate-200 dark:border-slate-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt={`Sample page ${idx + 1}`} className="w-full h-full object-cover object-top" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Screenshot 1-inspired Dual Preview Outline Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setZoomScale(1);
                setZoomOpen(true);
              }}
              className="py-3 px-4 rounded-xl bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800/70 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
            >
              <Eye size={16} />
              <span>Preview Sample</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSamplePdf}
              disabled={downloadingSample}
              className="py-3 px-4 rounded-xl bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-800/70 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs disabled:opacity-60"
            >
              {downloadingSample ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
              <span>{downloadingSample ? 'Preparing Sample...' : 'Free 2-Page Sample PDF'}</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Product Header + Contiguous Plan & Purchase Card + What's Inside */}
        <div className="lg:col-span-6 space-y-6 min-w-0">
          {/* Unboxed Metadata + Title + Description */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-violet-700 dark:text-violet-400">
              <span>
                {[note.examType, note.pagesCount, note.productType || 'Digital PDF'].filter(Boolean).join(' · ')}
              </span>
              {note.isBestseller && <span className="text-amber-600 dark:text-amber-400">· Featured Edition</span>}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white leading-tight tracking-tight">
              {note.title}
            </h1>

            <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {note.description}
            </p>

            {/* Authentic rating & delivery summary line (no fabricated counters) */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {note.reviewsCount > 0 && note.rating > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('reviews');
                    tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white cursor-pointer hover:text-violet-700"
                >
                  <Star size={14} className="text-amber-500 fill-amber-500" />
                  <span className="tabular-nums">{note.rating.toFixed(1)}</span>
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    ({note.reviewsCount} verified {note.reviewsCount === 1 ? 'review' : 'reviews'})
                  </span>
                </button>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Mail size={14} className="text-violet-700 dark:text-violet-400 shrink-0" />
                <span>Instant Email &amp; Library PDF Delivery</span>
              </span>
              {note.updatedLabel && (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                  <ShieldCheck size={14} className="shrink-0" />
                  <span>{note.updatedLabel}</span>
                </span>
              )}
            </div>
          </div>

          {/* Contiguous Pricing & Plan Selector Card (Screenshot 1 centerpiece) */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
            {/* Price Display */}
            <div>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                {isFreeProduct ? (
                  <>
                    <span className="text-3xl sm:text-[34px] font-extrabold font-heading text-emerald-700 dark:text-emerald-400 tracking-tight">
                      FREE
                    </span>
                    <span className="text-sm font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                      ₹0 · Instant Starter Pack
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-3xl sm:text-[34px] font-extrabold font-heading text-slate-900 dark:text-white tabular-nums tracking-tight">
                      ₹{selectedPrice}
                    </span>
                    {hasOriginal && (
                      <span className="text-base text-slate-400 line-through tabular-nums">₹{adjustedOriginal}</span>
                    )}
                    {discountPct >= 5 && (
                      <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        Save {discountPct}%
                      </span>
                    )}
                  </>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {isFreeProduct
                  ? 'Zero cost · No payment required · Authentic multi-page study PDF'
                  : 'Inclusive of all taxes · One-time payment · Instant email & dashboard access'}
              </p>
            </div>

            {/* SELECT YOUR PLAN Radio Cards */}
            {!isOwned && !isFreeProduct && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                  Select Your Plan
                </p>
                <div className="space-y-2.5" role="radiogroup" aria-label="Select study pack plan">
                  {planOptions.map((plan) => {
                    const isSelected = selectedPlan === plan.id;
                    const priceForPlan = computePlanPrice(note.price, plan.id);
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setSelectedPlan(plan.id)}
                        className={`w-full text-left p-3.5 sm:p-4 rounded-xl border-2 transition-all flex items-start justify-between gap-3 cursor-pointer ${
                          isSelected
                            ? 'border-violet-700 bg-violet-50/50 dark:bg-violet-950/25 shadow-2xs'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-violet-300 dark:hover:border-violet-800'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'border-violet-700 bg-white dark:bg-slate-900'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {isSelected && <span className="w-2 h-2 rounded-full bg-violet-700" />}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                              {plan.label}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                              {plan.subtitle}
                            </p>
                            {plan.badge && (
                              <span className="inline-block mt-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                {plan.badge}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                          ₹{priceForPlan}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Download Feedback */}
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

            {/* Primary & Secondary Action Stack */}
            {isFreeProduct ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleClaimAndDownloadFree}
                  disabled={downloading}
                  className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer shadow-md shadow-emerald-700/20"
                >
                  {downloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
                  <span>{downloading ? 'Preparing Free PDF...' : 'Download Free PDF Now (₹0)'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Mail size={15} /> Email Copy &amp; Receipt (₹0)
                </button>
              </div>
            ) : isOwned ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleDownloadNow}
                  disabled={downloading}
                  className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer shadow-sm"
                >
                  {downloading ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
                  <span>{downloading ? 'Authorizing PDF...' : 'Download Verified PDF'}</span>
                </button>
                <Link
                  to="/dashboard/library"
                  className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Open in My Library
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="w-full py-3.5 px-5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors shadow-md shadow-violet-700/20 cursor-pointer"
                >
                  <ShoppingCart size={18} />
                  <span>Add to Cart</span>
                </button>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="w-full py-3.5 px-5 rounded-xl bg-white dark:bg-slate-900 border-2 border-violet-700 dark:border-violet-500 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Zap size={18} />
                  <span>Buy Now · ₹{selectedPrice}</span>
                </button>
              </div>
            )}

            {/* Authentic File Pending Notice */}
            {note.fileStatus === 'file_pending' && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 rounded-xl p-3 leading-relaxed">
                <strong>Delivery Notice:</strong> The updated PDF edition for this study pack is currently being finalized. Download unlocks automatically in your Library once uploaded.
              </p>
            )}

            {/* Compact Security Guarantee Line */}
            <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                <span>{isFreeProduct ? 'Verified Free Study Pack' : 'Official Razorpay · UPI & Cards'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock size={14} className="text-violet-600 dark:text-violet-400 shrink-0" />
                <span>Protected Digital Delivery</span>
              </span>
            </div>
          </div>

          {/* What's Inside? Checklist (Screenshot 1 rhythm) */}
          {((note.keyTopics && note.keyTopics.length > 0) ||
            (note.examSuitability && note.examSuitability.length > 0)) && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 space-y-5">
              {note.keyTopics && note.keyTopics.length > 0 && (
                <div>
                  <h2 className="flex items-center gap-2 text-base sm:text-lg font-extrabold font-heading text-slate-900 dark:text-white mb-3.5">
                    <BookOpen size={18} className="text-violet-700 dark:text-violet-400" />
                    <span>What&apos;s Inside?</span>
                  </h2>
                  <ul className="space-y-2.5">
                    {note.keyTopics.map((topic, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                        <CheckCircle2
                          size={16}
                          className="text-violet-700 dark:text-violet-400 shrink-0 mt-0.5"
                        />
                        <span>
                          <span className="font-semibold text-slate-400 dark:text-slate-500 mr-1.5 tabular-nums">
                            {idx + 1}.
                          </span>
                          {topic}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {note.examSuitability && note.examSuitability.length > 0 && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Ideal For These Exams
                  </p>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
                    {note.examSuitability.join(' · ')}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tabbed Lower Section: Sample Pages | Reviews | FAQ (Screenshot 1 rhythm) */}
      <section
        ref={tabsSectionRef}
        id="nb-product-tabs"
        className="mt-10 sm:mt-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden"
      >
        {/* Tab Header Bar */}
        <div
          role="tablist"
          aria-label="Product details sections"
          className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800"
        >
          {[
            { id: 'samples' as LowerTab, label: 'Sample Pages', count: previewImages.length },
            { id: 'reviews' as LowerTab, label: 'Reviews', count: note.reviewsCount || 0 },
            { id: 'faq' as LowerTab, label: 'FAQ', count: PRODUCT_FAQS.length },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 px-3 text-xs sm:text-sm font-bold transition-colors relative flex items-center justify-center gap-1.5 cursor-pointer ${
                  active
                    ? 'text-violet-700 dark:text-violet-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      active ? 'text-violet-700 dark:text-violet-400' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    ({tab.count})
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-t-full bg-violet-700 dark:bg-violet-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="p-5 sm:p-7">
          {activeTab === 'samples' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base sm:text-lg font-bold font-heading text-slate-900 dark:text-white">
                    Inside Sample Pages Preview
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Tap any sample page below to inspect handwriting clarity, structure, and exam formatting at up to 300% zoom.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {previewImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveImageIdx(idx);
                      setZoomScale(1);
                      setZoomOpen(true);
                    }}
                    className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 aspect-[4/3] text-left cursor-pointer hover:border-violet-500 transition-colors"
                  >
                    <img
                      src={img}
                      alt={`${note.title} sample page ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-semibold backdrop-blur-xs">
                      <ZoomIn size={12} /> Page {idx + 1}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
            <ReviewSystem
              productId={note.id}
              user={user}
              onReviewStatsUpdate={(avg, count) =>
                setNote((prev) => (prev ? { ...prev, rating: avg, reviewsCount: count } : prev))
              }
            />
          )}

          {activeTab === 'faq' && (
            <div className="space-y-3 max-w-3xl">
              {PRODUCT_FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50/50 dark:bg-slate-950/50"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-4 font-semibold text-sm text-slate-900 dark:text-white cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        size={16}
                        className={`text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Share this product bar (Screenshot 1 footer detail) */}
      <div className="mt-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm font-bold text-slate-800 dark:text-slate-200">Share this product</span>
        <button
          type="button"
          onClick={handleShareProduct}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-violet-400 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-violet-700 dark:hover:text-violet-400 transition-colors cursor-pointer"
        >
          {copiedLink ? (
            <>
              <Check size={15} className="text-emerald-600" />
              <span className="text-emerald-700 dark:text-emerald-400">Link Copied</span>
            </>
          ) : (
            <>
              <Share2 size={15} />
              <span>Copy Study Pack Link</span>
            </>
          )}
        </button>
      </div>

      {/* Related Study Packs */}
      {relatedNotes.length > 0 && (
        <section className="mt-12 pt-10 border-t border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h2 className="text-xl sm:text-2xl font-extrabold font-heading text-slate-900 dark:text-white">
              More Exam Study Packs
            </h2>
            <Link to="/shop" className="text-sm font-semibold text-violet-700 dark:text-violet-400 hover:underline">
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
            <span className={`text-lg font-extrabold tabular-nums ${isFreeProduct ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
              {isFreeProduct ? 'FREE' : `₹${selectedPrice}`}
            </span>
            {hasOriginal && (
              <span className="text-xs text-slate-400 line-through tabular-nums">₹{adjustedOriginal}</span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {isFreeProduct ? 'Free Starter PDF · ₹0' : selectedPlan === 'pro_bundle' ? 'Notes + Practice Pack' : note.pagesCount || 'Instant PDF'}
          </p>
        </div>
        {isFreeProduct ? (
          <button
            type="button"
            onClick={handleClaimAndDownloadFree}
            disabled={downloading}
            className="px-5 min-h-[42px] rounded-xl bg-emerald-600 text-white font-bold text-sm shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <Download size={15} />
            <span>{downloading ? 'Loading...' : 'Download Free'}</span>
          </button>
        ) : isOwned ? (
          <button
            type="button"
            onClick={handleDownloadNow}
            disabled={downloading}
            className="px-5 min-h-[42px] rounded-xl bg-emerald-600 text-white font-bold text-sm shrink-0 cursor-pointer"
          >
            {downloading ? 'Loading...' : 'Download PDF'}
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAddToCart}
              aria-label="Add to Cart"
              className="w-[42px] h-[42px] rounded-xl border border-violet-700 text-violet-700 dark:text-violet-400 flex items-center justify-center cursor-pointer"
            >
              <ShoppingCart size={17} />
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              className="px-4 min-h-[42px] rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-sm shrink-0 cursor-pointer flex items-center gap-1.5"
            >
              <Zap size={15} />
              <span>Buy Now</span>
            </button>
          </div>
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
                type="button"
                onClick={() => setZoomScale((s) => Math.max(1, Number((s - 0.5).toFixed(1))))}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut size={16} />
              </button>
              <span className="text-xs font-mono w-12 text-center tabular-nums">{Math.round(zoomScale * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(3, Number((s + 0.5).toFixed(1))))}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn size={16} />
              </button>
              <button
                type="button"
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
    </div>
  );
};

export default ProductDetail;
