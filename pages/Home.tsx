import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ShieldCheck,
  Download,
  CreditCard,
  CheckCircle2,
  ChevronDown,
  FileText,
  Sparkles,
  Lock,
  Search,
  Gift,
} from 'lucide-react';
import { CmsContentData, Note, SiteSettings, ExamType } from '../types';
import { apiClient, getCachedUser } from '../utils/apiClient';
import { adminApi } from '../utils/adminApi';
import { BUILTIN_CATALOG_NOTES } from '../utils/appScriptService';
import { getSafePreviewImages } from '../utils/sampleNotesPages';
import ProductCard from '../components/ProductCard';

const FAQS = [
  {
    q: 'How do I receive my PDF notes after completing payment?',
    a: 'As soon as Razorpay verifies your payment on our server, your study pack unlocks automatically inside your My Library dashboard and an order confirmation email with access instructions is sent to your registered email.',
  },
  {
    q: 'Which payment methods are supported on NotesBazaar?',
    a: 'We use official Razorpay Checkout supporting UPI (GPay, PhonePe, Paytm, BHIM), Debit & Credit Cards, NetBanking, and popular Indian wallets.',
  },
  {
    q: 'Can I read the PDF notes on my phone, tablet, and laptop?',
    a: 'Yes. All NotesBazaar study packs are delivered in standard high-clarity PDF format compatible with Android, iOS, iPad, Windows, and macOS PDF readers.',
  },
  {
    q: 'What if money is debited during UPI checkout but the page closes?',
    a: 'Do not worry. Open My Orders in your dashboard and click "Check Payment Status", or contact support with your Order ID. Our server reconciles directly with Razorpay API to unlock verified orders automatically.',
  },
];

const EXAM_HUBS = [
  { href: `/shop?exam=${encodeURIComponent(ExamType.SSC)}`, title: 'SSC CGL · CHSL · MTS', subtitle: 'Static GK, Quant & Revision Packs' },
  { href: `/shop?exam=${encodeURIComponent(ExamType.UPSC)}`, title: 'UPSC & State PSC', subtitle: 'Polity, Modern History & Geography' },
  { href: `/shop?exam=${encodeURIComponent(ExamType.BANKING)}`, title: 'Banking & Railways', subtitle: 'Reasoning Puzzles & RRB Science' },
  { href: '/shop?exam=Computer%20Science', title: 'CS Core & Coding', subtitle: 'DSA, DBMS, OS, Python & SQL' },
];

