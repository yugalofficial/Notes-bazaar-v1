import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ArrowRight, ShieldCheck, BookOpen, Sparkles } from 'lucide-react';

const PLANS = [
  {
    id: 'single',
    name: 'Individual Study Pack',
    price: '₹99',
    period: 'one-time',
    highlight: false,
    description: 'Start with our flagship Static GK 2026 PDF or any exam-specific note pack.',
    features: [
      'Instant unlock inside My Library',
      'High-clarity mobile & print-ready PDF',
      'Up to 5 verified downloads per purchase',
      'Automated invoice & email confirmation',
    ],
    cta: 'Browse Individual Packs',
    href: '/shop',
  },
  {
    id: 'flagship',
    name: 'Static GK 2026 Flagship',
    price: '₹99',
    originalPrice: '₹699',
    period: 'introductory offer',
    highlight: true,
    description: '170+ pages exam-oriented Static GK notes covering SSC, Railways, Banking & State PSC.',
    features: [
      'Updated up to December 2025',
      'Awards, National Parks, Rivers, Dams & Culture',
      'Sports Trophies, Days & Superlatives tables',
      'Verified Razorpay UPI / Card checkout',
    ],
    cta: 'View Static GK 2026',
    href: '/product/NB-STATIC-GK-2026',
  },
  {
    id: 'bundle',
    name: 'Multi-Exam Preparation',
    price: 'Custom',
    period: 'per subject',
    highlight: false,
    description: 'Pick only the subjects you need across SSC Maths, Modern History, Reasoning, and Science.',
    features: [
      'No recurring subscription lock-in',
      'Apply active coupon codes at checkout',
      'Permanent order history in Student Dashboard',
      'Direct support helpdesk for download help',
    ],
    cta: 'Explore All Subjects',
    href: '/shop',
  },
];

const Membership: React.FC = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 w-full">
      <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
        <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-400">
          Transparent One-Time Pricing
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold font-heading text-slate-900 dark:text-white tracking-tight">
          Pay Only for the Study Packs You Need
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          Every NotesBazaar digital PDF comes with transparent one-time pricing, verified Razorpay checkout, and
          protected download access inside your account.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`flex flex-col rounded-2xl p-6 sm:p-7 border transition-all ${
              plan.highlight
                ? 'bg-[#0B1F3A] text-white border-blue-500/40 shadow-xl'
                : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="mb-5">
              {plan.highlight && (
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                  <Sparkles size={13} /> Most Popular Choice
                </p>
              )}
              <h2 className="text-xl font-bold font-heading">{plan.name}</h2>
              <p className={`text-sm mt-1.5 ${plan.highlight ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                {plan.description}
              </p>
            </div>

            <div className="mb-6 pb-6 border-b border-current/10">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold tabular-nums">{plan.price}</span>
                {plan.originalPrice && (
                  <span className="text-sm line-through opacity-60 tabular-nums">{plan.originalPrice}</span>
                )}
                <span className="text-xs opacity-75">· {plan.period}</span>
              </div>
            </div>

            <ul className="space-y-3 mb-8 flex-grow text-sm">
              {plan.features.map((feat, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <CheckCircle2
                    size={16}
                    className={`shrink-0 mt-0.5 ${plan.highlight ? 'text-emerald-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                  />
                  <span className={plan.highlight ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'}>{feat}</span>
                </li>
              ))}
            </ul>

            <Link
              to={plan.href}
              className={`w-full py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                plan.highlight
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  : 'bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {plan.cta} <ArrowRight size={15} />
            </Link>
          </div>
        ))}
      </div>

      <div className="mt-12 p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck size={22} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
              Need institutional or bulk exam guidance?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Reach out to our support team directly and we will help you pick the right study material.
            </p>
          </div>
        </div>
        <Link
          to="/contact"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:border-blue-500 transition-colors shrink-0"
        >
          <BookOpen size={15} /> Contact Support
        </Link>
      </div>
    </div>
  );
};

export default Membership;
