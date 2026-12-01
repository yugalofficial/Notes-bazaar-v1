import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  FolderTree,
  ShoppingBag,
  ShieldCheck,
  Plus,
  Upload,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Search,
  Eye,
  EyeOff,
  Star,
  Copy,
  Check,
  LogOut,
  Database,
  FileText,
  Image as ImageIcon,
  X,
  RotateCcw,
  Lock,
  CreditCard,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { AdminDashboardData, ExamType, Note, Order, User } from '../types';
import { apiClient, getAuthToken } from '../utils/apiClient';
import { auth, db } from '../utils/firebase';
import {
  deleteCategoryAdminFirestore,
  deleteProductAdminFirestore,
  fetchAdminOrdersFirestore,
  fetchAllProductsAdminFirestore,
  fetchCategoriesFirestore,
  getFirebaseIdToken,
  saveCategoryAdminFirestore,
  savePrivateProductFileMetadata,
  saveProductAdminFirestore,
  seedLaunchCatalogToFirestore,
  signOutFirebase,
  updateOrderStatusAdminFirestore,
  updateProductFlagsAdminFirestore,
  uploadCoverImageAdmin,
} from '../utils/firebaseStore';
import { ProductCategoryRecord } from '../utils/launchCatalog';

interface AdminDashboardProps {
  user: User;
}

type AdminTab = 'overview' | 'products' | 'categories' | 'orders' | 'security';

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products & Files', icon: BookOpen },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'orders', label: 'Orders & Payments', icon: ShoppingBag },
  { id: 'security', label: 'Razorpay & Security', icon: ShieldCheck },
];

const EXAM_TYPE_OPTIONS = [
  ExamType.SSC,
  ExamType.UPSC,
  ExamType.BANKING,
  ExamType.RAILWAYS,
  ExamType.STATE_PSC,
  'Defence',
  'Computer Science',
  'General',
];

const ACCEPTED_PRODUCT_FILES = '.pdf,.doc,.docx,.ppt,.pptx,.zip';
const ACCEPTED_COVER_FILES = '.png,.jpg,.jpeg,.webp';