const Home: React.FC = () => {
  const navigate = useNavigate();
  const [notes, setNotes] = useState<Note[]>(BUILTIN_CATALOG_NOTES);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [cms, setCms] = useState<CmsContentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroSearch, setHeroSearch] = useState('');
  const currentUser = getCachedUser();
  const ownedIds = new Set(currentUser?.purchasedNotes || []);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroSearch.trim();
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.getProducts(),
      apiClient.getPublicSettings(),
      adminApi.getPublishedCms(),
    ])
      .then(([catalog, pubSettings, publishedCms]) => {
        if (!active) return;
        if (catalog.length > 0) setNotes(catalog);
        setSettings(pubSettings);
        if (publishedCms) setCms(publishedCms);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const flagship =
    notes.find((n) => n.id === 'NB-STATIC-GK-2026' || n.id === 'prod_static_gk_2026') || notes[0];
  const flagshipPreview = flagship
    ? getSafePreviewImages(flagship.examType, flagship.previewImages, flagship.title)[0]
    : '';
  const paidNotes = notes.filter((n) => n.price > 0);
  const freeNotes = notes.filter((n) => n.price === 0);

  return (
    <div className="w-full overflow-x-clip">
      {cms?.announcementEnabled && cms.announcementText && (
        <div className="bg-slate-900 text-amber-200 text-center text-xs sm:text-sm font-medium px-4 py-2 border-b border-white/10">
          {cms.announcementText}
        </div>
      )}
      {/* Editorial Hero Section */}
      <section className="relative bg-gradient-to-br from-[#1E1348] via-[#2E1065] to-[#4C1D95] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.16em] text-amber-300">
                NotesBazaar · {settings?.brand_tagline || 'Your Success Partner'}
              </p>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold font-heading tracking-tight leading-[1.12] text-white">
                {cms?.heroTitle || settings?.hero_title || 'Exam-Ready Digital Notes Built for Faster Revision'}
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
                {cms?.heroSubtitle ||
                  settings?.hero_subtitle ||
                  'Concise, syllabus-aligned PDF study packs for SSC, Railways, Banking, and State PSC exams—verified via Razorpay with instant access inside your personal library.'}
              </p>

              <form onSubmit={handleHeroSearch} className="max-w-xl">
                <div className="flex items-center bg-white/10 backdrop-blur-md border border-white/20 rounded-xl p-1.5 focus-within:border-amber-300/80 transition-colors">
                  <Search size={18} className="text-slate-300 ml-3 shrink-0" />
                  <input
                    type="search"
                    value={heroSearch}
                    onChange={(e) => setHeroSearch(e.target.value)}
                    placeholder="Search Static GK, UPSC Polity, DSA, Python, SSC Maths..."
                    className="w-full bg-transparent px-3 py-2 text-sm text-white placeholder-slate-300/80 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm transition-colors shrink-0 cursor-pointer"
                  >
                    Search
                  </button>
                </div>
              </form>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
                <Link
                  to={flagship ? `/product/${flagship.id}` : '/shop'}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm sm:text-base transition-colors shadow-lg shadow-amber-500/20"
                >
                  Get Static GK 2026 · ₹{flagship?.price ?? 99}
                  <ArrowRight size={17} />
                </Link>
                <Link
                  to="/shop?price=free"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/15 font-semibold text-sm sm:text-base transition-colors"
                >
                  <Gift size={17} /> Free Starter Packs (₹0)
                </Link>
              </div>

              {/* Clean unboxed trust strip */}
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs sm:text-sm text-slate-300 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck size={16} className="text-emerald-400 shrink-0" /> Server-Verified Razorpay Payments
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Download size={16} className="text-sky-400 shrink-0" /> Instant Library PDF Unlock
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock size={16} className="text-amber-300 shrink-0" /> Protected Private Delivery
                </span>
              </div>
            </div>

            {/* Flagship Product Showcase Card */}
            {flagship && (
              <div className="lg:col-span-5">
                <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden">
                  <Link
                    to={`/product/${flagship.id}`}
                    className="relative block aspect-[16/10] bg-slate-100 dark:bg-slate-800 overflow-hidden border-b border-slate-100 dark:border-slate-800"
                  >
                    <img
                      src={flagshipPreview}
                      alt={flagship.title}
                      className="w-full h-full object-cover object-top hover:scale-[1.03] transition-transform duration-500"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#0B1F3A]/90 text-amber-300 text-[11px] font-bold">
                      Flagship Edition
                    </span>
                    {flagship.originalPrice && flagship.originalPrice > flagship.price && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-extrabold tabular-nums">
                        {Math.round(((flagship.originalPrice - flagship.price) / flagship.originalPrice) * 100)}% OFF
                      </span>
                    )}
                  </Link>
                  <div className="p-5 sm:p-6 space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-violet-700 dark:text-violet-400 mb-1">
                        {flagship.examType} · {flagship.pagesCount || '170+ Pages'} · Digital PDF
                      </p>
                      <h2 className="text-lg sm:text-xl font-bold font-heading text-slate-900 dark:text-white leading-snug">
                        {flagship.title}
                      </h2>
                    </div>

                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {(flagship.keyTopics || []).slice(0, 3).map((topic, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{topic}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                            ₹{flagship.price}
                          </span>
                          {flagship.originalPrice && (
                            <span className="text-sm text-slate-400 line-through tabular-nums">
                              ₹{flagship.originalPrice}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {flagship.updatedLabel || 'Updated exam edition'}
                        </p>
                      </div>
                      <Link
                        to={`/product/${flagship.id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-semibold text-sm transition-colors shrink-0 shadow-xs"
                      >
                        Inspect Notes <ArrowRight size={15} />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Exam Hubs Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {EXAM_HUBS.map((hub) => (
            <Link
              key={hub.title}
              to={hub.href}
              className="group p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-violet-500/50 hover:shadow-md transition-all flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white group-hover:text-violet-700 dark:group-hover:text-violet-400 transition-colors truncate">
                  {hub.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{hub.subtitle}</p>
              </div>
              <ArrowRight
                size={16}
                className="text-slate-400 group-hover:text-violet-600 group-hover:translate-x-0.5 transition-all shrink-0"
              />
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Catalog Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-violet-700 dark:text-violet-400 mb-1.5">
              Curated Digital Library
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight">
              Exam-Oriented PDF Study Packs
            </h2>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-700 dark:text-violet-400 hover:underline self-start sm:self-auto"
          >
            View All Study Packs <ArrowRight size={16} />
          </Link>
        </div>

        {loading && notes.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-96 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(paidNotes.length > 0 ? paidNotes : notes).slice(0, 6).map((note) => (
              <ProductCard key={note.id} note={note} owned={ownedIds.has(note.id)} />
            ))}
          </div>
        )}
      </section>

      {/* Free Launch Starter Packs Section */}
      {freeNotes.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="rounded-3xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400 mb-1 inline-flex items-center gap-1.5">
                  <Gift size={14} /> Free Starter Resources · ₹0
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold font-heading text-slate-900 dark:text-white">
                  Try Our Notes Free Before You Buy
                </h2>
              </div>
              <Link
                to="/shop?price=free"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                All Free PDFs <ArrowRight size={15} />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {freeNotes.slice(0, 2).map((note) => (
                <ProductCard key={note.id} note={note} owned={ownedIds.has(note.id)} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* How It Works */}
      <section className="bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800/80 py-14 sm:py-16 mt-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-bold uppercase tracking-widest text-violet-700 dark:text-violet-400 mb-1.5">
              Fast &amp; Transparent Fulfillment
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white">
              From Checkout to Revision in Under 60 Seconds
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                icon: FileText,
                title: 'Inspect Sample Pages',
                desc: 'Review the syllabus coverage, exam suitability, and high-resolution sample note pages before purchasing.',
              },
              {
                step: '02',
                icon: CreditCard,
                title: 'Verified Razorpay Checkout',
                desc: 'Complete payment securely via UPI, Cards, or NetBanking with server-side cryptographic verification.',
              },
              {
                step: '03',
                icon: Download,
                title: 'Instant Email & Library Access',
                desc: 'Your verified PDF is emailed automatically and unlocked immediately in My Library with invoice details.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-400 flex items-center justify-center">
                    <item.icon size={20} />
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-400">{item.step}</span>
                </div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">{item.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="text-center mb-8">
          <p className="text-xs font-bold uppercase tracking-widest text-violet-700 dark:text-violet-400 mb-1.5">
            Common Questions
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold font-heading text-slate-900 dark:text-white">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-sm sm:text-base text-slate-900 dark:text-white cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={18}
                    className={`text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800/80 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom CTA */}
        <div className="mt-12 p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-[#1E1348] to-[#4C1D95] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-amber-300 text-xs font-bold uppercase tracking-wider">
              <Sparkles size={14} /> Ready to streamline your revision?
            </div>
            <h3 className="text-xl sm:text-2xl font-bold font-heading">
              Explore structured exam notes built for speed.
            </h3>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors shrink-0 w-full sm:w-auto"
          >
            Browse All Notes <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
};

export default Home;
