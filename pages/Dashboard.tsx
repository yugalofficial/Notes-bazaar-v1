import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ShoppingBag,
  Download,
  User as UserIcon,
  MessageSquare,
  LayoutDashboard,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  RefreshCw,
  Send,
  ArrowRight,
  Lock,
  ShieldCheck,
  MailWarning,
  Trash2,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { User, LibraryItem, Order, DownloadRecord, SupportTicket } from '../types';
import { apiClient } from '../utils/apiClient';
import { fetchUserOrdersFirestore } from '../utils/firebaseStore';
import { getSafePreviewImages } from '../utils/sampleNotesPages';

export type DashboardSection = 'overview' | 'library' | 'orders' | 'downloads' | 'profile' | 'support';

interface DashboardProps {
  user: User;
  initialSection?: DashboardSection;
}

const SECTION_TABS: Array<{ id: DashboardSection; label: string; path: string; icon: any }> = [
  { id: 'overview', label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
  { id: 'library', label: 'My Library', path: '/dashboard/library', icon: BookOpen },
  { id: 'orders', label: 'My Orders', path: '/dashboard/orders', icon: ShoppingBag },
  { id: 'downloads', label: 'Downloads', path: '/dashboard/downloads', icon: Download },
  { id: 'profile', label: 'Profile', path: '/dashboard/profile', icon: UserIcon },
  { id: 'support', label: 'Support', path: '/dashboard/support', icon: MessageSquare },
];

const Dashboard: React.FC<DashboardProps> = ({ user, initialSection = 'overview' }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<DashboardSection>(initialSection);
  const [loading, setLoading] = useState(true);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Profile form state
  const [displayName, setDisplayName] = useState(user.displayName);
  const [phone, setPhone] = useState(user.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Account verification & deactivation state
  const [resendingVerify, setResendingVerify] = useState(false);
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [deactivating, setDeactivating] = useState(false);

  // Support ticket form state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState<'payment' | 'download' | 'account' | 'general'>('download');
  const [ticketOrderId, setTicketOrderId] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  useEffect(() => {
    setActiveTab(initialSection);
  }, [initialSection]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [libRes, ordRes, fsOrders, dlRes, tktRes] = await Promise.all([
        apiClient.getMyLibrary(),
        apiClient.getMyOrders(),
        fetchUserOrdersFirestore(user.uid).catch(() => []),
        apiClient.getMyDownloads(),
        apiClient.getMyTickets(),
      ]);
      if (libRes.success && libRes.data?.library) setLibrary(libRes.data.library);
      const serverOrders = ordRes.success && ordRes.data?.orders ? ordRes.data.orders : [];
      const mergedOrdersMap = new Map<string, Order>();
      [...serverOrders, ...fsOrders].forEach((o) => {
        if (o?.id && !mergedOrdersMap.has(o.id)) mergedOrdersMap.set(o.id, o);
      });
      setOrders(
        Array.from(mergedOrdersMap.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
      if (dlRes.success && dlRes.data?.downloads) setDownloads(dlRes.data.downloads);
      if (tktRes.success && tktRes.data?.tickets) setTickets(tktRes.data.tickets);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [user.uid]);

  const switchSection = (tab: DashboardSection, path: string) => {
    setActiveTab(tab);
    setBanner(null);
    navigate(path);
  };

  const handleDownloadPdf = async (productId: string) => {
    setDownloadingId(productId);
    setBanner(null);
    const res = await apiClient.downloadAuthorizedFile(productId);
    setDownloadingId(null);

    if (res.success) {
      setBanner({
        type: 'success',
        text: res.message || 'Study pack PDF download started.',
      });
      await loadDashboardData();
    } else {
      setBanner({
        type: 'error',
        text: res.message || 'Unable to authorize download.',
      });
    }
  };

  const handleReconcileOrder = async (order: Order) => {
    setReconcilingId(order.id);
    setBanner(null);
    const res = await apiClient.reconcilePayment({
      orderId: order.id,
      razorpayOrderId: order.razorpay_order_id,
    });
    setReconcilingId(null);
    if (res.success) {
      setBanner({ type: 'success', text: res.message || 'Order status refreshed from payment gateway.' });
      await loadDashboardData();
    } else {
      setBanner({ type: 'error', text: res.message || 'Could not reconcile order status.' });
    }
  };

  const handleDownloadInvoice = (order: Order) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('NotesBazaar – Digital Purchase Receipt', 20, 24);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text('Your Success Partner · Verified Digital Study Material', 20, 31);
    doc.setDrawColor(220);
    doc.line(20, 36, 190, 36);

    doc.setTextColor(20);
    doc.setFontSize(11);
    doc.text(`Order ID: ${order.id}`, 20, 48);
    doc.text(`Payment Reference: ${order.payment_id || 'Pending'}`, 20, 56);
    doc.text(`Customer: ${user.displayName} (${order.user_email})`, 20, 64);
    doc.text(`Date: ${new Date(order.created_at).toLocaleString('en-IN')}`, 20, 72);
    doc.text(`Status: ${order.status.toUpperCase()}`, 20, 80);

    doc.line(20, 88, 190, 88);
    doc.setFontSize(12);
    doc.text('Item Description', 20, 98);
    doc.text('Amount (INR)', 155, 98);
    doc.setFontSize(11);
    doc.text(order.product_title || order.product_id, 20, 108, { maxWidth: 125 });
    doc.text(`INR ${order.amount}`, 155, 108);

    if (order.discount_amount && order.discount_amount > 0) {
      doc.text(`Coupon Discount (${order.coupon_code || ''})`, 20, 118);
      doc.text(`- INR ${order.discount_amount}`, 155, 118);
    }

    doc.line(20, 128, 190, 128);
    doc.setFontSize(13);
    doc.text(`Total Paid: INR ${order.amount}`, 130, 138);
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text('This is a computer-generated receipt from NotesBazaar.', 20, 160);
    doc.save(`NotesBazaar_Receipt_${order.id}.pdf`);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setBanner(null);
    const res = await apiClient.updateProfile({
      displayName: displayName.trim(),
      phone: phone.trim(),
      ...(currentPassword && newPassword ? { currentPassword, newPassword } : {}),
    });
    setSavingProfile(false);
    if (res.success) {
      setCurrentPassword('');
      setNewPassword('');
      setBanner({ type: 'success', text: 'Your profile has been updated.' });
    } else {
      setBanner({ type: 'error', text: res.message || 'Unable to update profile.' });
    }
  };

  const handleResendVerification = async () => {
    setResendingVerify(true);
    setBanner(null);
    const res = await apiClient.resendVerification(user.email);
    setResendingVerify(false);
    if (res.success) {
      if (res.data?.verificationCode || res.data?.verificationToken) {
        navigate('/verify-email', {
          state: {
            email: user.email,
            verificationCode: res.data.verificationCode,
            verificationToken: res.data.verificationToken,
            verificationUrl: res.data.verificationUrl,
          },
        });
      } else {
        setBanner({ type: 'success', text: res.message || 'Verification email sent.' });
      }
    } else {
      setBanner({ type: 'error', text: res.message || 'Could not resend verification email.' });
    }
  };

  const handleDeactivateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeactivating(true);
    setBanner(null);
    const res = await apiClient.deleteAccount(deactivatePassword || undefined);
    setDeactivating(false);
    if (res.success) {
      navigate('/', { replace: true });
    } else {
      setBanner({ type: 'error', text: res.message || 'Could not deactivate account.' });
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingTicket(true);
    setBanner(null);
    const res = await apiClient.createSupportTicket({
      name: user.displayName,
      email: user.email,
      category: ticketCategory,
      orderId: ticketOrderId.trim(),
      subject: ticketSubject.trim(),
      message: ticketMessage.trim(),
    });
    setSubmittingTicket(false);
    if (res.success) {
      setTicketSubject('');
      setTicketOrderId('');
      setTicketMessage('');
      setBanner({ type: 'success', text: 'Support ticket submitted successfully.' });
      await loadDashboardData();
    } else {
      setBanner({ type: 'error', text: res.message || 'Could not submit ticket.' });
    }
  };

  const paidOrdersCount = orders.filter((o) => o.status === 'paid').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-400">
            Student Portal
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white">
            Welcome, {user.displayName}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
            {user.emailVerified ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold">
                <ShieldCheck size={12} /> Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 text-[11px] font-bold">
                <MailWarning size={12} /> Unverified Email
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/shop"
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            Browse Notes <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {!user.emailVerified && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <MailWarning size={18} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-bold">Verify your email address</p>
              <p className="text-amber-800/80 dark:text-amber-300/80">
                Confirm your email to protect your account, receive instant purchase receipts, and recover passwords.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resendingVerify}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {resendingVerify ? 'Sending...' : 'Verify Now'}
            </button>
            <Link
              to="/verify-email"
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold"
            >
              Enter Code
            </Link>
          </div>
        </div>
      )}

      {/* Responsive Tab Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 border-b border-slate-200 dark:border-slate-800 no-scrollbar">
        {SECTION_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => switchSection(tab.id, tab.path)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <tab.icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`mb-6 p-4 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={17} className="shrink-0 mt-0.5" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-slate-200/60 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Unlocked Study Packs</p>
                  <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2 tabular-nums">{library.length}</p>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Verified Orders</p>
                  <p className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2 tabular-nums">
                    {paidOrdersCount}
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Downloads</p>
                  <p className="text-3xl font-extrabold text-blue-700 dark:text-blue-400 mt-2 tabular-nums">
                    {downloads.length}
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bold text-lg text-slate-900 dark:text-white">Your Purchased Notes</h2>
                  <button
                    onClick={() => switchSection('library', '/dashboard/library')}
                    className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Open Full Library →
                  </button>
                </div>
                {library.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <BookOpen size={34} className="mx-auto text-slate-300 dark:text-slate-600" />
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      You have not unlocked any study packs yet.
                    </p>
                    <Link
                      to="/product/NB-STATIC-GK-2026"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-bold"
                    >
                      Explore Static GK 2026 (₹99) <ArrowRight size={14} />
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {library.slice(0, 4).map((item) => (
                      <div
                        key={item.entitlementId}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{item.product.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            Downloads used: {item.downloadCount} / {item.downloadLimit}
                          </p>
                        </div>
                        <button
                          onClick={() => handleDownloadPdf(item.product.id)}
                          disabled={downloadingId === item.product.id}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          {downloadingId === item.product.id ? '...' : 'Download PDF'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MY LIBRARY */}
          {activeTab === 'library' && (
            <div className="space-y-5">
              {library.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
                  <BookOpen size={40} className="mx-auto text-slate-300 dark:text-slate-600" />
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Your Library is Empty</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Purchased digital study packs appear here immediately after Razorpay payment verification.
                  </p>
                  <Link
                    to="/shop"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold"
                  >
                    Browse Study Packs <ArrowRight size={15} />
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {library.map((item) => {
                    const thumb = getSafePreviewImages(item.product.examType, item.product.previewImages, item.product.title)[0];
                    const remaining = Math.max(0, item.downloadLimit - item.downloadCount);
                    return (
                      <div
                        key={item.entitlementId}
                        className="flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                      >
                        <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden border-b border-slate-100 dark:border-slate-800">
                          <img src={thumb} alt={item.product.title} className="w-full h-full object-cover object-top" />
                        </div>
                        <div className="p-5 flex flex-col flex-grow space-y-3">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {item.product.examType} · {item.product.pagesCount || 'Digital PDF'}
                          </p>
                          <h3 className="font-bold text-base text-slate-900 dark:text-white leading-snug">
                            {item.product.title}
                          </h3>
                          <p className="text-xs text-slate-500 tabular-nums">
                            Order: <span className="font-mono">{item.orderId}</span> · {remaining} of {item.downloadLimit}{' '}
                            downloads left
                          </p>
                          {item.product.fileStatus === 'file_pending' && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-lg">
                              PDF upload is currently pending from administrator.
                            </p>
                          )}
                          <div className="mt-auto pt-3 flex gap-2">
                            <button
                              onClick={() => handleDownloadPdf(item.product.id)}
                              disabled={downloadingId === item.product.id || remaining === 0}
                              className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {downloadingId === item.product.id ? (
                                <Loader2 size={15} className="animate-spin" />
                              ) : (
                                <Download size={15} />
                              )}
                              {remaining === 0 ? 'Limit Reached' : 'Download PDF'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MY ORDERS */}
          {activeTab === 'orders' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              {orders.length === 0 ? (
                <div className="p-12 text-center text-sm text-slate-500">No orders placed yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-5 py-3.5">Order ID</th>
                        <th className="px-5 py-3.5">Product</th>
                        <th className="px-5 py-3.5">Amount</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5">Date</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {orders.map((order) => (
                        <tr key={order.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="px-5 py-4 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {order.id}
                          </td>
                          <td className="px-5 py-4 font-medium text-slate-900 dark:text-white">
                            {order.product_title || order.product_id}
                          </td>
                          <td className="px-5 py-4 font-bold tabular-nums">₹{order.amount}</td>
                          <td className="px-5 py-4">
                            <span
                              className={`text-xs font-bold uppercase ${
                                order.status === 'paid'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : order.status === 'pending'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-red-600 dark:text-red-400'
                              }`}
                            >
                              {order.status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-xs text-slate-500 whitespace-nowrap">
                            {new Date(order.created_at).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            {order.status === 'paid' ? (
                              <button
                                onClick={() => handleDownloadInvoice(order)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                              >
                                <FileText size={14} /> Receipt PDF
                              </button>
                            ) : order.status === 'pending' ? (
                              <button
                                onClick={() => handleReconcileOrder(order)}
                                disabled={reconcilingId === order.id}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                              >
                                <RefreshCw size={13} className={reconcilingId === order.id ? 'animate-spin' : ''} /> Check
                                Status
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* DOWNLOAD HISTORY */}
          {activeTab === 'downloads' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              {downloads.length === 0 ? (
                <div className="p-12 text-center text-sm text-slate-500">
                  No PDF downloads recorded yet. Download your unlocked notes from My Library.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {downloads.map((dl) => (
                    <div key={dl.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-slate-900 dark:text-white">{dl.productTitle}</p>
                        <p className="text-xs text-slate-500 font-mono">Download Ref: {dl.id}</p>
                      </div>
                      <span className="text-xs text-slate-500">
                        {new Date(dl.downloadedAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PROFILE */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSaveProfile}
                className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5"
              >
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Account Profile &amp; Security</h2>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Email</label>
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Display Name</label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">Phone</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 ..."
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Lock size={13} /> Change Password (optional)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                    <input
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (min 8 chars)"
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </form>

              <div className="lg:col-span-5 space-y-5">
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck size={18} className="text-emerald-600" /> Security &amp; Session Status
                  </h3>
                  <dl className="space-y-2.5 text-xs sm:text-sm">
                    <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                      <dt className="text-slate-500">Email Verification</dt>
                      <dd className={`font-bold ${user.emailVerified ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                        {user.emailVerified ? 'Verified' : 'Pending'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                      <dt className="text-slate-500">Session Protection</dt>
                      <dd className="font-bold text-slate-900 dark:text-white">HttpOnly Cookie</dd>
                    </div>
                    <div className="flex items-center justify-between py-2">
                      <dt className="text-slate-500">Account Role</dt>
                      <dd className="font-bold uppercase text-slate-900 dark:text-white">{user.role}</dd>
                    </div>
                  </dl>
                  {!user.emailVerified && (
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resendingVerify}
                      className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer disabled:opacity-60"
                    >
                      {resendingVerify ? 'Issuing code...' : 'Verify Email Address'}
                    </button>
                  )}
                </div>

                {user.role !== 'admin' && (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-red-200/80 dark:border-red-900/40 p-6 space-y-3">
                    <h3 className="font-bold text-sm text-red-700 dark:text-red-400 flex items-center gap-1.5">
                      <Trash2 size={15} /> Deactivate Account
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Deactivating your account signs you out immediately and suspends portal sign-in.
                    </p>
                    {!showDeactivateConfirm ? (
                      <button
                        type="button"
                        onClick={() => setShowDeactivateConfirm(true)}
                        className="px-4 py-2 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold cursor-pointer"
                      >
                        Request Deactivation
                      </button>
                    ) : (
                      <form onSubmit={handleDeactivateAccount} className="space-y-3 pt-1">
                        <input
                          type="password"
                          value={deactivatePassword}
                          onChange={(e) => setDeactivatePassword(e.target.value)}
                          placeholder="Confirm current password"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={deactivating}
                            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            {deactivating ? 'Deactivating...' : 'Confirm Deactivate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowDeactivateConfirm(false);
                              setDeactivatePassword('');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUPPORT */}
          {activeTab === 'support' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSubmitTicket}
                className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
              >
                <h2 className="font-bold text-lg text-slate-900 dark:text-white">Open a Support Ticket</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value as any)}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="download">PDF Download Help</option>
                    <option value="payment">Payment Verification</option>
                    <option value="account">Account Issue</option>
                    <option value="general">General Question</option>
                  </select>
                  <input
                    type="text"
                    value={ticketOrderId}
                    onChange={(e) => setTicketOrderId(e.target.value)}
                    placeholder="Order ID (optional)"
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <textarea
                  rows={4}
                  required
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder="Describe how we can help..."
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <button
                  type="submit"
                  disabled={submittingTicket}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  <Send size={15} /> {submittingTicket ? 'Submitting...' : 'Send Ticket'}
                </button>
              </form>

              <div className="lg:col-span-6 space-y-3">
                <h2 className="font-bold text-lg text-slate-900 dark:text-white">Your Tickets</h2>
                {tickets.length === 0 ? (
                  <div className="p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                    No support tickets submitted yet.
                  </div>
                ) : (
                  tickets.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{t.subject}</span>
                        <span className="text-[11px] font-bold uppercase text-blue-700 dark:text-blue-400">
                          {t.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{t.message}</p>
                      {t.adminReply && (
                        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-900 dark:text-emerald-200">
                          <strong>Support Reply:</strong> {t.adminReply}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default Dashboard;
