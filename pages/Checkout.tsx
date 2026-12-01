import React, { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  User as UserIcon,
  Mail,
  Tag,
  ChevronDown,
  ChevronUp,
  Gift,
  Heart,
  ShieldCheck,
  Lock,
  Clock,
  Zap,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Note, User } from '../types';
import { apiClient } from '../utils/apiClient';
import { getBuiltinNoteById, resolveCanonicalProductId } from '../utils/appScriptService';
import {
  clearCart,
  computePlanPrice,
  getCartItems,
  getPlanOptionsForNote,
  PlanTierId,
} from '../utils/cartStore';
import { getSafePreviewImages } from '../utils/sampleNotesPages';
import { applySeoMetadata } from '../utils/seo';

declare global {
  interface Window {
    Razorpay?: any;
  }
}

interface CheckoutProps {
  user: User | null;
}

interface CheckoutRouteState {
  productId?: string;
  planId?: PlanTierId;
  couponCode?: string;
  fromCart?: boolean;
}

const TIP_PRESETS = [10, 25, 50];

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

const Checkout: React.FC<CheckoutProps> = ({ user }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const state = (location.state as CheckoutRouteState | null) || {};

  const cartItems = getCartItems();
  const resolvedProductId = resolveCanonicalProductId(
    state.productId || searchParams.get('productId') || cartItems[0]?.productId || 'NB-STATIC-GK-2026'
  );
  const initialPlan: PlanTierId =
    state.planId || (searchParams.get('plan') === 'pro_bundle' ? 'pro_bundle' : cartItems[0]?.planId || 'standard');

  const [note, setNote] = useState<Note | null>(() => getBuiltinNoteById(resolvedProductId) || null);
  const [planId, setPlanId] = useState<PlanTierId>(initialPlan);
  const [loadingProduct, setLoadingProduct] = useState(true);

  // Customer info (supports both Signed-In and Guest Instant Email Delivery)
  const [fullName, setFullName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');

  // Collapsible discount code accordion
  const [couponOpen, setCouponOpen] = useState(Boolean(state.couponCode));
  const [couponInput, setCouponInput] = useState(state.couponCode || '');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
    finalAmount: number;
  } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponErr, setCouponErr] = useState('');

  // Optional Add a Tip module (inspired by Screenshot 2)
  const [tipEnabled, setTipEnabled] = useState(false);
  const [selectedTipPreset, setSelectedTipPreset] = useState<number | 'custom'>(25);
  const [customTipText, setCustomTipText] = useState('');

  // Payment processing state
  const [busy, setBusy] = useState(false);
  const [stageText, setStageText] = useState('');
  const [errorText, setErrorText] = useState('');
  const [gatewayNotConfigured, setGatewayNotConfigured] = useState(false);

  useEffect(() => {
    applySeoMetadata({
      title: 'Secure Checkout – NotesBazaar',
      description: 'Complete your NotesBazaar study pack purchase securely via Razorpay with instant email PDF delivery.',
      canonicalPath: '/checkout',
      noIndex: true,
    });
  }, []);

  useEffect(() => {
    if (user) {
      if (!fullName) setFullName(user.displayName || '');
      if (!email) setEmail(user.email || '');
    }
  }, [user, fullName, email]);

  useEffect(() => {
    let active = true;
    setLoadingProduct(true);
    apiClient
      .getProduct(resolvedProductId)
      .then(({ product }) => {
        if (active) setNote(product || getBuiltinNoteById(resolvedProductId) || null);
      })
      .finally(() => {
        if (active) setLoadingProduct(false);
      });
    return () => {
      active = false;
    };
  }, [resolvedProductId]);

  const isFreeProduct = note?.price === 0;
  const planOptions = note ? getPlanOptionsForNote(note) : [];
  const selectedPlanObj = planOptions.find((p) => p.id === planId) || planOptions[0];
  const basePlanPrice = note ? (isFreeProduct ? 0 : computePlanPrice(note.price, planId)) : 0;
  const discountAmount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const tipAmount =
    !isFreeProduct && tipEnabled
      ? selectedTipPreset === 'custom'
        ? Math.max(0, Math.min(5000, Math.round(Number(customTipText || 0))))
        : selectedTipPreset
      : 0;
  const grandTotal = Math.max(0, basePlanPrice - discountAmount + tipAmount);

  const previewImg = note
    ? getSafePreviewImages(note.examType, note.previewImages, note.title || note.id)[0]
    : '';

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note || !couponInput.trim()) return;
    setCouponBusy(true);
    setCouponErr('');
    const res = await apiClient.validateCoupon(note.id, couponInput.trim(), planId);
    setCouponBusy(false);
    if (res.success && res.data?.valid) {
      setAppliedCoupon({
        code: res.data.code,
        discountAmount: res.data.discountAmount,
        finalAmount: res.data.finalAmount,
      });
    } else {
      setAppliedCoupon(null);
      setCouponErr(res.message || 'Invalid or expired discount code.');
    }
  };

  const handleVerifiedSuccess = useCallback(
    (verifyData: any) => {
      clearCart();
      navigate('/thank-you', {
        state: {
          orderId: verifyData.orderId,
          paymentId: verifyData.paymentId,
          productId: verifyData.productId || note?.id,
          productTitle: verifyData.productTitle || note?.title,
          amount: verifyData.amountInr,
          paymentMethod: verifyData.paymentMethod || 'Razorpay',
          fileStatus: verifyData.fileStatus || note?.fileStatus || 'file_pending',
          customerEmail: verifyData.customerEmail || email.trim().toLowerCase(),
          emailDispatched: Boolean(verifyData.emailDispatched),
          emailDeliveryMode: verifyData.emailDeliveryMode || '',
          guestDownloadToken: verifyData.guestDownloadToken || '',
        },
      });
    },
    [navigate, note, email]
  );

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note) return;
    setErrorText('');
    setGatewayNotConfigured(false);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || cleanName.length < 2) {
      setErrorText('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorText('Please enter a valid email address for instant PDF delivery.');
      return;
    }

    setBusy(true);
    setStageText(grandTotal === 0 ? 'Preparing free digital delivery...' : 'Creating verified Razorpay order...');

    const orderRes = await apiClient.createOrder({
      productId: note.id,
      planId: isFreeProduct ? 'standard' : planId,
      couponCode: appliedCoupon?.code,
      tipAmount,
      customerName: cleanName,
      customerEmail: cleanEmail,
    });

    if (!orderRes.success || !orderRes.data) {
      setBusy(false);
      setStageText('');
      if (
        String(orderRes.error || '').includes('RAZORPAY_NOT_CONFIGURED') ||
        String(orderRes.message || '').includes('RAZORPAY_NOT_CONFIGURED')
      ) {
        setGatewayNotConfigured(true);
        setErrorText(
          'Razorpay live/test API credentials are not configured on this server yet. Paid checkout will activate once configured.'
        );
      } else {
        setErrorText(orderRes.message || 'Unable to initiate order. Please try again.');
      }
      return;
    }

    const orderData = orderRes.data;

    // 1. Authentic Free ₹0 Product or 100% Coupon Order
    if (orderData.isFreeWithCoupon || orderData.amountInr === 0) {
      setStageText('Unlocking instant email & library delivery...');
      const verifyRes = await apiClient.verifyPayment({
        razorpay_order_id: orderData.razorpayOrderId,
        razorpay_payment_id: `pay_free_${Date.now()}`,
        razorpay_signature: 'free_coupon',
        customerEmail: cleanEmail,
      });
      setBusy(false);
      setStageText('');
      if (verifyRes.success && verifyRes.data) {
        handleVerifiedSuccess(verifyRes.data);
      } else {
        setErrorText(verifyRes.message || 'Unable to complete free order.');
      }
      return;
    }

    // 2. Strict Gateway Guard — NEVER simulate or fake a paid Razorpay transaction
    if (orderData.mode === 'demo' || !orderData.keyId || orderData.keyId === 'rzp_test_demo_mode') {
      setBusy(false);
      setStageText('');
      setGatewayNotConfigured(true);
      setErrorText(
        'Razorpay payment gateway credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server yet.'
      );
      return;
    }

    // 3. Official Razorpay Live / Test Checkout
    setStageText('Opening Razorpay Secure Checkout...');
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      setBusy(false);
      setStageText('');
      setErrorText('Could not load Razorpay Checkout script. Check your network and retry.');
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
          name: cleanName,
          email: cleanEmail,
          contact: user?.phone || '',
        },
        theme: { color: '#6D28D9' },
        handler: async (response: any) => {
          setBusy(true);
          setStageText('Verifying HMAC signature & dispatching PDF to email...');
          const verifyRes = await apiClient.verifyPayment({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
            customerEmail: cleanEmail,
          });
          setBusy(false);
          setStageText('');
          if (verifyRes.success && verifyRes.data) {
            handleVerifiedSuccess(verifyRes.data);
          } else {
            setErrorText(
              verifyRes.message ||
                'Payment captured; verification pending. Please check your email or contact support with your Payment ID.'
            );
          }
        },
        modal: {
          ondismiss: () => {
            setBusy(false);
            setStageText('');
          },
        },
      });

      rzp.on('payment.failed', (failResp: any) => {
        setBusy(false);
        setStageText('');
        setErrorText(failResp?.error?.description || 'Payment failed or cancelled. You can retry safely.');
      });

      rzp.open();
    } catch (err: any) {
      setBusy(false);
      setStageText('');
      setErrorText(err?.message || 'Unable to launch Razorpay Checkout.');
    }
  };

  if (loadingProduct && !note) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-96 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
      </div>
    );
  }

  if (!note) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">No Study Pack Selected</h1>
        <p className="text-sm text-slate-500">Choose any exam PDF study pack from our catalog to begin checkout.</p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-violet-700 text-white font-semibold text-sm"
        >
          Browse All Notes
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 w-full">
      {/* Back link & Heading (exact Screenshot 2 rhythm) */}
      <div className="mb-6 space-y-2">
        <Link
          to={`/product/${note.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-violet-700 dark:hover:text-violet-400 transition-colors"
        >
          <ArrowLeft size={16} /> Back to product
        </Link>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight">
          Secure Checkout
        </h1>
      </div>

      <form onSubmit={handlePayNow} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (Customer Info + Order Item + Discount Code + Optional Tip) */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Customer Information Card */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <UserIcon size={18} className="text-violet-700 dark:text-violet-400" />
              <h2 className="font-heading font-bold text-base text-slate-900 dark:text-white">
                Customer Information
              </h2>
            </div>

            {!user && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                <Link
                  to="/login"
                  state={{ redirectTo: `/checkout?productId=${note.id}&plan=${planId}` }}
                  className="font-bold text-violet-700 dark:text-violet-400 hover:underline"
                >
                  Sign in
                </Link>{' '}
                for saved library history, or continue as guest:
              </p>
            )}

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="nb-checkout-name" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="nb-checkout-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your name"
                  className="premium-input"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="nb-checkout-email" className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  id="nb-checkout-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  className="premium-input"
                />
              </div>

              <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400 pt-0.5 leading-relaxed">
                <Mail size={14} className="text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
                <span>Download link &amp; verified PDF copy will be sent to this email instantly after payment.</span>
              </p>
            </div>
          </section>

          {/* 2. Selected Product Summary Card */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 shadow-xs flex items-center gap-4">
            <img
              src={previewImg}
              alt={note.title}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-800 shrink-0 bg-slate-50"
            />
            <div className="min-w-0 flex-grow">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                {note.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {note.examType} · {selectedPlanObj?.label || 'Digital PDF'} · Lifetime Access
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                ₹{basePlanPrice}
              </span>
            </div>
          </section>

          {/* 3. Collapsible Discount Code Accordion */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => setCouponOpen((v) => !v)}
              className="w-full px-5 py-4 flex items-center justify-between text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-white">
                <Tag size={16} className="text-violet-700 dark:text-violet-400" />
                Have a discount code?
                {appliedCoupon && (
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    ({appliedCoupon.code} applied)
                  </span>
                )}
              </span>
              {couponOpen ? <ChevronUp size={17} className="text-slate-400" /> : <ChevronDown size={17} className="text-slate-400" />}
            </button>

            {couponOpen && (
              <div className="px-5 pb-5 pt-1 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex gap-2 mt-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter code (e.g. WELCOME10)"
                    className="flex-grow px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-600/25"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={couponBusy || !couponInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {couponBusy ? '...' : 'Apply'}
                  </button>
                </div>
                {appliedCoupon && (
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <span>Discount saved: ₹{appliedCoupon.discountAmount}</span>
                    <button
                      type="button"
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
                {couponErr && <p className="text-xs font-semibold text-red-600 dark:text-red-400">{couponErr}</p>}
              </div>
            )}
          </section>

          {/* 4. Optional Add a Tip Card (directly inspired by Screenshot 2) */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Gift size={17} className="text-rose-500" />
                <span className="font-heading font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                  Add a Tip
                </span>
                <span className="text-xs font-medium text-slate-400 dark:text-slate-500">· Optional</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={tipEnabled}
                aria-label="Toggle optional tip"
                onClick={() => setTipEnabled((v) => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  tipEnabled ? 'bg-violet-700' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    tipEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {tipEnabled && (
              <div className="space-y-3 pt-1">
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Heart size={13} className="text-rose-500 shrink-0" />
                  Tips help our academic team keep notes updated and affordable for every aspirant.
                </p>

                <div className="grid grid-cols-4 gap-2">
                  {TIP_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setSelectedTipPreset(amt)}
                      className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-colors tabular-nums cursor-pointer ${
                        selectedTipPreset === amt
                          ? 'bg-violet-700 text-white border-violet-700 shadow-xs'
                          : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-violet-400'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSelectedTipPreset('custom')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                      selectedTipPreset === 'custom'
                        ? 'bg-violet-700 text-white border-violet-700 shadow-xs'
                        : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-violet-400'
                    }`}
                  >
                    Custom
                  </button>
                </div>

                {selectedTipPreset === 'custom' && (
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={customTipText}
                    onChange={(e) => setCustomTipText(e.target.value)}
                    placeholder="Enter custom tip amount in ₹"
                    className="premium-input"
                  />
                )}

                {tipAmount > 0 && (
                  <p className="text-xs font-semibold text-violet-700 dark:text-violet-400 flex items-center gap-1.5">
                    <CheckCircle2 size={14} /> ₹{tipAmount} tip added — thank you for supporting our creators!
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 5. 3-Column Security & Delivery Trust Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-center space-y-1.5">
              <div className="w-9 h-9 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <ShieldCheck size={18} />
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-tight">SSL Secured</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-center space-y-1.5">
              <div className="w-9 h-9 mx-auto rounded-full bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400 flex items-center justify-center">
                <Lock size={18} />
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-tight">Secure Payment</p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 text-center space-y-1.5">
              <div className="w-9 h-9 mx-auto rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Clock size={18} />
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-tight">Instant Delivery</p>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Price Breakdown & Pay CTA Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-5">
            <h2 className="font-heading font-bold text-lg text-slate-900 dark:text-white">
              Price Breakdown
            </h2>

            <div className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4">
                <span className="text-slate-600 dark:text-slate-400">
                  {selectedPlanObj?.label || note.title}
                </span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                  ₹{basePlanPrice}
                </span>
              </div>

              {discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-bold tabular-nums">- ₹{discountAmount}</span>
                </div>
              )}

              {tipAmount > 0 && (
                <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Heart size={13} /> Creator Tip
                  </span>
                  <span className="font-bold tabular-nums">+ ₹{tipAmount}</span>
                </div>
              )}

              <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-lg font-extrabold text-slate-900 dark:text-white">Total</span>
                <span className="text-2xl font-extrabold text-violet-700 dark:text-violet-400 tabular-nums">
                  ₹{grandTotal}
                </span>
              </div>
            </div>

            {gatewayNotConfigured && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-2">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertCircle size={15} className="shrink-0" /> Razorpay Gateway Awaiting Server Keys
                </p>
                <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                  Paid transactions require live or test Razorpay API credentials (<code className="font-mono">RAZORPAY_KEY_ID</code> &amp; <code className="font-mono">RAZORPAY_KEY_SECRET</code>) configured on the backend server. No charge has been made.
                </p>
                <Link
                  to="/shop?price=free"
                  className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 dark:text-violet-400 hover:underline"
                >
                  Explore Free ₹0 Starter Study Packs →
                </Link>
              </div>
            )}

            {errorText && !gatewayNotConfigured && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs sm:text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorText}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-4 px-5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors shadow-lg shadow-violet-700/25 disabled:opacity-60 cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>{stageText || 'Processing...'}</span>
                </>
              ) : (
                <>
                  <Zap size={18} />
                  <span>{grandTotal === 0 ? 'Complete Free Order · ₹0' : `Pay ₹${grandTotal}`}</span>
                </>
              )}
            </button>

            <p className="text-xs text-center text-slate-500 dark:text-slate-400 leading-relaxed">
              By paying you agree to our{' '}
              <Link to="/terms" className="text-violet-700 dark:text-violet-400 font-semibold hover:underline">
                Terms
              </Link>{' '}
              &amp;{' '}
              <Link to="/privacy" className="text-violet-700 dark:text-violet-400 font-semibold hover:underline">
                Refund Policy
              </Link>
              .
            </p>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-400 dark:text-slate-500 flex items-center justify-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-600" />
              <span>Powered by Razorpay · 256-bit SSL · Server HMAC Verified</span>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
};

export default Checkout;
