import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Send, Mail, Shield, CheckCircle2, BookOpen, MessageSquare } from 'lucide-react';
import { apiClient } from '../utils/apiClient';
import { adminApi } from '../utils/adminApi';
import { CmsContentData, SiteSettings } from '../types';
import { NotesBazaarLogo } from './NotesBazaarLogo';

const Footer: React.FC = () => {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [cms, setCms] = useState<CmsContentData | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [subscribedMsg, setSubscribedMsg] = useState('');

  useEffect(() => {
    Promise.all([
      apiClient.getPublicSettings().catch(() => null),
      adminApi.getPublishedCms().catch(() => null),
    ]).then(([s, publishedCms]) => {
      if (s) setSettings(s);
      if (publishedCms) setCms(publishedCms);
    });
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim() || !newsletterEmail.includes('@') || !consentChecked) return;
    const res = await adminApi.subscribeNewsletter(newsletterEmail.trim(), '', consentChecked, 'footer').catch(() => null);
    if (res?.success) {
      setSubscribedMsg('Subscribed for exam updates.');
      setNewsletterEmail('');
      setConsentChecked(false);
    } else {
      setSubscribedMsg(res?.message || 'Unable to save subscription right now.');
    }
    setTimeout(() => setSubscribedMsg(''), 4500);
  };

  return (
    <footer className="bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 pt-14 pb-24 md:pb-12 transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-3 group">
              <NotesBazaarLogo
                variant="seal"
                size={48}
                className="drop-shadow-sm group-hover:scale-105 transition-transform duration-300 shrink-0"
              />
              <div>
                <span className="text-xl font-bold font-heading text-slate-900 dark:text-white block leading-tight">
                  Notes<span className="text-primary">Bazaar</span>
                </span>
                <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                  {settings?.brand_tagline || 'Your Success Partner'}
                </span>
              </div>
            </Link>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-sm">
              Concise, exam-oriented digital PDF study notes for SSC, Railways, Banking, State PSC, and competitive
              government examinations.
            </p>
            <div className="flex items-center gap-2.5">
              <Link
                to="/shop"
                className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold hover:bg-primary hover:text-white transition-colors flex items-center gap-1.5"
              >
                <BookOpen size={14} /> Library
              </Link>
              <Link
                to="/contact"
                className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold hover:bg-primary hover:text-white transition-colors flex items-center gap-1.5"
              >
                <MessageSquare size={14} /> Support
              </Link>
            </div>
          </div>

          <div>
            <h4 className="font-bold mb-4 text-slate-900 dark:text-white uppercase text-xs tracking-wider">Platform</h4>
            <ul className="space-y-3 text-sm font-medium text-slate-500 dark:text-slate-400">
              <li><Link to="/about" className="hover:text-primary transition-colors">About NotesBazaar</Link></li>
              <li><Link to="/shop?price=free" className="hover:text-primary transition-colors">Free Starter Packs</Link></li>
              <li><Link to="/contact" className="hover:text-primary transition-colors">Customer Support &amp; FAQ</Link></li>
              <li><Link to="/privacy" className="hover:text-primary transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-primary transition-colors">Terms, Delivery &amp; Refund Policy</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold mb-4 text-slate-900 dark:text-white uppercase text-xs tracking-wider">Exam Categories</h4>
            <ul className="space-y-3 text-sm font-medium text-slate-500 dark:text-slate-400">
              <li><Link to="/shop?exam=SSC" className="hover:text-primary transition-colors">SSC CGL &amp; CHSL</Link></li>
              <li><Link to="/shop?exam=Railways" className="hover:text-primary transition-colors">Railways RRB NTPC</Link></li>
              <li><Link to="/shop?exam=Banking" className="hover:text-primary transition-colors">Banking &amp; IBPS</Link></li>
              <li><Link to="/shop?exam=UPSC" className="hover:text-primary transition-colors">UPSC &amp; State PSC</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 dark:text-white uppercase text-xs tracking-wider">Exam Alerts</h4>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Receive syllabus updates and new revision PDF edition announcements.
            </p>
            <form onSubmit={handleSubscribe} className="space-y-2">
              <div className="relative">
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter student email"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-4 pr-12 py-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/25 transition-all"
                />
                <button
                  type="submit"
                  disabled={!consentChecked}
                  aria-label="Subscribe to exam alerts"
                  className="absolute right-1.5 top-1.5 bg-slate-900 dark:bg-blue-600 text-white p-2 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Send size={15} />
                </button>
              </div>
              <label className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <span>I agree to receive occasional syllabus &amp; PDF update notices from NotesBazaar.</span>
              </label>
            </form>
            {subscribedMsg && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 size={14} /> {subscribedMsg}
              </p>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-7 flex flex-col md:flex-row justify-between items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <p>© {new Date().getFullYear()} NotesBazaar · {settings?.brand_tagline || 'Your Success Partner'}</p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <span className="flex items-center gap-1.5">
              <Shield size={14} className="text-emerald-600 dark:text-emerald-400" /> Verified Razorpay Checkout (UPI · Cards · NetBanking)
            </span>
            <Link to="/contact" className="flex items-center gap-1.5 hover:text-primary transition-colors">
              <Mail size={14} className="text-primary" /> {cms?.supportEmail || settings?.contact_email || 'support@notesbazaar.co'}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
