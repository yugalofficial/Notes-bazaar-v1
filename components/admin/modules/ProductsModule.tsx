import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  FileUp,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ExamType, type Note, type ProductStatus } from '../../../types';
import type { ProductCategoryRecord } from '../../../utils/launchCatalog';
import { apiClient } from '../../../utils/apiClient';
import { adminApi } from '../../../utils/adminApi';
import { exportRowsToCsv, parseCsvText } from '../../../utils/adminCsv';
import {
  deleteCategoryAdminFirestore,
  deleteProductAdminFirestore,
  saveCategoryAdminFirestore,
  saveProductAdminFirestore,
  uploadCoverImageAdmin,
} from '../../../utils/firebaseStore';
import { ConfirmDialog, EmptyState, formatInr, formatShortDate, StatusLabel } from '../AdminUiPrimitives';

interface ProductsModuleProps {
  products: Note[];
  categories: ProductCategoryRecord[];
  initialSearch?: string;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

const EMPTY_FORM: Partial<Note> = {
  id: '',
  title: '',
  slug: '',
  category: 'Static GK & General Awareness',
  examType: ExamType.SSC,
  productType: 'Digital PDF',
  description: '',
  richDescription: '',
  price: 99,
  originalPrice: 199,
  status: 'published',
  publishAt: '',
  isEnabled: true,
  isArchived: false,
  isBestseller: false,
  isFeatured: false,
  pagesCount: '',
  updatedLabel: '2026 Edition',
  downloadLimit: 5,
  tags: [],
  collections: [],
  examSuitability: [],
  keyTopics: [],
  seoTitle: '',
  metaDescription: '',
  previewImages: [],
};

export const ProductsModule: React.FC<ProductsModuleProps> = ({
  products,
  categories,
  initialSearch = '',
  onRefresh,
  onToast,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ProductStatus>('ALL');
  const [priceFilter, setPriceFilter] = useState<'ALL' | 'FREE' | 'PAID'>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'title'>('newest');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Product Editor Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<'details' | 'media' | 'files' | 'seo'>('details');
  const [form, setForm] = useState<Partial<Note>>(EMPTY_FORM);
  const [tagsText, setTagsText] = useState('');
  const [collectionsText, setCollectionsText] = useState('');
  const [topicsText, setTopicsText] = useState('');
  const [suitabilityText, setSuitabilityText] = useState('');
  const [saving, setSaving] = useState(false);
  const [coverProgress, setCoverProgress] = useState<number | null>(null);
  const [fileProgress, setFileProgress] = useState<number | null>(null);

  // Categories Drawer
  const [catOpen, setCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [catBusy, setCatBusy] = useState(false);

  // CSV Import Modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvPreviewRows, setCsvPreviewRows] = useState<Record<string, string>[]>([]);
  const [csvBusy, setCsvBusy] = useState(false);

  // Confirm Dialog
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    danger?: boolean;
    confirmLabel?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const getProductStatus = (p: Note): ProductStatus => {
    if (p.status) return p.status;
    if (p.isArchived) return 'archived';
    if (p.isEnabled === false) return 'draft';
    return 'published';
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        const st = getProductStatus(p);
        if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
        if (statusFilter !== 'ALL' && st !== statusFilter) return false;
        if (priceFilter === 'FREE' && Number(p.price) !== 0) return false;
        if (priceFilter === 'PAID' && Number(p.price) <= 0) return false;
        if (q) {
          const hay = `${p.id} ${p.title} ${p.category} ${p.examType} ${(p.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime();
      });
  }, [products, search, categoryFilter, statusFilter, priceFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, category: categories[0]?.name || 'Static GK & General Awareness' });
    setTagsText('');
    setCollectionsText('');
    setTopicsText('');
    setSuitabilityText('SSC CGL, CHSL, Railway NTPC');
    setEditorTab('details');
    setEditorOpen(true);
  };

  const openEdit = (p: Note) => {
    setForm({ ...p, status: getProductStatus(p) });
    setTagsText((p.tags || []).join(', '));
    setCollectionsText((p.collections || []).join(', '));
    setTopicsText((p.keyTopics || []).join('\n'));
    setSuitabilityText((p.examSuitability || []).join(', '));
    setEditorTab('details');
    setEditorOpen(true);
  };

  const handleSaveProduct = async () => {
    if (!form.title || !form.title.trim()) {
      onToast('error', 'Product title is required');
      return;
    }
    if (Number(form.price) < 0) {
      onToast('error', 'Price cannot be negative');
      return;
    }
    setSaving(true);
    try {
      const status = (form.status || 'published') as ProductStatus;
      const payload: Record<string, any> = {
        ...form,
        title: form.title.trim(),
        price: Math.max(0, Math.round(Number(form.price || 0))),
        originalPrice: form.originalPrice ? Math.round(Number(form.originalPrice)) : undefined,
        status,
        isEnabled: status === 'published' || status === 'scheduled',
        isArchived: status === 'archived',
        isFeatured: Boolean(form.isFeatured || form.isBestseller),
        isBestseller: Boolean(form.isBestseller || form.isFeatured),
        tags: tagsText.split(',').map((s) => s.trim()).filter(Boolean),
        collections: collectionsText.split(',').map((s) => s.trim()).filter(Boolean),
        keyTopics: topicsText.split('\n').map((s) => s.trim()).filter(Boolean),
        examSuitability: suitabilityText.split(',').map((s) => s.trim()).filter(Boolean),
      };

      const res = await apiClient.adminUpsertProduct(payload);
      if (!res.success) throw new Error(res.message || 'Failed to save product.');

      const savedId = res.data?.product?.id || form.id;
      // Sync to Firestore catalog best-effort
      await saveProductAdminFirestore({
        id: savedId,
        title: payload.title,
        description: payload.description || '',
        category: payload.category || 'General',
        examType: String(payload.examType || 'SSC'),
        productType: payload.productType,
        price: payload.price,
        originalPrice: payload.originalPrice,
        coverImage: payload.previewImages?.[0] || '',
        previewImages: payload.previewImages || [],
        fileName: payload.fileName,
        fileSizeLabel: payload.fileSizeLabel,
        fileStatus: payload.fileStatus === 'ready' ? 'ready' : 'file_pending',
        isPublished: status === 'published',
        isFeatured: payload.isFeatured,
        pagesCount: payload.pagesCount,
        updatedLabel: payload.updatedLabel,
        examSuitability: payload.examSuitability,
        keyTopics: payload.keyTopics,
        downloadLimit: payload.downloadLimit,
      }).catch(() => {});

      onToast('success', form.id ? 'Product Updated' : 'Product Created', `${payload.title} saved.`);
      setEditorOpen(false);
      await onRefresh();
    } catch (err: any) {
      onToast('error', 'Save Failed', err?.message || 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadCover = async (file: File) => {
    const productId = form.id || `NB-${Date.now().toString(36).toUpperCase()}`;
    if (!form.id) setForm((f) => ({ ...f, id: productId }));
    setCoverProgress(5);
    try {
      const url = await uploadCoverImageAdmin(productId, file, (pct) => setCoverProgress(pct));
      setForm((f) => ({
        ...f,
        previewImages: [url, ...(f.previewImages || []).filter((u) => u !== url)],
      }));
      onToast('success', 'Cover Uploaded', file.name);
    } catch (err: any) {
      onToast('error', 'Cover Upload Failed', err?.message || 'Upload rejected.');
    } finally {
      setCoverProgress(null);
    }
  };

  const handleUploadMasterFile = async (file: File) => {
    if (!form.id) {
      onToast('warning', 'Save Product First', 'Save the product metadata once before attaching a private master file.');
      return;
    }
    setFileProgress(5);
    try {
      const res = await adminApi.uploadProductMasterFile(form.id, file, (pct) => setFileProgress(pct));
      if (!res.success) throw new Error(res.message);
      setForm((f) => ({
        ...f,
        fileName: res.data?.fileName || file.name,
        fileSizeLabel: res.data?.fileSizeLabel || 'Ready',
        fileStatus: 'ready',
      }));
      onToast('success', 'Master File Replaced', `${file.name} attached privately. Prior buyer access preserved.`);
      await onRefresh();
    } catch (err: any) {
      onToast('error', 'Master Upload Failed', err?.message || 'Unsupported file or upload error.');
    } finally {
      setFileProgress(null);
    }
  };

  const handleDuplicate = async (productId: string) => {
    const res = await adminApi.duplicateProduct(productId);
    if (res.success) {
      onToast('success', 'Product Duplicated', `Created draft copy ${res.data?.product?.id || ''}.`);
      await onRefresh();
    } else {
      onToast('error', 'Duplicate Failed', res.message);
    }
  };

  const handleDeleteProduct = (p: Note) => {
    setConfirmState({
      open: true,
      title: `Delete "${p.title}"?`,
      description: 'This permanently deletes the product catalog entry. Buyers who already purchased it keep order history.',
      danger: true,
      confirmLabel: 'Delete Product',
      onConfirm: async () => {
        const res = await apiClient.adminDeleteProduct(p.id);
        await deleteProductAdminFirestore(p.id).catch(() => {});
        if (res.success) {
          onToast('success', 'Product Deleted', p.id);
          await onRefresh();
        } else {
          onToast('error', 'Delete Failed', res.message);
        }
      },
    });
  };

  const runBulkAction = (operation: 'publish' | 'unpublish' | 'archive' | 'feature' | 'unfeature' | 'delete') => {
    if (selectedIds.length === 0) return;
    setConfirmState({
      open: true,
      title: `Apply "${operation}" to ${selectedIds.length} product(s)?`,
      description:
        operation === 'delete'
          ? 'Selected products will be permanently removed from the catalog.'
          : `All ${selectedIds.length} selected products will be updated immediately.`,
      danger: operation === 'delete',
      confirmLabel: `Confirm ${operation}`,
      onConfirm: async () => {
        setBulkBusy(true);
        try {
          const res = await adminApi.bulkUpdateProducts(selectedIds, operation);
          if (res.success) {
            onToast('success', 'Bulk Update Complete', res.message);
            setSelectedIds([]);
            await onRefresh();
          } else {
            onToast('error', 'Bulk Update Failed', res.message);
          }
        } finally {
          setBulkBusy(false);
        }
      },
    });
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `notesbazaar-products-${new Date().toISOString().slice(0, 10)}.csv`,
      ['id', 'title', 'category', 'examType', 'productType', 'price', 'originalPrice', 'status', 'fileStatus', 'isBestseller', 'pagesCount', 'description'],
      filtered.map((p) => [
        p.id,
        p.title,
        p.category,
        p.examType,
        p.productType || '',
        p.price,
        p.originalPrice || '',
        getProductStatus(p),
        p.fileStatus,
        p.isBestseller ? 'true' : 'false',
        p.pagesCount || '',
        p.description || '',
      ])
    );
    onToast('success', 'CSV Exported', `${filtered.length} product(s) downloaded.`);
  };

  const handleCsvFileSelect = async (file: File) => {
    const text = await file.text();
    const { rows } = parseCsvText(text);
    setCsvPreviewRows(rows.slice(0, 100));
  };

  const handleRunCsvImport = async () => {
    if (csvPreviewRows.length === 0) return;
    setCsvBusy(true);
    try {
      const res = await adminApi.importProductsCsv(csvPreviewRows);
      if (res.success) {
        onToast(
          'success',
          'CSV Import Finished',
          `${res.data?.imported || 0} created, ${res.data?.updated || 0} updated.${
            res.data?.errors?.length ? ` ${res.data.errors.length} row(s) skipped.` : ''
          }`
        );
        setCsvOpen(false);
        setCsvPreviewRows([]);
        await onRefresh();
      } else {
        onToast('error', 'Import Failed', res.message);
      }
    } finally {
      setCsvBusy(false);
    }
  };

  const handleSaveCategory = async () => {
    if (!newCatName.trim()) return;
    setCatBusy(true);
    try {
      await saveCategoryAdminFirestore({ name: newCatName.trim(), description: newCatDesc.trim(), sortOrder: categories.length + 1 });
      setNewCatName('');
      setNewCatDesc('');
      onToast('success', 'Category Saved');
      await onRefresh();
    } catch (e: any) {
      onToast('error', 'Category Error', e?.message || 'Unable to save category.');
    } finally {
      setCatBusy(false);
    }
  };

  const toggleSelectAllPage = () => {
    const pageIds = paginated.map((p) => p.id);
    const allSelected = pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, ID, tag..."
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Categories</option>
            {Array.from(new Set([...categories.map((c) => c.name), ...products.map((p) => p.category)])).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setPage(1);
            }}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={priceFilter}
            onChange={(e) => {
              setPriceFilter(e.target.value as any);
              setPage(1);
            }}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Pricing</option>
            <option value="PAID">Paid Only</option>
            <option value="FREE">Free (₹0)</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
          >
            <option value="newest">Sort: Recently Updated</option>
            <option value="title">Sort: Title A–Z</option>
            <option value="price_asc">Sort: Price Low–High</option>
            <option value="price_desc">Sort: Price High–Low</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCatOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FolderPlus className="w-3.5 h-3.5" /> Categories
          </button>
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Upload className="w-3.5 h-3.5" /> Import CSV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5" /> Add Product
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-900 dark:text-blue-200">
            <CheckSquare className="w-4 h-4" />
            <span>{selectedIds.length} product(s) selected</span>
            <button type="button" onClick={() => setSelectedIds([])} className="underline text-[11px] ml-1">
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['publish', 'unpublish', 'feature', 'unfeature', 'archive', 'delete'] as const).map((op) => (
              <button
                key={op}
                type="button"
                disabled={bulkBusy}
                onClick={() => runBulkAction(op)}
                className={`rounded border px-2.5 py-1 text-[11px] font-medium capitalize ${
                  op === 'delete'
                    ? 'border-rose-300 text-rose-700 bg-white hover:bg-rose-50 dark:bg-slate-900 dark:border-rose-800 dark:text-rose-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {op}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Product Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No products match your filters"
          description="Try clearing search filters or add a new digital note / study pack."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="rounded-md bg-slate-900 dark:bg-blue-600 text-white px-4 py-2 text-xs font-semibold"
            >
              Create First Product
            </button>
          }
        />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3 py-2.5 w-8">
                    <input
                      type="checkbox"
                      checked={paginated.length > 0 && paginated.every((p) => selectedIds.includes(p.id))}
                      onChange={toggleSelectAllPage}
                      aria-label="Select all on page"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-medium">Product</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-3 py-2.5 font-medium text-right">Price</th>
                  <th className="px-3 py-2.5 font-medium">File</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Updated</th>
                  <th className="px-3 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginated.map((p) => {
                  const st = getProductStatus(p);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                            )
                          }
                          aria-label={`Select ${p.title}`}
                        />
                      </td>
                      <td className="px-3 py-3 max-w-[280px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {p.previewImages?.[0] ? (
                            <img
                              src={p.previewImages[0]}
                              alt={p.title}
                              className="w-8 h-10 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-10 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] font-mono text-slate-400 shrink-0">
                              PDF
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                              {p.title}
                              {(p.isBestseller || p.isFeatured) && (
                                <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 truncate">{p.id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 max-w-[160px] truncate text-slate-600 dark:text-slate-300">{p.category}</td>
                      <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold">{p.price === 0 ? 'Free' : formatInr(p.price)}</div>
                        {p.originalPrice && p.originalPrice > p.price && (
                          <div className="text-[10px] text-slate-400 line-through">{formatInr(p.originalPrice)}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <StatusLabel
                          label={p.fileStatus === 'ready' ? p.fileSizeLabel || 'Ready' : 'Missing file'}
                          tone={p.fileStatus === 'ready' ? 'success' : 'warning'}
                        />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <StatusLabel
                          label={st}
                          tone={st === 'published' ? 'success' : st === 'scheduled' ? 'info' : st === 'draft' ? 'warning' : 'neutral'}
                        />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-slate-500 tabular-nums">
                        {formatShortDate(p.updatedAt || p.createdAt)}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Edit product"
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(p.id)}
                            title="Duplicate as draft"
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p)}
                            title="Delete product"
                            className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="px-2 tabular-nums">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Product Create/Edit Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">{form.id ? `Edit Product — ${form.id}` : 'Add New Digital Product'}</h2>
                <p className="text-[11px] text-slate-500">All updates sync to Express backend and Cloud Firestore.</p>
              </div>
              <button type="button" onClick={() => setEditorOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 border-b border-slate-200 dark:border-slate-800 flex gap-4 text-xs">
              {(
                [
                  ['details', 'Details & Pricing'],
                  ['media', 'Cover & Previews'],
                  ['files', 'Private Files & Versions'],
                  ['seo', 'SEO & Visibility'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setEditorTab(k)}
                  className={`py-2.5 border-b-2 font-medium transition-colors ${
                    editorTab === k
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {editorTab === 'details' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="md:col-span-2">
                      <label className="block font-medium mb-1">Product Title *</label>
                      <input
                        type="text"
                        value={form.title || ''}
                        onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        placeholder="e.g., Static GK Master Notes 2026 (Complete Revision Edition)"
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Category</label>
                      <select
                        value={form.category || ''}
                        onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      >
                        {Array.from(new Set([...categories.map((c) => c.name), form.category || 'Static GK & General Awareness'])).map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Exam Type</label>
                      <select
                        value={form.examType || ExamType.SSC}
                        onChange={(e) => setForm((f) => ({ ...f, examType: e.target.value as ExamType }))}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      >
                        {Object.values(ExamType).map((ex) => (
                          <option key={ex} value={ex}>{ex}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Sale Price (INR — set 0 for Free)</label>
                      <input
                        type="number"
                        min={0}
                        value={form.price ?? 0}
                        onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Original MRP (INR — optional strikethrough)</label>
                      <input
                        type="number"
                        min={0}
                        value={form.originalPrice ?? ''}
                        onChange={(e) => setForm((f) => ({ ...f, originalPrice: e.target.value ? Number(e.target.value) : undefined }))}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Pages / Format Label</label>
                      <input
                        type="text"
                        value={form.pagesCount || ''}
                        onChange={(e) => setForm((f) => ({ ...f, pagesCount: e.target.value }))}
                        placeholder="e.g., 148 Pages · Searchable PDF"
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Edition / Updated Label</label>
                      <input
                        type="text"
                        value={form.updatedLabel || ''}
                        onChange={(e) => setForm((f) => ({ ...f, updatedLabel: e.target.value }))}
                        placeholder="e.g., Updated 2026 Syllabus"
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block font-medium mb-1">Summary Description</label>
                      <textarea
                        rows={3}
                        value={form.description || ''}
                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block font-medium mb-1">Key Topics Covered (one per line)</label>
                      <textarea
                        rows={3}
                        value={topicsText}
                        onChange={(e) => setTopicsText(e.target.value)}
                        placeholder="Indian Polity Articles & Amendments&#10;Modern History Timeline&#10;Important Rivers & National Parks"
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Tags (comma separated)</label>
                      <input
                        type="text"
                        value={tagsText}
                        onChange={(e) => setTagsText(e.target.value)}
                        placeholder="ssc, static-gk, revision"
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1">Exam Suitability (comma separated)</label>
                      <input
                        type="text"
                        value={suitabilityText}
                        onChange={(e) => setSuitabilityText(e.target.value)}
                        placeholder="SSC CGL, CHSL, Railway NTPC"
                        className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                  </div>
                </>
              )}

              {editorTab === 'media' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                    <ImageIcon className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                    <p className="font-medium">Upload Cover Image / Preview Page (PNG, JPG, WebP)</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Uploaded images are added to the product cover & preview gallery.</p>
                    <label className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> Select Image
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadCover(f);
                        }}
                      />
                    </label>
                    {coverProgress !== null && (
                      <div className="mt-3 max-w-xs mx-auto">
                        <div className="h-1.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-blue-600 transition-all" style={{ width: `${coverProgress}%` }} />
                        </div>
                        <span className="text-[10px] text-slate-500 tabular-nums">{coverProgress}% uploading...</span>
                      </div>
                    )}
                  </div>

                  {(form.previewImages || []).length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {(form.previewImages || []).map((url, idx) => (
                        <div key={url} className="relative rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden group">
                          <img src={url} alt={`Preview ${idx + 1}`} className="w-full h-32 object-cover" />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                previewImages: (f.previewImages || []).filter((u) => u !== url),
                              }))
                            }
                            className="absolute top-1.5 right-1.5 rounded bg-slate-900/80 text-white p-1"
                          >
                            <X className="w-3 h-3" />
                          </button>
                          {idx === 0 && (
                            <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-900/85 text-white px-1.5 py-0.5 text-[10px]">
                              Primary Cover
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {editorTab === 'files' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold">Current Private Digital File</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {form.fileStatus === 'ready'
                          ? `${form.fileName || 'Attached'} · ${form.fileSizeLabel || 'Ready'} (Served only via verified signed downloads)`
                          : 'No private downloadable master file attached yet.'}
                      </div>
                    </div>
                    <StatusLabel
                      label={form.fileStatus === 'ready' ? 'Vault Protected' : 'Pending Upload'}
                      tone={form.fileStatus === 'ready' ? 'success' : 'warning'}
                    />
                  </div>

                  <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                    <FileUp className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                    <p className="font-medium">Upload or Replace Private Master File</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Allowed: PDF, DOC, DOCX, PPT, PPTX, XLSX, ZIP (max 50MB). Replacing a file keeps version history and preserves all existing buyer entitlements.
                    </p>
                    <label className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> Choose Digital File
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.zip"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadMasterFile(f);
                        }}
                      />
                    </label>
                    {fileProgress !== null && (
                      <div className="mt-3 max-w-xs mx-auto">
                        <div className="h-1.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-emerald-600 transition-all" style={{ width: `${fileProgress}%` }} />
                        </div>
                        <span className="text-[10px] text-slate-500 tabular-nums">{fileProgress}% uploading privately...</span>
                      </div>
                    )}
                  </div>

                  {Array.isArray(form.fileVersions) && form.fileVersions.length > 0 && (
                    <div>
                      <h4 className="font-semibold mb-2">Version History ({form.fileVersions.length})</h4>
                      <div className="rounded-md border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                        {form.fileVersions.map((v) => (
                          <div key={v.version} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                            <div>
                              <span className="font-mono font-semibold mr-2">v{v.version}</span>
                              <span>{v.fileName}</span>
                              <span className="text-slate-400 ml-2">({v.sizeLabel})</span>
                            </div>
                            <span className="text-slate-500 tabular-nums">{formatShortDate(v.uploadedAt)} · {v.uploadedBy}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {editorTab === 'seo' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium mb-1">Publication Status</label>
                    <select
                      value={form.status || 'published'}
                      onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ProductStatus }))}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    >
                      <option value="published">Published (Visible on Storefront)</option>
                      <option value="draft">Draft (Hidden)</option>
                      <option value="scheduled">Scheduled (Publish at future date)</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Schedule Publication Date/Time</label>
                    <input
                      type="datetime-local"
                      value={form.publishAt ? form.publishAt.slice(0, 16) : ''}
                      onChange={(e) => setForm((f) => ({ ...f, publishAt: e.target.value ? new Date(e.target.value).toISOString() : '' }))}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Download Limit per Buyer</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={form.downloadLimit ?? 5}
                      onChange={(e) => setForm((f) => ({ ...f, downloadLimit: Number(e.target.value) }))}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Collections (comma separated)</label>
                    <input
                      type="text"
                      value={collectionsText}
                      onChange={(e) => setCollectionsText(e.target.value)}
                      placeholder="Bestsellers, SSC Starter Bundle"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-6 py-1">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(form.isFeatured || form.isBestseller)}
                        onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked, isBestseller: e.target.checked }))}
                      />
                      <span>Feature in Homepage Featured & Bestsellers</span>
                    </label>
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Custom URL Slug</label>
                    <input
                      type="text"
                      value={form.slug || ''}
                      onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                      placeholder="static-gk-master-notes-2026"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">SEO Page Title</label>
                    <input
                      type="text"
                      value={form.seoTitle || ''}
                      onChange={(e) => setForm((f) => ({ ...f, seoTitle: e.target.value }))}
                      placeholder="Defaults to product title"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-medium mb-1">SEO Meta Description</label>
                    <textarea
                      rows={2}
                      value={form.metaDescription || ''}
                      onChange={(e) => setForm((f) => ({ ...f, metaDescription: e.target.value }))}
                      placeholder="Concise search snippet (max 160 chars)"
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-md border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveProduct}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {form.id ? 'Save Changes' : 'Create Product'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {csvOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Validated CSV Product Import</h3>
              <button type="button" onClick={() => setCsvOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-400">
                Upload a CSV file with columns: <code className="font-mono">title, category, examType, price, originalPrice, description, status</code>. Existing IDs update in place; new rows create draft/published products.
              </p>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleCsvFileSelect(f);
                }}
                className="block w-full text-xs"
              />
              {csvPreviewRows.length > 0 && (
                <div className="rounded border border-slate-200 dark:border-slate-700 p-3 max-h-48 overflow-auto">
                  <div className="font-semibold mb-1">{csvPreviewRows.length} row(s) parsed ready for validation:</div>
                  {csvPreviewRows.slice(0, 5).map((r, i) => (
                    <div key={i} className="text-[11px] font-mono truncate text-slate-600 dark:text-slate-400">
                      {i + 1}. {r.title || '(missing title)'} — ₹{r.price || 0} ({r.category || 'General'})
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setCsvOpen(false)} className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={csvPreviewRows.length === 0 || csvBusy}
                onClick={handleRunCsvImport}
                className="inline-flex items-center gap-1.5 rounded bg-slate-900 dark:bg-blue-600 text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                {csvBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Import {csvPreviewRows.length} Row(s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Categories Drawer */}
      {catOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Manage Product Categories</h3>
              <button type="button" onClick={() => setCatOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4 flex-1 overflow-y-auto text-xs">
              <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 p-3.5">
                <div className="font-semibold">Add New Category</div>
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category name (e.g., Banking Quantitative Aptitude)"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Short description"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <button
                  type="button"
                  disabled={catBusy || !newCatName.trim()}
                  onClick={handleSaveCategory}
                  className="rounded bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 font-semibold disabled:opacity-50"
                >
                  {catBusy ? 'Saving...' : 'Add Category'}
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {categories.map((cat) => (
                  <div key={cat.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{cat.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{cat.description || cat.slug}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteCategoryAdminFirestore(cat.id).catch(() => {});
                        onToast('info', 'Category Removed', cat.name);
                        await onRefresh();
                      }}
                      className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          danger={confirmState.danger}
          confirmLabel={confirmState.confirmLabel}
          onCancel={() => setConfirmState(null)}
          onConfirm={async () => {
            await confirmState.onConfirm();
            setConfirmState(null);
          }}
        />
      )}
    </div>
  );
};