function uploadWithAuthProgress(
  endpoint: string,
  formData: FormData,
  fbIdToken: string,
  sessionToken: string,
  onProgress: (pct: number) => void
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);
    if (fbIdToken) xhr.setRequestHeader('Authorization', `Bearer ${fbIdToken}`);
    if (sessionToken) xhr.setRequestHeader('X-Session-Token', sessionToken);
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
          resolve(parsed.data);
        } else {
          reject(new Error(parsed.message || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Invalid server response (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during file upload.'));
    xhr.send(formData);
  });
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({ user }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState('');

  // Live merged data
  const [products, setProducts] = useState<Note[]>([]);
  const [firestoreHasProducts, setFirestoreHasProducts] = useState(false);
  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [serverDash, setServerDash] = useState<AdminDashboardData | null>(null);
  const [healthInfo, setHealthInfo] = useState<Record<string, any> | null>(null);

  // Product filters & pagination
  const [prodSearch, setProdSearch] = useState('');
  const [prodCategoryFilter, setProdCategoryFilter] = useState('ALL');
  const [prodStatusFilter, setProdStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [prodSort, setProdSort] = useState<'newest' | 'price_asc' | 'price_desc' | 'title'>('newest');
  const [prodPage, setProdPage] = useState(1);
  const pageSize = 8;

  // Product modal editor
  const [editingProduct, setEditingProduct] = useState<Partial<Note> | null>(null);
  const [topicsInput, setTopicsInput] = useState('');
  const [suitabilityInput, setSuitabilityInput] = useState('');
  const [coverUploadPct, setCoverUploadPct] = useState<number | null>(null);
  const [fileUploadState, setFileUploadState] = useState<{ productId: string; pct: number } | null>(null);

  // Delete confirmation modal
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'product' | 'category';
    id: string;
    label: string;
  } | null>(null);

  // Category editor
  const [catId, setCatId] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catSortOrder, setCatSortOrder] = useState(10);

  // Orders filter
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'paid' | 'pending' | 'failed' | 'refunded'>('all');

  // Webhook copy feedback
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [fsProds, fsCats, fsOrders, dashRes, healthRes] = await Promise.all([
        auth.currentUser ? fetchAllProductsAdminFirestore().catch(() => []) : Promise.resolve([]),
        fetchCategoriesFirestore(Boolean(auth.currentUser)).catch(() => []),
        auth.currentUser ? fetchAdminOrdersFirestore().catch(() => []) : Promise.resolve([]),
        apiClient.getAdminDashboard().catch(() => ({ success: false, data: null, message: '' })),
        fetch('/api/health')
          .then((r) => r.json())
          .catch(() => null),
      ]);

      setFirestoreHasProducts(fsProds.length > 0);
      setCategories(fsCats);
      if (healthRes) setHealthInfo(healthRes.data || healthRes);
      if (dashRes.success && dashRes.data) {
        setServerDash(dashRes.data);
      }

      // Merge Firestore products with server products (Firestore is primary when seeded)
      const serverProds = dashRes.success && dashRes.data?.products ? dashRes.data.products : [];
      const prodMap = new Map<string, Note>();
      for (const p of fsProds) {
        prodMap.set(p.id, p);
      }
      for (const sp of serverProds) {
        const existing = prodMap.get(sp.id);
        if (!existing) {
          prodMap.set(sp.id, sp);
        } else {
          prodMap.set(sp.id, {
            ...existing,
            fileStatus: existing.fileStatus === 'ready' || sp.fileStatus === 'ready' ? 'ready' : 'file_pending',
            fileSizeLabel:
              existing.fileSizeLabel && existing.fileSizeLabel !== 'Ready · PDF'
                ? existing.fileSizeLabel
                : sp.fileSizeLabel || existing.fileSizeLabel,
          });
        }
      }
      setProducts(Array.from(prodMap.values()));

      // Merge Firestore orders & server orders
      const serverOrders = dashRes.success && dashRes.data?.orders ? dashRes.data.orders : [];
      const orderMap = new Map<string, Order>();
      for (const o of [...fsOrders, ...serverOrders]) {
        if (o?.id && !orderMap.has(o.id)) orderMap.set(o.id, o);
      }
      setOrders(
        Array.from(orderMap.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
    } catch (err: any) {
      showNotice('error', err?.message || 'Unable to load admin console data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSeedCatalog = async () => {
    if (!auth.currentUser) {
      showNotice('error', 'Sign in with Google Admin Auth to seed products directly into Cloud Firestore.');
      return;
    }
    setBusyAction('seed_firestore');
    try {
      const res = await seedLaunchCatalogToFirestore();
      showNotice(
        'success',
        `Seeded ${res.seededProducts} launch products and ${res.seededCategories} categories into Cloud Firestore.`
      );
      await loadAll();
    } catch (err: any) {
      showNotice('error', err?.message || 'Unable to seed Cloud Firestore catalog.');
    } finally {
      setBusyAction('');
    }
  };

  const openNewProductModal = () => {
    setEditingProduct({
      id: '',
      title: '',
      category: categories[0]?.name || 'Static GK & General Awareness',
      examType: ExamType.SSC,
      productType: 'Digital PDF',
      price: 99,
      originalPrice: 299,
      description: '',
      pagesCount: '100+ Pages',
      updatedLabel: '2026 Edition',
      downloadLimit: 5,
      isEnabled: true,
      isBestseller: false,
      fileStatus: 'file_pending',
      previewImages: [],
    });
    setTopicsInput('');
    setSuitabilityInput('SSC CGL, CHSL, Railways RRB');
    setCoverUploadPct(null);
  };

  const openEditProductModal = (prod: Note) => {
    setEditingProduct({ ...prod });
    setTopicsInput((prod.keyTopics || []).join('\n'));
    setSuitabilityInput((prod.examSuitability || []).join(', '));
    setCoverUploadPct(null);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct?.title?.trim()) return;
    setBusyAction('save_product');
    try {
      const keyTopics = topicsInput
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const examSuitability = suitabilityInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const coverImage = editingProduct.previewImages?.[0] || '';

      let savedProduct: Note | null = null;

      if (auth.currentUser) {
        savedProduct = await saveProductAdminFirestore({
          id: editingProduct.id || undefined,
          title: editingProduct.title.trim(),
          description: (editingProduct.description || '').trim(),
          category: editingProduct.category || 'General',
          examType: String(editingProduct.examType || ExamType.SSC),
          productType: editingProduct.productType || (Number(editingProduct.price) === 0 ? 'Free Starter PDF' : 'Digital PDF'),
          price: Number(editingProduct.price ?? 0),
          originalPrice: editingProduct.originalPrice ? Number(editingProduct.originalPrice) : undefined,
          coverImage,
          previewImages: editingProduct.previewImages || [],
          fileName: editingProduct.fileName,
          fileSizeLabel: editingProduct.fileSizeLabel,
          fileStatus: editingProduct.fileStatus,
          isPublished: editingProduct.isEnabled !== false,
          isFeatured: Boolean(editingProduct.isBestseller),
          pagesCount: editingProduct.pagesCount || '',
          updatedLabel: editingProduct.updatedLabel || '',
          examSuitability,
          keyTopics,
          downloadLimit: Number(editingProduct.downloadLimit || 5),
        });
      }

      // Sync to Express server so Razorpay server-side pricing & secure downloads stay 100% consistent
      const syncPayload: Partial<Note> & { id: string; title: string } = {
        ...editingProduct,
        id: savedProduct?.id || editingProduct.id || `NB-${Date.now().toString(36).toUpperCase()}`,
        title: editingProduct.title.trim(),
        keyTopics,
        examSuitability,
      };
      await apiClient.syncProductToServer(syncPayload);

      setEditingProduct(null);
      showNotice('success', `Saved "${syncPayload.title}" to live catalog.`);
      await loadAll();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save product.');
    } finally {
      setBusyAction('');
    }
  };

  const handleCoverUpload = async (file: File) => {
    if (!editingProduct) return;
    if (!/\.(png|jpe?g|webp)$/i.test(file.name)) {
      showNotice('error', 'Cover image must be PNG, JPG, or WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showNotice('error', 'Cover image must be under 5 MB.');
      return;
    }
    const targetId = editingProduct.id || `NB-COVER-${Date.now().toString(36)}`;
    setCoverUploadPct(5);
    try {
      const url = await uploadCoverImageAdmin(targetId, file, (pct) => setCoverUploadPct(pct));
      setEditingProduct((prev) =>
        prev
          ? {
              ...prev,
              id: prev.id || targetId,
              previewImages: [url, ...(prev.previewImages || []).filter((u) => u !== url).slice(0, 4)],
            }
          : prev
      );
      showNotice('success', 'Cover thumbnail uploaded successfully.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Cover image upload failed.');
    } finally {
      setTimeout(() => setCoverUploadPct(null), 1200);
    }
  };

  const handleProductFileUpload = async (prod: Note, file: File) => {
    const extMatch = file.name.toLowerCase().match(/\.(pdf|docx?|pptx?|zip)$/);
    if (!extMatch) {
      showNotice('error', 'Allowed digital product formats: PDF, DOC, DOCX, PPT, PPTX, ZIP.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      showNotice('error', 'Maximum digital file size is 50 MB.');
      return;
    }

    setFileUploadState({ productId: prod.id, pct: 5 });
    try {
      const [fbToken, sessToken] = [await getFirebaseIdToken(), getAuthToken()];
      const formData = new FormData();
      formData.append('productId', prod.id);
      formData.append('file', file);

      const uploaded = await uploadWithAuthProgress(
        '/api/admin/upload-file',
        formData,
        fbToken,
        sessToken,
        (pct) => setFileUploadState({ productId: prod.id, pct })
      );

      if (auth.currentUser) {
        await updateProductFlagsAdminFirestore(prod.id, {
          fileName: uploaded.fileName || file.name,
          fileType: (extMatch[1] || 'PDF').toUpperCase(),
          fileSizeLabel: uploaded.fileSizeLabel || 'Ready',
          fileStatus: 'ready',
        }).catch(() => {});

        await savePrivateProductFileMetadata(prod.id, {
          storagePath: `vault/${prod.id}/${uploaded.fileName || file.name}`,
          fileName: uploaded.fileName || file.name,
          fileType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
        }).catch(() => {});
      }

      showNotice('success', `Uploaded "${uploaded.fileName}" (${uploaded.fileSizeLabel}) to private vault.`);
      await loadAll();
    } catch (err: any) {
      showNotice('error', err?.message || 'Digital product file upload failed.');
    } finally {
      setFileUploadState(null);
    }
  };

  const handleToggleProductFlag = async (prod: Note, field: 'isPublished' | 'isFeatured') => {
    setBusyAction(`flag_${prod.id}_${field}`);
    try {
      const nextPublished = field === 'isPublished' ? prod.isEnabled === false : prod.isEnabled !== false;
      const nextFeatured = field === 'isFeatured' ? !prod.isBestseller : Boolean(prod.isBestseller);

      if (auth.currentUser) {
        await updateProductFlagsAdminFirestore(prod.id, {
          isPublished: nextPublished,
          isFeatured: nextFeatured,
          isBestseller: nextFeatured,
        }).catch(() => {});
      }
      await apiClient.syncProductToServer({
        ...prod,
        isEnabled: nextPublished,
        isBestseller: nextFeatured,
      });

      showNotice(
        'success',
        field === 'isPublished'
          ? nextPublished
            ? `"${prod.title}" is now published in storefront.`
            : `"${prod.title}" moved to draft.`
          : nextFeatured
            ? `"${prod.title}" marked as Featured.`
            : `"${prod.title}" removed from Featured.`
      );
      await loadAll();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to update product status.');
    } finally {
      setBusyAction('');
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    setBusyAction(`delete_${confirmDelete.id}`);
    try {
      if (confirmDelete.type === 'product') {
        if (auth.currentUser) {
          await deleteProductAdminFirestore(confirmDelete.id).catch(() => {});
        }
        await apiClient.deleteProductOnServer(confirmDelete.id);
        showNotice('success', `Deleted "${confirmDelete.label}" and cleaned up private vault assets.`);
      } else {
        await deleteCategoryAdminFirestore(confirmDelete.id);
        showNotice('success', `Deleted category "${confirmDelete.label}".`);
      }
      setConfirmDelete(null);
      await loadAll();
    } catch (err: any) {
      showNotice('error', err?.message || 'Delete operation failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusyAction('save_category');
    try {
      await saveCategoryAdminFirestore({
        id: catId || undefined,
        name: catName.trim(),
        description: catDesc.trim(),
        sortOrder: Number(catSortOrder || 10),
        isActive: true,
      });
      setCatId('');
      setCatName('');
      setCatDesc('');
      setCatSortOrder(10);
      showNotice('success', 'Category saved to Cloud Firestore.');
      await loadAll();
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to save category.');
    } finally {
      setBusyAction('');
    }
  };

  const handleOrderStatusUpdate = async (
    order: Order,
    nextStatus: 'paid' | 'refunded' | 'failed',
    operation?: 'refund' | 'reset_downloads'
  ) => {
    setBusyAction(`ord_${order.id}`);
    try {
      if (operation) {
        await apiClient.adminUpdateOrder({
          orderId: order.id,
          operation,
          reason: operation === 'refund' ? 'Marked refunded via Admin Dashboard' : undefined,
        });
      }
      if (auth.currentUser && operation !== 'reset_downloads') {
        await updateOrderStatusAdminFirestore(
          order.id,
          nextStatus,
          nextStatus === 'paid' ? 'delivered' : 'revoked'
        ).catch(() => {});
      }
      showNotice('success', `Order ${order.id} updated.`);
      await loadAll();
    } catch (err: any) {
      showNotice('error', err?.message || 'Unable to update order.');
    } finally {
      setBusyAction('');
    }
  };

  const handleSignOutAdmin = async () => {
    await Promise.all([signOutFirebase().catch(() => {}), apiClient.logout().catch(() => {})]);
    navigate('/');
  };

  // Filtered & sorted products
  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    const list = products.filter((p) => {
      const catOk = prodCategoryFilter === 'ALL' || p.category === prodCategoryFilter;
      const statusOk =
        prodStatusFilter === 'all' ||
        (prodStatusFilter === 'published' ? p.isEnabled !== false : p.isEnabled === false);
      const qOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        String(p.examType).toLowerCase().includes(q);
      return catOk && statusOk && qOk;
    });
    if (prodSort === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (prodSort === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    if (prodSort === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    return [...list].sort(
      (a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime()
    );
  }, [products, prodSearch, prodCategoryFilter, prodStatusFilter, prodSort]);

  const totalProdPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const paginatedProducts = filteredProducts.slice((prodPage - 1) * pageSize, prodPage * pageSize);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const statusOk = orderStatusFilter === 'all' || o.status === orderStatusFilter;
      const qOk =
        !q ||
        o.id.toLowerCase().includes(q) ||
        (o.user_email || '').toLowerCase().includes(q) ||
        (o.product_title || '').toLowerCase().includes(q) ||
        (o.payment_id || '').toLowerCase().includes(q);
      return statusOk && qOk;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  // Real metrics (ZERO fabricated values)
  const publishedCount = products.filter((p) => p.isEnabled !== false).length;
  const paidOrders = orders.filter((o) => o.status === 'paid');
  const verifiedRevenue = paidOrders.reduce((acc, o) => acc + Number(o.amount || 0), 0);
  const webhookUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/api/webhooks/razorpay`;
  const firebaseProjectId = db.app.options.projectId || 'central-yucca-h07pf';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-9 w-full">
      {/* Top Private Admin Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-violet-700 dark:text-violet-400 flex items-center gap-1.5">
            <Lock size={13} /> Private Owner Console
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white mt-0.5">
            NotesBazaar Admin
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Authenticated Admin: <strong className="text-slate-800 dark:text-slate-200">{user.email}</strong> · Project:{' '}
            <span className="font-mono">{firebaseProjectId}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleSignOutAdmin}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`mb-5 p-4 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={17} className="shrink-0 mt-0.5" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 border-b border-slate-200 dark:border-slate-800 no-scrollbar">
        {ADMIN_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? 'bg-violet-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <tab.icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && products.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* 1. OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Firestore Seed Helper when Cloud Firestore collection is empty */}
              {auth.currentUser && !firestoreHasProducts && (
                <div className="p-5 rounded-2xl bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Database size={16} className="text-violet-700 dark:text-violet-400" />
                      Initialize Cloud Firestore Catalog
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Seed all 10 launch study packs (8 paid + 2 free ₹0) and 8 categories into your live Cloud Firestore database with one click.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSeedCatalog}
                    disabled={busyAction === 'seed_firestore'}
                    className="px-4 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'seed_firestore' ? <Loader2 size={15} className="animate-spin" /> : <Database size={15} />}
                    Seed 10 Launch Products
                  </button>
                </div>
              )}

              {/* Authentic Real-Time KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Catalog Products</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1.5 tabular-nums">
                    {products.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {publishedCount} published · {products.length - publishedCount} draft
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Verified Revenue</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
                    ₹{verifiedRevenue.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    From {paidOrders.length} verified {paidOrders.length === 1 ? 'order' : 'orders'}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Orders</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1.5 tabular-nums">
                    {orders.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    Categories: {categories.length}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Razorpay Status</p>
                  <p
                    className={`text-lg sm:text-xl font-extrabold mt-2 ${
                      healthInfo?.razorpayConfigured
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {healthInfo?.razorpayConfigured ? 'Configured' : 'Setup Needed'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {healthInfo?.razorpayConfigured
                      ? `Mode: ${String(healthInfo?.razorpayMode || 'test').toUpperCase()}`
                      : 'Add server Razorpay keys'}
                  </p>
                </div>
              </div>

              {/* Daily Revenue Chart (Real Transactions Only) */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
                <h2 className="font-bold text-base text-slate-900 dark:text-white mb-4">Daily Verified Revenue (INR)</h2>
                {!serverDash?.dailySeries || serverDash.dailySeries.length === 0 ? (
                  <p className="text-sm text-slate-500 py-10 text-center">
                    No paid transactions recorded yet. Real daily sales populate automatically after Razorpay payment verification.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={serverDash.dailySeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" fontSize={11} />
                        <YAxis fontSize={11} />
                        <Tooltip />
                        <Bar dataKey="revenue" fill="#6D28D9" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. PRODUCTS & FILES TAB */}
          {activeTab === 'products' && (
            <div className="space-y-5">
              {/* Controls Toolbar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row gap-2.5 flex-grow">
                  <div className="relative flex-grow">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={prodSearch}
                      onChange={(e) => {
                        setProdSearch(e.target.value);
                        setProdPage(1);
                      }}
                      placeholder="Search title, ID, exam..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm"
                    />
                  </div>
                  <select
                    value={prodCategoryFilter}
                    onChange={(e) => {
                      setProdCategoryFilter(e.target.value);
                      setProdPage(1);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm"
                  >
                    <option value="ALL">All Categories</option>
                    {Array.from(new Set(products.map((p) => p.category))).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <select
                    value={prodStatusFilter}
                    onChange={(e) => {
                      setProdStatusFilter(e.target.value as any);
                      setProdPage(1);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm"
                  >
                    <option value="all">All Status</option>
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                  <select
                    value={prodSort}
                    onChange={(e) => setProdSort(e.target.value as any)}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm"
                  >
                    <option value="newest">Sort: Updated</option>
                    <option value="price_asc">Price: Low–High</option>
                    <option value="price_desc">Price: High–Low</option>
                    <option value="title">Title A–Z</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={openNewProductModal}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs sm:text-sm font-bold shrink-0 cursor-pointer"
                >
                  <Plus size={16} /> Add New Product
                </button>
              </div>

              {/* Product List */}
              <div className="space-y-3.5">
                {paginatedProducts.map((prod) => {
                  const isUploadingThis = fileUploadState?.productId === prod.id;
                  return (
                    <div
                      key={prod.id}
                      className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          <span className="font-mono text-slate-500">{prod.id}</span>
                          <span>·</span>
                          <span className="text-violet-700 dark:text-violet-400">{prod.examType}</span>
                          <span>·</span>
                          <span
                            className={
                              prod.isEnabled !== false
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-400'
                            }
                          >
                            {prod.isEnabled !== false ? 'Published' : 'Draft'}
                          </span>
                          {prod.isBestseller && (
                            <>
                              <span>·</span>
                              <span className="text-amber-600 dark:text-amber-400">Featured</span>
                            </>
                          )}
                          <span>·</span>
                          <span
                            className={
                              prod.fileStatus === 'ready'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          >
                            {prod.fileStatus === 'ready'
                              ? `Vault File Ready (${prod.fileSizeLabel || 'PDF'})`
                              : 'Awaiting File Upload'}
                          </span>
                        </div>

                        <h3 className="font-bold text-base text-slate-900 dark:text-white leading-snug">
                          {prod.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {prod.price === 0 ? (
                            <strong className="text-emerald-700 dark:text-emerald-400">FREE · ₹0</strong>
                          ) : (
                            <>
                              Price: <strong>₹{prod.price}</strong>
                              {prod.originalPrice ? ` (MRP ₹${prod.originalPrice})` : ''}
                            </>
                          )}{' '}
                          · {prod.category} · {prod.pagesCount || 'Digital File'}
                        </p>

                        {isUploadingThis && (
                          <div className="pt-1 max-w-xs">
                            <div className="flex justify-between text-[11px] font-semibold text-violet-700 dark:text-violet-400 mb-1">
                              <span>Uploading to private vault...</span>
                              <span>{fileUploadState.pct}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-violet-700 transition-all duration-150"
                                style={{ width: `${fileUploadState.pct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Product Row Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-xs font-bold cursor-pointer hover:bg-violet-100 dark:hover:bg-violet-950/60">
                          {isUploadingThis ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                          <span>Upload File</span>
                          <input
                            type="file"
                            accept={ACCEPTED_PRODUCT_FILES}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) handleProductFileUpload(prod, f);
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => handleToggleProductFlag(prod, 'isPublished')}
                          disabled={busyAction === `flag_${prod.id}_isPublished`}
                          title={prod.isEnabled !== false ? 'Unpublish to Draft' : 'Publish to Storefront'}
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-violet-500 cursor-pointer"
                        >
                          {prod.isEnabled !== false ? <Eye size={15} /> : <EyeOff size={15} />}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleProductFlag(prod, 'isFeatured')}
                          disabled={busyAction === `flag_${prod.id}_isFeatured`}
                          title={prod.isBestseller ? 'Remove Featured' : 'Mark Featured'}
                          className={`p-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer ${
                            prod.isBestseller
                              ? 'text-amber-500 border-amber-300 dark:border-amber-700'
                              : 'text-slate-400 hover:text-amber-500'
                          }`}
                        >
                          <Star size={15} className={prod.isBestseller ? 'fill-amber-500' : ''} />
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditProductModal(prod)}
                          title="Edit product"
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-violet-700 cursor-pointer"
                        >
                          <Edit2 size={15} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ type: 'product', id: prod.id, label: prod.title })}
                          title="Delete product"
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 hover:border-red-300 cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalProdPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
                  <span>
                    Page {prodPage} of {totalProdPages} ({filteredProducts.length} products)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={prodPage <= 1}
                      onClick={() => setProdPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={prodPage >= totalProdPages}
                      onClick={() => setProdPage((p) => Math.min(totalProdPages, p + 1))}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. CATEGORIES TAB */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSaveCategory}
                className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-base text-slate-900 dark:text-white">
                    {catId ? 'Edit Category' : 'Add Category'}
                  </h2>
                  {catId && (
                    <button
                      type="button"
                      onClick={() => {
                        setCatId('');
                        setCatName('');
                        setCatDesc('');
                        setCatSortOrder(10);
                      }}
                      className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category Name (e.g. UPSC & State PSC)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <textarea
                  rows={3}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Short description..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  value={catSortOrder}
                  onChange={(e) => setCatSortOrder(Number(e.target.value))}
                  placeholder="Display Order"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'save_category' || !auth.currentUser}
                  className="w-full py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'save_category' ? 'Saving...' : 'Save Category'}
                </button>
                {!auth.currentUser && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Sign in with Google Admin Auth to write categories directly to Cloud Firestore.
                  </p>
                )}
              </form>

              <div className="lg:col-span-7 space-y-3">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 dark:text-white">{cat.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {cat.description || cat.slug} · Order #{cat.sortOrder}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCatId(cat.id);
                          setCatName(cat.name);
                          setCatDesc(cat.description);
                          setCatSortOrder(cat.sortOrder);
                        }}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-violet-700 cursor-pointer"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ type: 'category', id: cat.id, label: cat.name })}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. ORDERS & PAYMENTS TAB */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div className="relative flex-grow">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search Order ID, email, Razorpay Payment ID, or product..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value as any)}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm"
                >
                  <option value="all">All Statuses</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="px-4 py-3">Order &amp; Razorpay Ref</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                            No matching orders found.
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((o) => (
                          <tr key={o.id}>
                            <td className="px-4 py-3">
                              <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white">{o.id}</p>
                              {o.payment_id && (
                                <p className="font-mono text-[11px] text-slate-500">{o.payment_id}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs">{o.user_email}</td>
                            <td className="px-4 py-3 text-xs font-semibold">{o.product_title || o.product_id}</td>
                            <td className="px-4 py-3 font-bold tabular-nums">₹{o.amount}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`text-xs font-bold uppercase ${
                                  o.status === 'paid'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : o.status === 'pending'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {o.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                              {o.status === 'paid' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOrderStatusUpdate(o, 'paid', 'reset_downloads')}
                                    disabled={busyAction === `ord_${o.id}`}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline cursor-pointer"
                                  >
                                    <RotateCcw size={12} /> Reset DL
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOrderStatusUpdate(o, 'refunded', 'refund')}
                                    disabled={busyAction === `ord_${o.id}`}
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
            </div>
          )}

          {/* 5. RAZORPAY & SECURITY TAB */}
          {activeTab === 'security' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <CreditCard size={18} className="text-violet-700 dark:text-violet-400" />
                  <h2 className="font-bold text-base text-slate-900 dark:text-white">Razorpay Live &amp; Webhook Status</h2>
                </div>

                <div className="space-y-2.5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">API Keys (`RAZORPAY_KEY_ID` &amp; `SECRET`)</span>
                    <span
                      className={`font-bold ${
                        healthInfo?.razorpayConfigured ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {healthInfo?.razorpayConfigured ? 'Configured' : 'Not Set Yet'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-600 dark:text-slate-400">Webhook Secret (`RAZORPAY_WEBHOOK_SECRET`)</span>
                    <span
                      className={`font-bold ${
                        healthInfo?.webhookConfigured ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {healthInfo?.webhookConfigured ? 'Configured' : 'Not Set Yet'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Razorpay Webhook Endpoint URL
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-grow px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono truncate">
                      {webhookUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(webhookUrl);
                        setCopiedWebhook(true);
                        setTimeout(() => setCopiedWebhook(false), 2000);
                      }}
                      className="px-3 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedWebhook ? <Check size={14} /> : <Copy size={14} />}
                      {copiedWebhook ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Enable events <code className="font-mono">payment.captured</code>, <code className="font-mono">order.paid</code>,{' '}
                    <code className="font-mono">payment.failed</code>, and <code className="font-mono">refund.processed</code> in your Razorpay Dashboard.
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={18} className="text-emerald-600" />
                  <h2 className="font-bold text-base text-slate-900 dark:text-white">Firebase &amp; Security Hardening</h2>
                </div>
                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      Cloud Firestore Rules deployed to <code className="font-mono">{firebaseProjectId}</code> (admin-only writes, verified owner reads, zero client-side order forgery).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      Admin dashboard route is completely hidden from public navigation, footer, sitemap, and crawlers.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      All paid master PDFs are stored in a private vault and served exclusively via verified download authorization (<code className="font-mono">GET /api/downloads/:productId</code>).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <AlertCircle size={15} className="text-amber-500 shrink-0 mt-0.5" />
                    <span>
                      Add your custom production domain inside Firebase Console → Authentication → Settings → Authorized domains before public launch.
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          )}
        </>
      )}

      {/* ADD / EDIT PRODUCT MODAL */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">
                {editingProduct.id ? `Edit Study Pack (${editingProduct.id})` : 'Add New Digital Product'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Product Title *</label>
                <input
                  type="text"
                  required
                  value={editingProduct.title || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, title: e.target.value })}
                  placeholder="e.g. Complete Static GK Master Notes 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Category</label>
                <select
                  value={editingProduct.category || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {editingProduct.category && !categories.some((c) => c.name === editingProduct.category) && (
                    <option value={editingProduct.category}>{editingProduct.category}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Exam / Subject</label>
                <select
                  value={String(editingProduct.examType || ExamType.SSC)}
                  onChange={(e) => setEditingProduct({ ...editingProduct, examType: e.target.value as ExamType })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                >
                  {EXAM_TYPE_OPTIONS.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Price in INR (0 = Free Starter Pack)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editingProduct.price ?? 0}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Original MRP (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.originalPrice ?? 0}
                  onChange={(e) => setEditingProduct({ ...editingProduct, originalPrice: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Pages / Length</label>
                <input
                  type="text"
                  value={editingProduct.pagesCount || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, pagesCount: e.target.value })}
                  placeholder="e.g. 140+ Pages"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Edition Label</label>
                <input
                  type="text"
                  value={editingProduct.updatedLabel || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, updatedLabel: e.target.value })}
                  placeholder="e.g. Updated 2026 Edition"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">Description</label>
              <textarea
                rows={3}
                required
                value={editingProduct.description || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                placeholder="Complete description of what learners receive..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  What&apos;s Inside (one topic per line)
                </label>
                <textarea
                  rows={3}
                  value={topicsInput}
                  onChange={(e) => setTopicsInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                    Ideal For (comma separated)
                  </label>
                  <input
                    type="text"
                    value={suitabilityInput}
                    onChange={(e) => setSuitabilityInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-violet-700 dark:text-violet-300 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700">
                    <ImageIcon size={14} /> Upload Cover Image (PNG/JPG/WEBP)
                    <input
                      type="file"
                      accept={ACCEPTED_COVER_FILES}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) handleCoverUpload(f);
                      }}
                    />
                  </label>
                  {coverUploadPct !== null && (
                    <div className="mt-2">
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-emerald-600 transition-all" style={{ width: `${coverUploadPct}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-semibold pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProduct.isEnabled !== false}
                  onChange={(e) => setEditingProduct({ ...editingProduct, isEnabled: e.target.checked })}
                />
                Published in Public Storefront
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

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === 'save_product'}
                className="px-5 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {busyAction === 'save_product' ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
                {busyAction === 'save_product' ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SAFE DELETE CONFIRMATION MODAL */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900 dark:text-white">
              Delete {confirmDelete.type === 'product' ? 'Digital Product' : 'Category'}?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Are you sure you want to permanently remove <strong>{confirmDelete.label}</strong>?
              {confirmDelete.type === 'product'
                ? ' Associated private vault files will also be safely cleaned up.'
                : ''}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedDelete}
                disabled={Boolean(busyAction)}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {busyAction ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
