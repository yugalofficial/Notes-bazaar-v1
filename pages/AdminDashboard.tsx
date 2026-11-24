import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  ShoppingBag,
  Users,
  Tag,
  Megaphone,
  MessageSquare,
  Settings,
  Server,
  Plus,
  Upload,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  RotateCcw,
  FileText,
  Copy,
  Download,
  Table2,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { AdminDashboardData, ExamType, Note, SiteSettings, User } from '../types';
import {
  apiClient,
  getConfiguredAppsScriptUrl,
  setConfiguredAppsScriptUrl,
} from '../utils/apiClient';
import { APPS_SCRIPT_MODULES_LIST, GOOGLE_SHEETS_BLUEPRINT } from '../utils/appScriptService';
import { compressImageFileToDataUrl } from '../utils/security';

interface AdminDashboardProps {
  user: User;
}

type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'customers'
  | 'coupons'
  | 'campaigns'
  | 'tickets'
  | 'settings'
  | 'backend';

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: any }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products & PDFs', icon: BookOpen },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'coupons', label: 'Coupons', icon: Tag },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'tickets', label: 'Tickets', icon: MessageSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'backend', label: 'Apps Script & Logs', icon: Server },
];

const AdminDashboard: React.FC<AdminDashboardProps> = ({ user }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [settingsForm, setSettingsForm] = useState<Partial<SiteSettings>>({});
  const [gasUrlInput, setGasUrlInput] = useState<string>(() => getConfiguredAppsScriptUrl());
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string>('');

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Partial<Note> | null>(null);
  const [topicsInput, setTopicsInput] = useState('');
  const [suitabilityInput, setSuitabilityInput] = useState('');
  const [driveIdInput, setDriveIdInput] = useState<Record<string, string>>({});

  // Coupon form state
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponVal, setCouponVal] = useState(10);
  const [couponMinOrder, setCouponMinOrder] = useState(0);

  // Campaign form state
  const [campTitle, setCampTitle] = useState('');
  const [campProductId, setCampProductId] = useState('NB-STATIC-GK-2026');
  const [campExpiresAt, setCampExpiresAt] = useState('');
  const [campCoupon, setCampCoupon] = useState('');

  // Ticket reply draft map
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});

  const showNotice = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dashRes, pubSettings] = await Promise.all([
        apiClient.getAdminDashboard(),
        apiClient.getPublicSettings(),
      ]);
      if (dashRes.success && dashRes.data) {
        setData(dashRes.data);
      } else {
        showNotice('error', dashRes.message || 'Unable to load admin dashboard.');
      }
      setSettingsForm(pubSettings);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openNewProductForm = () => {
    setEditingProduct({
      id: '',
      title: '',
      category: 'Static GK & General Awareness',
      examType: ExamType.SSC,
      price: 99,
      originalPrice: 499,
      description: '',
      pagesCount: '100+ Pages',
      updatedLabel: 'Updated 2026 Edition',
      downloadLimit: 5,
      isEnabled: true,
      isBestseller: false,
      previewImages: [],
    });
    setTopicsInput('');
    setSuitabilityInput('SSC CGL / CHSL, Railways RRB, State PSC');
  };

  const openEditProductForm = (p: Note) => {
    setEditingProduct({ ...p });
    setTopicsInput((p.keyTopics || []).join('\n'));
    setSuitabilityInput((p.examSuitability || []).join(', '));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct?.title) return;
    setBusyAction('save_product');
    const res = await apiClient.adminSaveProduct({
      ...editingProduct,
      title: editingProduct.title,
      keyTopics: topicsInput
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      examSuitability: suitabilityInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setBusyAction('');
    if (res.success) {
      setEditingProduct(null);
      showNotice('success', 'Product saved successfully.');
      await loadAll();
    } else {
      showNotice('error', res.message || 'Failed to save product.');
    }
  };

  const handleUploadPreviewCover = async (file: File) => {
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1000, 0.82);
      setEditingProduct((prev) =>
        prev ? { ...prev, previewImages: [dataUrl, ...(prev.previewImages || []).slice(0, 3)] } : prev
      );
    } catch {
      showNotice('error', 'Could not process image file.');
    }
  };

  const handlePdfFileUpload = async (productId: string, file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showNotice('error', 'Please select a valid PDF file.');
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      showNotice(
        'error',
        'File exceeds 18 MB direct upload limit. Upload it to your private Google Drive folder and paste its Drive File ID instead.'
      );
      return;
    }
    setBusyAction(`upload_${productId}`);
    const reader = new FileReader();
    reader.onload = async () => {
      const res = await apiClient.adminUploadProduct({
        productId,
        fileName: file.name,
        mimeType: 'application/pdf',
        base64Data: String(reader.result || ''),
      });
      setBusyAction('');
      if (res.success) {
        showNotice('success', `PDF uploaded (${res.data?.fileSizeLabel || 'ready'}) for ${productId}.`);
        await loadAll();
      } else {
        showNotice('error', res.message || 'PDF upload failed.');
      }
    };
    reader.onerror = () => {
      setBusyAction('');
      showNotice('error', 'Failed to read selected PDF file.');
    };
    reader.readAsDataURL(file);
  };

  const handleLinkDriveId = async (productId: string) => {
    const fid = (driveIdInput[productId] || '').trim();
    if (!fid) return;
    setBusyAction(`drive_${productId}`);
    const res = await apiClient.adminUploadProduct({ productId, driveFileId: fid });
    setBusyAction('');
    if (res.success) {
      setDriveIdInput((prev) => ({ ...prev, [productId]: '' }));
      showNotice('success', 'Private Google Drive File ID linked to product.');
      await loadAll();
    } else {
      showNotice('error', res.message || 'Failed to link Drive File ID.');
    }
  };

  const handleOrderOperation = async (orderId: string, operation: 'refund' | 'reset_downloads') => {
    setBusyAction(`${operation}_${orderId}`);
    const res = await apiClient.adminUpdateOrder({
      orderId,
      operation,
      reason: operation === 'refund' ? 'Refund processed via Admin Console' : undefined,
    });
    setBusyAction('');
    if (res.success) {
      showNotice('success', res.message || 'Order updated.');
      await loadAll();
    } else {
      showNotice('error', res.message || 'Order action failed.');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    setBusyAction('save_coupon');
    const res = await apiClient.adminManageCoupon({
      operation: 'save',
      code: couponCode.trim().toUpperCase(),
      discountType: couponType,
      discountValue: Number(couponVal),
      minOrderAmount: Number(couponMinOrder),
      isActive: true,
    });
    setBusyAction('');
    if (res.success) {
      setCouponCode('');
      showNotice('success', 'Coupon saved.');
      await loadAll();
    } else {
      showNotice('error', res.message || 'Could not save coupon.');
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campTitle.trim()) return;
    setBusyAction('save_campaign');
    const res = await apiClient.adminManageCampaign({
      operation: 'save',
      title: campTitle.trim(),
      productId: campProductId,
      expiresAt: campExpiresAt || new Date(Date.now() + 7 * 86400000).toISOString(),
      couponCode: campCoupon.trim().toUpperCase(),
      isActive: true,
    });
    setBusyAction('');
    if (res.success) {
      setCampTitle('');
      setCampCoupon('');
      showNotice('success', 'Campaign activated.');
      await loadAll();
    } else {
      showNotice('error', res.message || 'Could not save campaign.');
    }
  };

  const handleReplyTicket = async (ticketId: string, status: 'in_progress' | 'resolved') => {
    setBusyAction(`tkt_${ticketId}`);
    const res = await apiClient.adminReplyTicket({
      ticketId,
      adminReply: ticketReplies[ticketId] || 'Resolved by NotesBazaar Support.',
      status,
    });
    setBusyAction('');
    if (res.success) {
      showNotice('success', 'Support ticket updated.');
      await loadAll();
    } else {
      showNotice('error', res.message || 'Failed to update ticket.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('save_settings');
    const res = await apiClient.adminSaveSettings(settingsForm);
    setBusyAction('');
    if (res.success) {
      showNotice('success', 'Storefront settings saved.');
      await loadAll();
    } else {
      showNotice('error', res.message || 'Failed to save settings.');
    }
  };

  const handleSaveGasUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfiguredAppsScriptUrl(gasUrlInput.trim());
    showNotice('success', gasUrlInput.trim() ? 'Google Apps Script URL saved! Testing health...' : 'Switched to built-in Express backend.');
    await loadAll();
  };

  const handleInitializeRemoteBackend = async () => {
    setBusyAction('init_backend');
    const res = await apiClient.initializeBackend();
    setBusyAction('');
    if (res.success) {
      showNotice('success', res.message || '15 Google Sheets tabs & private Drive folder verified!');
      await loadAll();
    } else {
      showNotice('error', res.message || 'Initialization call failed.');
    }
  };

  const backendInfo = apiClient.getBackendMode();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
            <ShieldCheck size={14} /> NotesBazaar Admin Console
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white">
            Marketplace Operations
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Signed in as <strong>{user.email}</strong> · Backend:{' '}
            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
              {backendInfo.mode === 'apps_script' ? 'Google Apps Script Web App' : 'Local Zero-Firebase Server'}
            </span>
          </p>
        </div>
        <button
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh Data
        </button>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`mb-5 p-4 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={17} className="shrink-0 mt-0.5" /> : <AlertCircle size={17} className="shrink-0 mt-0.5" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Responsive Tab Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 border-b border-slate-200 dark:border-slate-800 no-scrollbar">
        {ADMIN_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-[#0B1F3A] dark:bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <tab.icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && data && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase">Net Revenue</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
                    ₹{data.metrics.netSales.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                    Gross ₹{data.metrics.grossSales} · Refunds ₹{data.metrics.refundedAmount}
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase">Paid Orders</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1.5 tabular-nums">
                    {data.metrics.paidOrders}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                    Pending {data.metrics.pendingOrders} · Failed {data.metrics.failedOrders}
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase">Customers</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1.5 tabular-nums">
                    {data.metrics.totalCustomers}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                    Downloads: {data.metrics.totalDownloads}
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase">Active Products</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-blue-700 dark:text-blue-400 mt-1.5 tabular-nums">
                    {data.metrics.totalProducts}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                    Open Tickets: {data.metrics.openTickets}
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                <h2 className="font-bold text-base text-slate-900 dark:text-white mb-4">Daily Verified Revenue (INR)</h2>
                {data.dailySeries.length === 0 ? (
                  <p className="text-sm text-slate-500 py-10 text-center">
                    No paid transactions recorded yet. Real daily sales chart populates automatically as orders are verified.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.dailySeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" fontSize={11} />
                        <YAxis fontSize={11} />
                        <Tooltip />
                        <Bar dataKey="revenue" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. PRODUCTS & PDF MANAGEMENT */}
          {activeTab === 'products' && data && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-bold text-lg text-slate-900 dark:text-white">
                  Digital Products &amp; Private PDF Files ({data.products.length})
                </h2>
                <button
                  onClick={openNewProductForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Plus size={16} /> Add Product
                </button>
              </div>

              {editingProduct && (
                <form
                  onSubmit={handleSaveProduct}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-500/40 p-6 space-y-4 shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">
                      {editingProduct.id ? `Edit Product (${editingProduct.id})` : 'Create New Digital Product'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingProduct(null)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <input
                      type="text"
                      required
                      value={editingProduct.title || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, title: e.target.value })}
                      placeholder="Product Title"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                    <input
                      type="text"
                      value={editingProduct.category || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                      placeholder="Category (e.g. Static GK)"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                    <select
                      value={editingProduct.examType || ExamType.SSC}
                      onChange={(e) => setEditingProduct({ ...editingProduct, examType: e.target.value as ExamType })}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    >
                      {Object.values(ExamType).map((ex) => (
                        <option key={ex} value={ex}>
                          {ex}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      required
                      value={editingProduct.price ?? 99}
                      onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                      placeholder="Selling Price (INR)"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                    <input
                      type="number"
                      min={0}
                      value={editingProduct.originalPrice ?? 0}
                      onChange={(e) => setEditingProduct({ ...editingProduct, originalPrice: Number(e.target.value) })}
                      placeholder="Original MRP (INR)"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                    <input
                      type="text"
                      value={editingProduct.pagesCount || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, pagesCount: e.target.value })}
                      placeholder="Pages (e.g. 170+ Pages)"
                      className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                  </div>

                  <textarea
                    rows={3}
                    value={editingProduct.description || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                    placeholder="Product description..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <textarea
                      rows={3}
                      value={topicsInput}
                      onChange={(e) => setTopicsInput(e.target.value)}
                      placeholder="Key Topics (one per line)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                    />
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={suitabilityInput}
                        onChange={(e) => setSuitabilityInput(e.target.value)}
                        placeholder="Exam suitability (comma separated)"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                      />
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400 cursor-pointer">
                        <Upload size={14} /> Upload Cover Preview Image
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => e.target.files?.[0] && handleUploadPreviewCover(e.target.files[0])}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingProduct.isEnabled !== false}
                        onChange={(e) => setEditingProduct({ ...editingProduct, isEnabled: e.target.checked })}
                      />
                      Enabled in Storefront
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingProduct.isBestseller)}
                        onChange={(e) => setEditingProduct({ ...editingProduct, isBestseller: e.target.checked })}
                      />
                      Featured Edition
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={busyAction === 'save_product'}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'save_product' ? 'Saving...' : 'Save Product'}
                  </button>
                </form>
              )}

              <div className="space-y-4">
                {data.products.map((prod) => (
                  <div
                    key={prod.id}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="font-mono text-slate-500">{prod.id}</span>
                        <span>·</span>
                        <span className="text-blue-700 dark:text-blue-400">{prod.examType}</span>
                        <span>·</span>
                        <span
                          className={
                            prod.fileStatus === 'ready'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {prod.fileStatus === 'ready' ? `PDF Ready (${prod.fileSizeLabel || 'attached'})` : 'file_pending (Upload PDF)'}
                        </span>
                      </div>
                      <h3 className="font-bold text-base text-slate-900 dark:text-white">{prod.title}</h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        Price: <strong>₹{prod.price}</strong>
                        {prod.originalPrice ? ` (MRP ₹${prod.originalPrice})` : ''} · Limit: {prod.downloadLimit || 5} downloads
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {/* Direct PDF Upload to Private Drive / Server */}
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold cursor-pointer hover:bg-blue-100">
                        {busyAction === `upload_${prod.id}` ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Upload size={14} />
                        )}
                        Upload PDF
                        <input
                          type="file"
                          accept="application/pdf"
                          className="hidden"
                          onChange={(e) => e.target.files?.[0] && handlePdfFileUpload(prod.id, e.target.files[0])}
                        />
                      </label>

                      {/* Link Existing Private Drive File ID */}
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={driveIdInput[prod.id] || ''}
                          onChange={(e) => setDriveIdInput({ ...driveIdInput, [prod.id]: e.target.value })}
                          placeholder="Drive File ID"
                          className="w-32 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                        />
                        <button
                          onClick={() => handleLinkDriveId(prod.id)}
                          disabled={!driveIdInput[prod.id]}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Link
                        </button>
                      </div>

                      <button
                        onClick={() => openEditProductForm(prod)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                        aria-label="Edit product"
                      >
                        <Edit2 size={15} />
                      </button>

                      <button
                        onClick={async () => {
                          await apiClient.adminDeleteProduct(prod.id);
                          showNotice('success', 'Product archived.');
                          loadAll();
                        }}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 cursor-pointer"
                        aria-label="Archive product"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. ORDERS */}
          {activeTab === 'orders' && data && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-3">Order ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.orders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                          No orders recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.orders.map((o) => (
                        <tr key={o.id}>
                          <td className="px-4 py-3 font-mono text-xs">{o.id}</td>
                          <td className="px-4 py-3 text-xs">{o.user_email}</td>
                          <td className="px-4 py-3 text-xs font-semibold">{o.product_title || o.product_id}</td>
                          <td className="px-4 py-3 font-bold tabular-nums">₹{o.amount}</td>
                          <td className="px-4 py-3 text-xs font-bold uppercase">{o.status}</td>
                          <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                            {o.status === 'paid' && (
                              <>
                                <button
                                  onClick={() => handleOrderOperation(o.id, 'reset_downloads')}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  <RotateCcw size={12} /> Reset DL
                                </button>
                                <button
                                  onClick={() => handleOrderOperation(o.id, 'refund')}
                                  className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                                >
                                  Refund
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. CUSTOMERS */}
          {activeTab === 'customers' && data && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Unlocked Packs</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.customers.map((c) => (
                      <tr key={c.uid}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{c.displayName}</p>
                          <p className="text-xs text-slate-500">{c.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-bold uppercase">{c.role}</td>
                        <td className="px-4 py-3 text-xs font-semibold">{c.status || 'active'}</td>
                        <td className="px-4 py-3 text-xs tabular-nums">{c.purchasedNotes?.length || 0}</td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={async () => {
                              await apiClient.adminUpdateCustomer({
                                userId: c.uid,
                                grantProductId: 'NB-STATIC-GK-2026',
                              });
                              showNotice('success', `Granted Static GK 2026 to ${c.email}`);
                              loadAll();
                            }}
                            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Grant Static GK
                          </button>
                          <button
                            onClick={async () => {
                              await apiClient.adminUpdateCustomer({
                                userId: c.uid,
                                status: c.status === 'suspended' ? 'active' : 'suspended',
                              });
                              showNotice('success', 'Customer status updated.');
                              loadAll();
                            }}
                            className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            {c.status === 'suspended' ? 'Activate' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. COUPONS */}
          {activeTab === 'coupons' && data && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateCoupon}
                className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
              >
                <h2 className="font-bold text-base text-slate-900 dark:text-white">Create / Update Coupon</h2>
                <input
                  type="text"
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Code (e.g. EXAM20)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono uppercase"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={couponType}
                    onChange={(e) => setCouponType(e.target.value as any)}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Flat (₹)</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={couponVal}
                    onChange={(e) => setCouponVal(Number(e.target.value))}
                    placeholder="Value"
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <input
                  type="number"
                  min={0}
                  value={couponMinOrder}
                  onChange={(e) => setCouponMinOrder(Number(e.target.value))}
                  placeholder="Min order INR (0 = none)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-sm cursor-pointer"
                >
                  Save Coupon
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {data.coupons.map((c: any) => (
                  <div
                    key={c.code}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-mono font-bold text-sm text-slate-900 dark:text-white">{c.code}</p>
                      <p className="text-xs text-slate-500">
                        {c.discountType === 'fixed' || c.discount_type === 'fixed'
                          ? `₹${c.discountValue ?? c.discount_value} OFF`
                          : `${c.discountValue ?? c.discount_value}% OFF`}{' '}
                        · Used {c.usedCount ?? c.used_count ?? 0} times
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        await apiClient.adminManageCoupon({ operation: 'delete', code: c.code });
                        showNotice('success', `Coupon ${c.code} deleted.`);
                        loadAll();
                      }}
                      className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. CAMPAIGNS */}
          {activeTab === 'campaigns' && data && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateCampaign}
                className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
              >
                <h2 className="font-bold text-base text-slate-900 dark:text-white">Launch Announcement Campaign</h2>
                <input
                  type="text"
                  required
                  value={campTitle}
                  onChange={(e) => setCampTitle(e.target.value)}
                  placeholder="Banner headline (e.g. Static GK 2026 Offer – ₹99)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <input
                  type="text"
                  value={campProductId}
                  onChange={(e) => setCampProductId(e.target.value)}
                  placeholder="Target Product ID"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                />
                <input
                  type="datetime-local"
                  value={campExpiresAt}
                  onChange={(e) => setCampExpiresAt(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <input
                  type="text"
                  value={campCoupon}
                  onChange={(e) => setCampCoupon(e.target.value.toUpperCase())}
                  placeholder="Optional Coupon Code"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-sm cursor-pointer"
                >
                  Activate Campaign
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {data.campaigns.length === 0 ? (
                  <div className="p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                    No active countdown campaigns yet.
                  </div>
                ) : (
                  data.campaigns.map((cmp: any) => (
                    <div
                      key={cmp.id || cmp.campaign_id}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-bold text-sm text-slate-900 dark:text-white">{cmp.title}</p>
                        <p className="text-xs text-slate-500">
                          Product: {cmp.productId || cmp.product_id} · Ends:{' '}
                          {cmp.expiresAt || cmp.expires_at ? new Date(cmp.expiresAt || cmp.expires_at).toLocaleString('en-IN') : 'Open'}
                        </p>
                      </div>
                      <button
                        onClick={async () => {
                          await apiClient.adminManageCampaign({ operation: 'delete', id: cmp.id || cmp.campaign_id });
                          loadAll();
                        }}
                        className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 7. TICKETS */}
          {activeTab === 'tickets' && data && (
            <div className="space-y-4">
              {data.tickets.length === 0 ? (
                <div className="p-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
                  No support tickets yet.
                </div>
              ) : (
                data.tickets.map((t: any) => {
                  const tid = t.id || t.ticket_id;
                  return (
                    <div
                      key={tid}
                      className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs text-slate-400 mr-2">{tid}</span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white">{t.subject}</span>
                        </div>
                        <span className="text-xs font-bold uppercase text-blue-700 dark:text-blue-400">{t.status}</span>
                      </div>
                      <p className="text-xs text-slate-500">
                        From: {t.name} ({t.email}) {t.orderId || t.order_id ? `· Order: ${t.orderId || t.order_id}` : ''}
                      </p>
                      <p className="text-sm text-slate-700 dark:text-slate-300">{t.message}</p>
                      <div className="flex flex-col sm:flex-row gap-2 pt-2">
                        <input
                          type="text"
                          value={ticketReplies[tid] ?? t.adminReply ?? t.admin_reply ?? ''}
                          onChange={(e) => setTicketReplies({ ...ticketReplies, [tid]: e.target.value })}
                          placeholder="Write reply to customer..."
                          className="flex-grow px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                        />
                        <button
                          onClick={() => handleReplyTicket(tid, 'resolved')}
                          className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          Reply &amp; Resolve
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 8. SETTINGS */}
          {activeTab === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
            >
              <h2 className="font-bold text-lg text-slate-900 dark:text-white">Public Storefront Settings</h2>
              <p className="text-xs text-slate-500">
                Payment secrets (<code>RAZORPAY_KEY_SECRET</code>, <code>RAZORPAY_WEBHOOK_SECRET</code>) are stored
                strictly inside Google Apps Script Properties or server environment variables — never in frontend
                settings.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Brand Tagline</label>
                  <input
                    type="text"
                    value={settingsForm.brand_tagline || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, brand_tagline: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Support Email</label>
                  <input
                    type="email"
                    value={settingsForm.contact_email || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, contact_email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">WhatsApp Number (with country code)</label>
                  <input
                    type="text"
                    value={settingsForm.whatsapp_number || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp_number: e.target.value })}
                    placeholder="e.g. 919876543210"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Default Download Limit</label>
                  <input
                    type="number"
                    min={1}
                    value={settingsForm.download_limit_default ?? 5}
                    onChange={(e) => setSettingsForm({ ...settingsForm, download_limit_default: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Hero Headline</label>
                <input
                  type="text"
                  value={settingsForm.hero_title || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, hero_title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-500 uppercase">Top Announcement Text</label>
                <input
                  type="text"
                  value={settingsForm.announcement_text || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, announcement_text: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settingsForm.announcement_enabled)}
                  onChange={(e) => setSettingsForm({ ...settingsForm, announcement_enabled: e.target.checked })}
                />
                Show top announcement banner
              </label>

              <div>
                <button
                  type="submit"
                  disabled={busyAction === 'save_settings'}
                  className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'save_settings' ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          )}

          {/* 9. APPS SCRIPT BACKEND & AUDIT LOGS */}
          {activeTab === 'backend' && data && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleSaveGasUrl}
                  className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
                >
                  <h2 className="font-bold text-lg text-slate-900 dark:text-white">
                    Google Apps Script Web App Connection
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Deploy the modular files inside <code className="font-mono">/apps-script/</code> to Google Apps
                    Script, run <code className="font-mono">initializeNotesBazaar()</code>, and paste your Web App{' '}
                    <code className="font-mono">/exec</code> URL below. Leave blank to use the local zero-Firebase
                    Node backend.
                  </p>
                  <input
                    type="url"
                    value={gasUrlInput}
                    onChange={(e) => setGasUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono"
                  />
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold text-xs sm:text-sm cursor-pointer"
                    >
                      Save Backend URL
                    </button>
                    <button
                      type="button"
                      onClick={handleInitializeRemoteBackend}
                      disabled={busyAction === 'init_backend'}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
                    >
                      {busyAction === 'init_backend' ? 'Initializing...' : 'Run One-Click Initialize (16 Sheets + Drive)'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setBusyAction('download_gas_bundle');
                        try {
                          const r = await fetch('/api/apps-script-bundle');
                          const json = await r.json();
                          if (!json?.success || !json?.data?.combinedScript) {
                            throw new Error('Open from the Node server or copy files from /apps-script/ directly.');
                          }
                          const blob = new Blob([json.data.combinedScript], { type: 'text/plain;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'NotesBazaar_AllInOne_AppsScript.gs';
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          setTimeout(() => URL.revokeObjectURL(url), 10000);
                          showNotice('success', 'Downloaded NotesBazaar_AllInOne_AppsScript.gs — paste into script.google.com and run initializeNotesBazaar().');
                        } catch (err: any) {
                          showNotice('error', err?.message || 'Unable to download bundle.');
                        } finally {
                          setBusyAction('');
                        }
                      }}
                      disabled={busyAction === 'download_gas_bundle'}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
                    >
                      <Download size={14} /> Download All-in-One .gs
                    </button>
                  </div>
                </form>

                <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs sm:text-sm">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">Live Setup Health</h3>
                  <div className="space-y-2 text-slate-600 dark:text-slate-300">
                    <p>
                      Status:{' '}
                      <strong className={data.setup?.healthy ? 'text-emerald-600' : 'text-amber-600'}>
                        {data.setup?.healthy ? 'Healthy' : 'Attention Needed'}
                      </strong>{' '}
                      ({data.setup?.totalTabs || 16} Sheets)
                    </p>
                    <p>
                      Razorpay Mode: <strong className="uppercase">{data.setup?.razorpayMode || 'demo'}</strong> (
                      {data.setup?.razorpayConfigured ? 'Server Credentials Active' : 'Test/Preview Mode'})
                    </p>
                    <p>
                      Flagship PDF (<code>NB-STATIC-GK-2026</code>):{' '}
                      <strong>{data.setup?.flagshipPdfAttached ? 'Attached & Ready' : 'file_pending'}</strong>
                    </p>
                    {data.setup?.mailRemainingDailyQuota !== undefined && (
                      <p>MailApp Daily Quota Remaining: {data.setup.mailRemainingDailyQuota}</p>
                    )}
                    {data.setup?.spreadsheetUrl && (
                      <a
                        href={data.setup.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-semibold hover:underline"
                      >
                        Open Live Google Sheet <ExternalLink size={13} />
                      </a>
                    )}
                    {data.setup?.privateDriveFolderUrl && (
                      <div>
                        <a
                          href={data.setup.privateDriveFolderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-400 font-semibold hover:underline"
                        >
                          Open Private Drive Folder <ExternalLink size={13} />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 16 Professional Google Sheets Blueprint */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                      <Table2 size={16} className="text-emerald-600" /> Professional Google Sheets Architecture (16 Tabs)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Created automatically &amp; idempotently by <code className="font-mono">initializeNotesBazaar()</code> with live KPI formulas, color-coded tabs, frozen headers, auto-filters, INR formatting, dropdown validations, and status color pills.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {GOOGLE_SHEETS_BLUEPRINT.map((sheet) => (
                    <div
                      key={sheet.name}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: sheet.tabColor }}
                          />
                          <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                            {sheet.name}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono font-semibold text-slate-500 shrink-0">
                          {sheet.columns} cols
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                        {sheet.domain}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {sheet.highlight}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Modular Backend File Checklist with Quick Copy */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <FileText size={16} className="text-blue-600" /> Modular Google Apps Script Files in{' '}
                    <code className="font-mono text-xs">/apps-script/</code>
                  </h3>
                  <span className="text-[11px] text-slate-500">Click any module to copy its source code</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
                  {APPS_SCRIPT_MODULES_LIST.map((mod) => (
                    <button
                      key={mod}
                      type="button"
                      onClick={async () => {
                        try {
                          const r = await fetch('/api/apps-script-bundle');
                          const json = await r.json();
                          const src = json?.data?.files?.[mod];
                          if (!src) throw new Error(`Unable to fetch ${mod} on static host.`);
                          await navigator.clipboard.writeText(src);
                          showNotice('success', `Copied ${mod} (${src.split('\n').length} lines) to clipboard.`);
                        } catch (err: any) {
                          showNotice('error', err?.message || `Could not copy ${mod}.`);
                        }
                      }}
                      className="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer text-left"
                      title={`Copy ${mod}`}
                    >
                      <span className="truncate">{mod}</span>
                      <Copy size={11} className="shrink-0 opacity-60" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Audit Logs */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 font-bold text-sm text-slate-900 dark:text-white">
                  Recent Security &amp; Operations Audit Logs
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                  {data.auditLogs.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">No audit entries yet.</div>
                  ) : (
                    data.auditLogs.map((log) => (
                      <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                        <div>
                          <span className="font-mono font-bold text-blue-700 dark:text-blue-400 mr-2">{log.action}</span>
                          <span className="text-slate-700 dark:text-slate-300">{log.userEmail}</span>
                          {log.details && <span className="text-slate-500 ml-2">— {log.details}</span>}
                        </div>
                        <span className="text-slate-400 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdminDashboard;
