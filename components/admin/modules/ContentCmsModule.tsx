import React, { useEffect, useState } from 'react';
import { Eye, Globe, Loader2, Plus, Save, Send, Trash2, X } from 'lucide-react';
import type { CmsContentData, CmsState } from '../../../types';
import { adminApi } from '../../../utils/adminApi';
import { formatDateTime, StatusLabel } from '../AdminUiPrimitives';

interface ContentCmsModuleProps {
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', title: string, description?: string) => void;
}

export const ContentCmsModule: React.FC<ContentCmsModuleProps> = ({ onToast }) => {
  const [cmsState, setCmsState] = useState<CmsState | null>(null);
  const [draft, setDraft] = useState<CmsContentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sectionTab, setSectionTab] = useState<'hero' | 'headings' | 'faqs' | 'policies' | 'contact'>('hero');

  const loadCms = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getCmsState();
      if (res.success && res.data) {
        setCmsState(res.data);
        setDraft(res.data.draft);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCms();
  }, []);

  const validateDraft = (d: CmsContentData): string | null => {
    if (!d.heroTitle.trim()) return 'Hero headline cannot be empty.';
    if (!d.supportEmail.trim() || !d.supportEmail.includes('@')) return 'Please enter a valid support contact email.';
    return null;
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    const err = validateDraft(draft);
    if (err) {
      onToast('error', 'Validation Error', err);
      return;
    }
    setSaving(true);
    try {
      const res = await adminApi.saveCmsDraft(draft);
      if (res.success && res.data) {
        setCmsState(res.data);
        onToast('success', 'Draft Saved', 'Changes are staged in draft and not yet visible on the public website.');
      } else {
        onToast('error', 'Save Failed', res.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!draft) return;
    const err = validateDraft(draft);
    if (err) {
      onToast('error', 'Validation Error', err);
      return;
    }
    setPublishing(true);
    try {
      const res = await adminApi.publishCms(draft);
      if (res.success && res.data) {
        setCmsState(res.data);
        setPreviewOpen(false);
        onToast('success', 'Website Content Published', 'Live storefront now reflects your published copy.');
      } else {
        onToast('error', 'Publish Failed', res.message);
      }
    } finally {
      setPublishing(false);
    }
  };

  if (loading || !draft) {
    return (
      <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading Website Content Manager...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Status & Publish Bar */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <Globe className="w-4 h-4 text-blue-600" />
          <span className="font-semibold">Storefront CMS</span>
          <StatusLabel
            label={cmsState?.hasUnpublishedChanges ? 'Unpublished Draft Changes' : 'Published & Live'}
            tone={cmsState?.hasUnpublishedChanges ? 'warning' : 'success'}
          />
          {cmsState?.publishedAt && (
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              Last published {formatDateTime(cmsState.publishedAt)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Eye className="w-3.5 h-3.5" /> Preview Changes
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Draft
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50"
          >
            {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Publish to Website
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['hero', 'Hero & Announcement'],
            ['headings', 'Section Headings'],
            ['faqs', `FAQs (${draft.faqs.length})`],
            ['policies', 'About & Policies'],
            ['contact', 'Contact & Footer'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSectionTab(k)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
              sectionTab === k
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Editor Card */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs space-y-4">
        {sectionTab === 'hero' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 flex items-center justify-between rounded-md border border-slate-200 dark:border-slate-800 p-3">
              <div>
                <div className="font-semibold">Top Announcement Banner</div>
                <div className="text-[11px] text-slate-500">Show an optional announcement strip across the storefront header.</div>
              </div>
              <input
                type="checkbox"
                checked={draft.announcementEnabled}
                onChange={(e) => setDraft({ ...draft, announcementEnabled: e.target.checked })}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium mb-1">Announcement Text</label>
              <input
                type="text"
                value={draft.announcementText}
                onChange={(e) => setDraft({ ...draft, announcementText: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium mb-1">Hero Headline *</label>
              <input
                type="text"
                value={draft.heroTitle}
                onChange={(e) => setDraft({ ...draft, heroTitle: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium mb-1">Hero Subtitle</label>
              <textarea
                rows={3}
                value={draft.heroSubtitle}
                onChange={(e) => setDraft({ ...draft, heroSubtitle: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Primary CTA Button Label</label>
              <input
                type="text"
                value={draft.heroPrimaryCta}
                onChange={(e) => setDraft({ ...draft, heroPrimaryCta: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Secondary CTA Button Label</label>
              <input
                type="text"
                value={draft.heroSecondaryCta}
                onChange={(e) => setDraft({ ...draft, heroSecondaryCta: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>
        )}

        {sectionTab === 'headings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium mb-1">Featured Collection Heading</label>
              <input
                type="text"
                value={draft.featuredSectionTitle}
                onChange={(e) => setDraft({ ...draft, featuredSectionTitle: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Bestsellers Section Heading</label>
              <input
                type="text"
                value={draft.bestsellerSectionTitle}
                onChange={(e) => setDraft({ ...draft, bestsellerSectionTitle: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Latest Uploads Heading</label>
              <input
                type="text"
                value={draft.latestSectionTitle}
                onChange={(e) => setDraft({ ...draft, latestSectionTitle: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Hero Eyebrow / Tagline</label>
              <input
                type="text"
                value={draft.heroEyebrow}
                onChange={(e) => setDraft({ ...draft, heroEyebrow: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>
        )}

        {sectionTab === 'faqs' && (
          <div className="space-y-3">
            {draft.faqs.map((faq, idx) => (
              <div key={faq.id} className="rounded-md border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[11px] text-slate-500">FAQ #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, faqs: draft.faqs.filter((f) => f.id !== faq.id) })}
                    className="text-rose-600 p-1 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={faq.question}
                  onChange={(e) => {
                    const next = [...draft.faqs];
                    next[idx] = { ...faq, question: e.target.value };
                    setDraft({ ...draft, faqs: next });
                  }}
                  placeholder="Question"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-medium"
                />
                <textarea
                  rows={2}
                  value={faq.answer}
                  onChange={(e) => {
                    const next = [...draft.faqs];
                    next[idx] = { ...faq, answer: e.target.value };
                    setDraft({ ...draft, faqs: next });
                  }}
                  placeholder="Answer"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  faqs: [...draft.faqs, { id: `faq-${Date.now()}`, question: '', answer: '' }],
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Add FAQ Item
            </button>
          </div>
        )}

        {sectionTab === 'policies' && (
          <div className="space-y-4">
            <div>
              <label className="block font-medium mb-1">About NotesBazaar Copy</label>
              <textarea
                rows={3}
                value={draft.aboutBody}
                onChange={(e) => setDraft({ ...draft, aboutBody: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Refund Policy Summary</label>
              <textarea
                rows={3}
                value={draft.refundPolicyContent}
                onChange={(e) => setDraft({ ...draft, refundPolicyContent: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Privacy Policy Summary</label>
              <textarea
                rows={3}
                value={draft.privacyContent}
                onChange={(e) => setDraft({ ...draft, privacyContent: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Terms of Service Summary</label>
              <textarea
                rows={3}
                value={draft.termsContent}
                onChange={(e) => setDraft({ ...draft, termsContent: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>
        )}

        {sectionTab === 'contact' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium mb-1">Support Email *</label>
              <input
                type="email"
                value={draft.supportEmail}
                onChange={(e) => setDraft({ ...draft, supportEmail: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">WhatsApp Support URL / Number</label>
              <input
                type="text"
                value={draft.whatsappUrl}
                onChange={(e) => setDraft({ ...draft, whatsappUrl: e.target.value })}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Telegram Channel URL</label>
              <input
                type="url"
                value={draft.socialLinks?.telegram || ''}
                onChange={(e) => setDraft({ ...draft, socialLinks: { ...draft.socialLinks, telegram: e.target.value } })}
                placeholder="https://t.me/notesbazaar"
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Instagram URL</label>
              <input
                type="url"
                value={draft.socialLinks?.instagram || ''}
                onChange={(e) => setDraft({ ...draft, socialLinks: { ...draft.socialLinks, instagram: e.target.value } })}
                placeholder="https://instagram.com/notesbazaar"
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">YouTube URL</label>
              <input
                type="url"
                value={draft.socialLinks?.youtube || ''}
                onChange={(e) => setDraft({ ...draft, socialLinks: { ...draft.socialLinks, youtube: e.target.value } })}
                placeholder="https://youtube.com/@notesbazaar"
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Draft Preview Before Publishing</h3>
              <button type="button" onClick={() => setPreviewOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4 text-xs max-h-[70vh] overflow-y-auto">
              {draft.announcementEnabled && draft.announcementText && (
                <div className="rounded bg-slate-900 text-white px-3 py-2 text-center font-medium">
                  {draft.announcementText}
                </div>
              )}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-5 bg-slate-50 dark:bg-slate-950">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{draft.heroTitle}</h2>
                <p className="text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">{draft.heroSubtitle}</p>
                <div className="mt-4 flex gap-2">
                  <span className="rounded bg-blue-600 text-white px-3.5 py-1.5 font-semibold">{draft.heroPrimaryCta}</span>
                  <span className="rounded border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 font-medium">{draft.heroSecondaryCta}</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded border border-slate-200 dark:border-slate-800 p-2.5">
                  <div className="text-slate-400">Featured</div>
                  <div className="font-semibold mt-0.5">{draft.featuredSectionTitle}</div>
                </div>
                <div className="rounded border border-slate-200 dark:border-slate-800 p-2.5">
                  <div className="text-slate-400">Bestsellers</div>
                  <div className="font-semibold mt-0.5">{draft.bestsellerSectionTitle}</div>
                </div>
                <div className="rounded border border-slate-200 dark:border-slate-800 p-2.5">
                  <div className="text-slate-400">Latest</div>
                  <div className="font-semibold mt-0.5">{draft.latestSectionTitle}</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500">
                Tagline: {draft.heroEyebrow} · Support: {draft.supportEmail}
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setPreviewOpen(false)} className="rounded border px-3 py-1.5 text-xs">
                Close Preview
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublish}
                className="rounded bg-slate-900 dark:bg-blue-600 text-white px-4 py-1.5 text-xs font-semibold"
              >
                Publish Live Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
