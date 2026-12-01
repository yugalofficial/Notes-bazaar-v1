import React, { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  FileText,
  FolderLock,
  Globe,
  HardDrive,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { DigitalFileAsset } from '../../../types';
import { adminApi } from '../../../utils/adminApi';
import { ConfirmDialog, EmptyState, formatShortDate, KpiCard, StatusLabel } from '../AdminUiPrimitives';

interface FileManagerModuleProps {
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const FileManagerModule: React.FC<FileManagerModuleProps> = ({ onToast }) => {
  const [files, setFiles] = useState<DigitalFileAsset[]>([]);
  const [summary, setSummary] = useState({
    totalFiles: 0,
    totalBytes: 0,
    totalSizeLabel: '0 KB',
    unusedCount: 0,
    privateCount: 0,
    publicCount: 0,
  });
  const [loading, setLoading] = useState(true);

  const [folderFilter, setFolderFilter] = useState<'ALL' | 'private_vault' | 'public_samples' | 'public_covers'>('ALL');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'size_desc' | 'name'>('newest');

  // Uploader state
  const [uploadFolder, setUploadFolder] = useState<'private_vault' | 'public_samples' | 'public_covers'>('private_vault');
  const [uploadCategory, setUploadCategory] = useState('Study Materials');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  // Preview Modal
  const [previewState, setPreviewState] = useState<{
    file: DigitalFileAsset;
    blobUrl: string;
    contentType: string;
  } | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<DigitalFileAsset | null>(null);

  const loadFiles = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listFiles();
      if (res.success && res.data) {
        setFiles(res.data.files);
        setSummary(res.data.summary);
      } else {
        onToast('error', 'Failed to Load Files', res.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFiles();
    return () => {
      if (previewState?.blobUrl) URL.revokeObjectURL(previewState.blobUrl);
    };
  }, []);

  const handleMultiUpload = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setUploadProgress(5);
    try {
      const res = await adminApi.uploadLibraryFiles(arr, uploadFolder, uploadCategory, (pct) => setUploadProgress(pct));
      if (res.success) {
        onToast('success', 'Files Uploaded', res.message);
        await loadFiles();
      } else {
        onToast('error', 'Upload Rejected', res.message);
      }
    } finally {
      setUploadProgress(null);
    }
  };

  const handlePreview = async (file: DigitalFileAsset) => {
    setPreviewLoading(true);
    try {
      if (previewState?.blobUrl) URL.revokeObjectURL(previewState.blobUrl);
      const { url, contentType } = await adminApi.fetchFilePreviewBlobUrl(file.folder, file.storedName);
      setPreviewState({ file, blobUrl: url, contentType });
    } catch (err: any) {
      onToast('error', 'Preview Unavailable', err?.message || 'Unable to load secure file preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files
      .filter((f) => {
        if (folderFilter !== 'ALL' && f.folder !== folderFilter) return false;
        if (unusedOnly && !f.isUnused) return false;
        if (q) {
          const hay = `${f.fileName} ${f.storedName} ${f.category} ${f.fileType} ${f.linkedProductTitles.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'size_desc') return b.sizeBytes - a.sizeBytes;
        if (sortBy === 'name') return a.fileName.localeCompare(b.fileName);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [files, folderFilter, unusedOnly, search, sortBy]);

  return (
    <div className="space-y-5">
      {/* Storage KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total Files" value={summary.totalFiles} sublabel={summary.totalSizeLabel} icon={<HardDrive className="w-4 h-4" />} />
        <KpiCard label="Private Paid Vault" value={summary.privateCount} sublabel="Non-public · Signed access only" icon={<FolderLock className="w-4 h-4" />} />
        <KpiCard label="Public Samples & Covers" value={summary.publicCount} sublabel="Storefront assets" icon={<Globe className="w-4 h-4" />} />
        <KpiCard
          label="Unused / Unlinked Files"
          value={summary.unusedCount}
          sublabel="Eligible for safe cleanup"
          tone={summary.unusedCount > 0 ? 'warning' : 'neutral'}
          onClick={() => setUnusedOnly((u) => !u)}
        />
      </div>

      {/* Drag & Drop Multi-File Uploader */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) handleMultiUpload(e.dataTransfer.files);
        }}
        className={`rounded-lg border-2 border-dashed p-5 transition-colors ${
          dragging
            ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <UploadCloud className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-xs font-semibold">Drag & Drop Multi-File Upload</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Supports PDF, DOC, DOCX, PPT, PPTX, XLSX, ZIP (plus PNG/JPG/WebP for covers). Paid files in Private Vault are never publicly exposed.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value as any)}
              className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
            >
              <option value="private_vault">Private Paid Vault</option>
              <option value="public_samples">Public Free Samples</option>
              <option value="public_covers">Public Cover Images</option>
            </select>
            <input
              type="text"
              value={uploadCategory}
              onChange={(e) => setUploadCategory(e.target.value)}
              placeholder="Folder / Category tag"
              className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs w-40"
            />
            <label className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer">
              Select Files
              <input
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xlsx,.zip,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) handleMultiUpload(e.target.files);
                }}
              />
            </label>
          </div>
        </div>
        {uploadProgress !== null && (
          <div className="mt-3">
            <div className="h-1.5 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-blue-600 transition-all" style={{ width: `${uploadProgress}%` }} />
            </div>
            <div className="text-[11px] text-slate-500 mt-1 tabular-nums">Uploading to {uploadFolder}: {uploadProgress}%</div>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files or linked product..."
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value as any)}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Storage Zones</option>
            <option value="private_vault">Private Vault</option>
            <option value="public_samples">Public Samples</option>
            <option value="public_covers">Public Covers</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
          >
            <option value="newest">Newest First</option>
            <option value="size_desc">Largest First</option>
            <option value="name">Filename A–Z</option>
          </select>
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer pl-1">
            <input type="checkbox" checked={unusedOnly} onChange={(e) => setUnusedOnly(e.target.checked)} />
            <span>Unused files only ({summary.unusedCount})</span>
          </label>
        </div>
      </div>

      {/* File Table */}
      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Scanning private & public storage vaults...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No files match this filter"
          description="Upload digital notes, study packs, or sample previews above."
        />
      ) : (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5 font-medium">File</th>
                  <th className="px-4 py-2.5 font-medium">Zone</th>
                  <th className="px-4 py-2.5 font-medium">Type / Size</th>
                  <th className="px-4 py-2.5 font-medium">Linked Products</th>
                  <th className="px-4 py-2.5 font-medium">Modified</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 max-w-[260px]">
                      <div className="font-medium truncate">{f.fileName}</div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">{f.storedName}</div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusLabel
                        label={f.isPrivate ? 'Private Vault' : f.folder === 'public_samples' ? 'Free Sample' : 'Public Cover'}
                        tone={f.isPrivate ? 'info' : 'neutral'}
                      />
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                      <span className="font-mono font-semibold mr-1.5">{f.fileType}</span>
                      <span className="text-slate-500">{f.sizeLabel}</span>
                    </td>
                    <td className="px-4 py-2.5 max-w-[220px]">
                      {f.isUnused ? (
                        <StatusLabel label="Unused" tone="warning" />
                      ) : (
                        <span className="text-[11px] text-slate-700 dark:text-slate-300 truncate block">
                          {f.linkedProductTitles.join(', ')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 tabular-nums">{formatShortDate(f.updatedAt)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {['PDF', 'PNG', 'JPG', 'JPEG', 'WEBP'].includes(f.fileType.toUpperCase()) && (
                          <button
                            type="button"
                            disabled={previewLoading}
                            onClick={() => handlePreview(f)}
                            title="Authenticated preview"
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!f.isUnused}
                          onClick={() => setDeleteTarget(f)}
                          title={f.isUnused ? 'Delete unused file' : 'Cannot delete file linked to an active product'}
                          className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Authenticated Preview Modal */}
      {previewState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-4xl h-[85vh] flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{previewState.file.fileName}</div>
                <div className="text-[11px] text-slate-500">
                  {previewState.file.folder} · {previewState.file.sizeLabel} · Admin-only authenticated stream
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewState.blobUrl);
                  setPreviewState(null);
                }}
                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center p-2">
              {previewState.contentType.includes('pdf') ? (
                <iframe src={previewState.blobUrl} title={previewState.file.fileName} className="w-full h-full rounded bg-white" />
              ) : (
                <img src={previewState.blobUrl} alt={previewState.file.fileName} className="max-w-full max-h-full object-contain rounded" />
              )}
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title={`Delete unused file "${deleteTarget.fileName}"?`}
          description="This permanently removes the unlinked file from server storage."
          danger
          confirmLabel="Delete File"
          onCancel={() => setDeleteTarget(null)}
          onConfirm={async () => {
            const res = await adminApi.deleteFile(deleteTarget.folder, deleteTarget.storedName);
            if (res.success) {
              onToast('success', 'File Deleted', deleteTarget.fileName);
              await loadFiles();
            } else {
              onToast('error', 'Delete Failed', res.message);
            }
            setDeleteTarget(null);
          }}
        />
      )}
    </div>
  );
};
