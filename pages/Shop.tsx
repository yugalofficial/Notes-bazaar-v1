import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X, BookOpen } from 'lucide-react';
import { Note, ExamType } from '../types';
import { apiClient, getCachedUser } from '../utils/apiClient';
import { BUILTIN_CATALOG_NOTES } from '../utils/appScriptService';
import ProductCard from '../components/ProductCard';

const EXAM_FILTERS = ['ALL', ExamType.SSC, ExamType.UPSC, ExamType.BANKING, ExamType.RAILWAYS, ExamType.STATE_PSC, 'Computer Science', 'General'];

const Shop: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialExam = searchParams.get('exam') || 'ALL';
  const initialQuery = searchParams.get('q') || '';
  const initialPrice = (searchParams.get('price') === 'free' ? 'free' : searchParams.get('price') === 'paid' ? 'paid' : 'all') as 'all' | 'free' | 'paid';

  const [notes, setNotes] = useState<Note[]>(BUILTIN_CATALOG_NOTES);
  const [loading, setLoading] = useState(true);
  const [selectedExam, setSelectedExam] = useState<string>(initialExam);
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>(initialPrice);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'newest'>('featured');

  const currentUser = getCachedUser();
  const ownedIds = new Set(currentUser?.purchasedNotes || []);

  useEffect(() => {
    const paramExam = searchParams.get('exam');
    const paramQ = searchParams.get('q');
    const paramPrice = searchParams.get('price');
    setSelectedExam(paramExam || 'ALL');
    setPriceFilter(paramPrice === 'free' ? 'free' : paramPrice === 'paid' ? 'paid' : 'all');
    if (paramQ !== null) setSearchQuery(paramQ);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    apiClient
      .getProducts()
      .then((catalog) => {
        if (active && catalog.length > 0) setNotes(catalog);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectExam = (exam: string) => {
    setSelectedExam(exam);
    const next = new URLSearchParams(searchParams);
    if (exam === 'ALL') next.delete('exam');
    else next.set('exam', exam);
    setSearchParams(next, { replace: true });
  };

  const handleSelectPrice = (mode: 'all' | 'free' | 'paid') => {
    setPriceFilter(mode);
    const next = new URLSearchParams(searchParams);
    if (mode === 'all') next.delete('price');
    else next.set('price', mode);
    setSearchParams(next, { replace: true });
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = notes.filter((n) => {
      const examMatch =
        selectedExam === 'ALL' ||
        String(n.examType).toLowerCase() === selectedExam.toLowerCase() ||
        n.category.toLowerCase().includes(selectedExam.toLowerCase()) ||
        (Array.isArray(n.examSuitability) &&
          n.examSuitability.some((s) => s.toLowerCase().includes(selectedExam.toLowerCase())));
      const priceMatch =
        priceFilter === 'all' ||
        (priceFilter === 'free' ? n.price === 0 : n.price > 0);
      const textMatch =
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q) ||
        String(n.examType).toLowerCase().includes(q);
      return examMatch && priceMatch && textMatch;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'newest') {
      return [...list].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    }
    return [...list].sort((a, b) => Number(b.isBestseller) - Number(a.isBestseller));
  }, [notes, selectedExam, priceFilter, searchQuery, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 w-full">
      {/* Page Header */}
      <div className="mb-8 space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-violet-700 dark:text-violet-400">
          Digital Study Material Catalog
        </p>
        <h1 className="text-2xl sm:text-4xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight">
          All Exam Notes &amp; Revision PDFs
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
          Structured exam-oriented PDFs with instant library access upon verified Razorpay checkout.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:p-5 mb-8 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-grow">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Static GK, SSC Maths, Modern History, Railways..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Sort Select */}
          <div className="flex items-center gap-2 shrink-0">
            <SlidersHorizontal size={16} className="text-slate-400 hidden sm:block" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort products"
              className="w-full md:w-auto px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 cursor-pointer"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Newest Editions</option>
            </select>
          </div>
        </div>

        {/* Exam Category Tabs + Price Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {EXAM_FILTERS.map((exam) => {
              const active = selectedExam.toLowerCase() === exam.toLowerCase();
              return (
                <button
                  key={exam}
                  onClick={() => handleSelectExam(exam)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'bg-violet-700 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {exam === 'ALL' ? 'All Exams' : exam}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'free' as const, label: 'Free (₹0)' },
              { id: 'paid' as const, label: 'Paid' },
            ].map((pf) => (
              <button
                key={pf.id}
                onClick={() => handleSelectPrice(pf.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  priceFilter === pf.id
                    ? pf.id === 'free'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 dark:bg-violet-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {pf.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-5">
        <span>
          Showing <strong className="text-slate-900 dark:text-white tabular-nums">{filteredNotes.length}</strong>{' '}
          {filteredNotes.length === 1 ? 'study pack' : 'study packs'}
        </span>
        {(selectedExam !== 'ALL' || priceFilter !== 'all' || searchQuery) && (
          <button
            onClick={() => {
              handleSelectExam('ALL');
              handleSelectPrice('all');
              setSearchQuery('');
            }}
            className="text-violet-700 dark:text-violet-400 font-semibold hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Responsive Product Cards Grid */}
      {loading && notes.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-96 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="text-center py-16 px-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <BookOpen size={36} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">No matching notes found</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
            Try clearing your search term or selecting another exam category.
          </p>
          <button
            onClick={() => {
              handleSelectExam('ALL');
              setSearchQuery('');
            }}
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-sm font-semibold cursor-pointer"
          >
            Show All Notes
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredNotes.map((note) => (
            <ProductCard key={note.id} note={note} owned={ownedIds.has(note.id)} />
          ))}
        </div>
      )}
    </div>
  );
};

export default Shop;
