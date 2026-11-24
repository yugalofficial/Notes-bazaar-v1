import React, { useState, useEffect } from 'react';
import { Review, User } from '../types';
import { apiClient } from '../utils/apiClient';
import { Star, MessageSquare, CheckCircle2, Trash2, Edit2, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ReviewSystemProps {
  productId: string;
  user: User | null;
  onReviewStatsUpdate?: (avgRating: number, count: number) => void;
}

const ReviewSystem: React.FC<ReviewSystemProps> = ({ productId, user, onReviewStatsUpdate }) => {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadReviews = async () => {
    setLoading(true);
    try {
      const list = await apiClient.getReviews(productId);
      setReviews(list);
      if (onReviewStatsUpdate) {
        const count = list.length;
        const avg = count > 0 ? Math.round((list.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
        onReviewStatsUpdate(avg, count);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, [productId]);

  const userExistingReview = user ? reviews.find((r) => r.userEmail.toLowerCase() === user.email.toLowerCase()) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (comment.trim().length < 5) {
      setFeedback({ type: 'error', text: 'Please write at least 5 characters for your review.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    const res = await apiClient.saveReview({
      productId,
      rating,
      comment: comment.trim(),
    });
    setSubmitting(false);

    if (res.success && res.data) {
      setReviews(res.data.reviews || []);
      if (onReviewStatsUpdate && res.data.stats) {
        onReviewStatsUpdate(res.data.stats.rating, res.data.stats.reviewsCount);
      }
      setComment('');
      setEditingReviewId(null);
      setFeedback({ type: 'success', text: 'Your review has been saved.' });
      setTimeout(() => setFeedback(null), 3500);
    } else {
      setFeedback({ type: 'error', text: res.message || 'Could not save review. Please try again.' });
    }
  };

  const handleDelete = async (reviewId: string) => {
    const res = await apiClient.deleteReview(reviewId);
    if (res.success) {
      await loadReviews();
    }
  };

  const startEdit = (rev: Review) => {
    setEditingReviewId(rev.id);
    setRating(rev.rating);
    setComment(rev.comment);
  };

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare size={19} className="text-primary" /> Verified Student Reviews
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {reviews.length === 0
              ? 'No reviews yet. Be the first student to share feedback.'
              : `${avgRating} out of 5 average from ${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'}`}
          </p>
        </div>
        {reviews.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">{avgRating}</span>
            <div className="flex text-amber-500">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  size={16}
                  fill={i <= Math.round(Number(avgRating)) ? 'currentColor' : 'none'}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {user ? (
        (!userExistingReview || editingReviewId) && (
          <form
            onSubmit={handleSubmit}
            className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {editingReviewId ? 'Edit your review' : 'Rate these notes'}
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="p-1 text-amber-500 cursor-pointer transition-transform hover:scale-110"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      size={22}
                      fill={star <= (hoverRating || rating) ? 'currentColor' : 'none'}
                    />
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share how these notes helped your exam preparation..."
              className="w-full rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/30"
              required
            />

            {feedback && (
              <p
                className={`text-xs font-semibold flex items-center gap-1.5 ${
                  feedback.type === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {feedback.type === 'success' && <CheckCircle2 size={14} />}
                {feedback.text}
              </p>
            )}

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Saving...' : editingReviewId ? 'Update Review' : 'Post Review'}
              </button>
              {editingReviewId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingReviewId(null);
                    setComment('');
                  }}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )
      ) : (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400">
          Sign in to leave a verified review for this study pack.
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
          No reviews submitted yet. Only authentic student reviews are displayed here.
        </div>
      ) : (
        <div className="space-y-4">
          <AnimatePresence>
            {reviews.map((rev) => {
              const canManage =
                user &&
                (user.role === 'admin' || user.email.toLowerCase() === rev.userEmail.toLowerCase());
              return (
                <motion.div
                  key={rev.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{rev.userName}</span>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <ShieldCheck size={13} /> Verified Buyer
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex text-amber-500">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star key={s} size={13} fill={s <= rev.rating ? 'currentColor' : 'none'} />
                          ))}
                        </div>
                        <span className="text-xs text-slate-400">
                          {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
                        </span>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        {user.email.toLowerCase() === rev.userEmail.toLowerCase() && (
                          <button
                            onClick={() => startEdit(rev)}
                            className="p-1.5 text-slate-400 hover:text-primary cursor-pointer"
                            aria-label="Edit review"
                          >
                            <Edit2 size={15} />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(rev.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500 cursor-pointer"
                          aria-label="Delete review"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">{rev.comment}</p>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

export default ReviewSystem;
