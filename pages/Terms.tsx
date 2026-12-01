import React from 'react';
import { motion } from 'motion/react';
import { FileText, ShieldCheck, AlertCircle, Scale, CreditCard, Download } from 'lucide-react';

const Terms: React.FC = () => {
  const sections = [
    {
      title: 'Acceptance of Terms',
      icon: Scale,
      content:
        'By accessing and using NotesBazaar, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our platform.',
    },
    {
      title: 'Intellectual Property',
      icon: FileText,
      content:
        'All handwritten study materials, formula sheets, and content on NotesBazaar are protected by copyright laws. You are granted a personal, non-exclusive license to use the purchased material for personal exam preparation only.',
    },
    {
      title: 'Purchases, Razorpay Payments & Refund Policy',
      icon: CreditCard,
      content:
        'All paid transactions are processed securely through Razorpay (UPI, Debit/Credit Cards, NetBanking, and Wallets) and verified cryptographically on our server. Because digital PDFs and study packs are delivered immediately upon verification, purchases are non-refundable once downloaded or unlocked—except in verified cases of duplicate payment, failed delivery due to a technical defect, or corrupted files, which are resolved or refunded within 5–7 business days via support.',
    },
    {
      title: 'Digital Product Delivery Policy',
      icon: Download,
      content:
        'Verified digital PDF study packs unlock instantly inside your NotesBazaar Student Library and are authorized for secure download immediately after Razorpay payment confirmation (or immediately for ₹0 Free Starter Packs). Each order also generates an order confirmation receipt.',
    },
    {
      title: 'Prohibited Uses & License',
      icon: AlertCircle,
      content:
        'You may not redistribute, resell, share download links, or publicly re-upload purchased PDFs. Unauthorized distribution results in immediate access revocation and account suspension.',
    },
  ];

  return (
    <div className="pb-24">
      {/* Header */}
      <section className="relative pt-20 pb-32 overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full bg-primary/10 dark:bg-primary/15 -z-10" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="space-y-6"
          >
            <div className="w-16 h-16 bg-primary/20 text-primary rounded-3xl flex items-center justify-center mx-auto mb-4">
              <ShieldCheck size={32} />
            </div>
            <h1 className="text-4xl md:text-6xl font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
              Terms of Service
            </h1>
            <p className="text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Please review our licensing and usage guidelines carefully before purchasing study materials.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Content */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 -mt-16">
        <div className="bg-white dark:bg-slate-900 rounded-[40px] p-8 md:p-16 shadow-premium border border-slate-100 dark:border-slate-800 space-y-12 transition-colors">
          {sections.map((section, i) => (
            <div key={i} className="flex flex-col md:flex-row gap-6 md:gap-8 items-start">
              <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center flex-shrink-0">
                <section.icon size={24} />
              </div>
              <div className="space-y-2.5">
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white">{section.title}</h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{section.content}</p>
              </div>
            </div>
          ))}

          <div className="pt-10 border-t border-slate-100 dark:border-slate-800 text-center">
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">Last Updated: November 2026</p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Terms;
