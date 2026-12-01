import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Star, CheckCircle2 } from 'lucide-react';
import { Note } from '../types';
import { getSafePreviewImages } from '../utils/sampleNotesPages';

interface ProductCardProps {
  note: Note;
  owned?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({ note, owned = false }) => {
  const samplePages = getSafePreviewImages(note.examType, note.previewImages, note.title || note.id);
  const coverImage = samplePages[0];

  const isFree = note.price === 0;
  const hasDiscount = Boolean(!isFree && note.originalPrice && note.originalPrice > note.price);
  const discountPct = hasDiscount
    ? Math.round(((note.originalPrice! - note.price) / note.originalPrice!) * 100)
    : 0;
  const savings = hasDiscount ? Math.round(note.originalPrice! - note.price) : 0;

  const metaParts = [
    note.examType,
    note.pagesCount || null,
    note.productType || 'Digital PDF',
  ].filter(Boolean);

  return (
    <article className="group flex flex-col h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-xl hover:shadow-violet-900/5 dark:hover:shadow-black/30 hover:border-violet-500/40 dark:hover:border-violet-500/40 transition-all duration-300">
      {/* Uniform 4:3 Media Frame */}
      <Link
        to={`/product/${note.id}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 shrink-0"
      >
        <img
          src={coverImage}
          alt={note.title}
          loading="lazy"
          className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-500"
        />

        {/* Single crisp top corner accent */}
        {owned ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shadow-sm">
            <CheckCircle2 size={12} /> Owned
          </span>
        ) : isFree ? (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold tracking-wide shadow-sm">
            FREE PDF
          </span>
        ) : note.isBestseller ? (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#0B1F3A]/90 backdrop-blur-sm text-amber-300 text-[11px] font-bold tracking-wide">
            Featured Edition
          </span>
        ) : null}

        {hasDiscount && discountPct >= 10 && (
          <span className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-amber-400 text-slate-950 text-[11px] font-extrabold tabular-nums shadow-xs">
            {discountPct}% OFF
          </span>
        )}
      </Link>

      {/* Clean Structured Content Body */}
      <div className="flex flex-col flex-grow p-4 sm:p-5">
        {/* Unboxed metadata kicker with · separators */}
        <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
          <span className="truncate">{metaParts.join(' · ')}</span>
          {note.reviewsCount > 0 && note.rating > 0 && (
            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 shrink-0 tabular-nums">
              <Star size={12} className="text-amber-500 fill-amber-500" />
              {note.rating.toFixed(1)}
            </span>
          )}
        </div>

        {/* Title */}
        <Link to={`/product/${note.id}`} className="block mb-2">
          <h3 className="text-base sm:text-[17px] font-bold font-heading text-slate-900 dark:text-white leading-snug line-clamp-2 min-h-[2.75rem] group-hover:text-violet-700 dark:group-hover:text-violet-400 transition-colors">
            {note.title}
          </h3>
        </Link>

        {/* Concise Description */}
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2 mb-4">
          {note.description}
        </p>

        {/* Updated Label / Category Quiet Line */}
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-4 truncate">
          {note.updatedLabel || note.category}
        </div>

        {/* Aligned Pricing & CTA Footer */}
        <div className="mt-auto pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              {isFree ? (
                <span className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 tracking-tight">
                  Free · ₹0
                </span>
              ) : (
                <>
                  <span className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight">
                    ₹{note.price}
                  </span>
                  {hasDiscount && (
                    <span className="text-xs sm:text-sm text-slate-400 line-through tabular-nums">
                      ₹{note.originalPrice}
                    </span>
                  )}
                </>
              )}
            </div>
            {isFree ? (
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                Instant Free Download
              </p>
            ) : savings > 0 ? (
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                Save ₹{savings} · Instant PDF
              </p>
            ) : (
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Instant Digital PDF
              </p>
            )}
          </div>

          <Link
            to={`/product/${note.id}`}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 min-h-[40px] rounded-xl text-white text-xs sm:text-sm font-semibold transition-colors shrink-0 shadow-xs ${
              isFree ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-violet-700 hover:bg-violet-800'
            }`}
          >
            {owned ? 'Open' : isFree ? 'Get Free' : 'View Details'}
            <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
