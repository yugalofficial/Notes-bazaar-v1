import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Clock, ArrowRight, MessageCircle, X } from 'lucide-react';
import { apiClient } from '../utils/apiClient';
import { SiteSettings } from '../types';

export const CampaignCountdownBanner: React.FC = () => {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    apiClient
      .getPublicSettings()
      .then((s) => setSettings(s))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const expiresAt = settings?.campaign_expires_at;
    if (!expiresAt) {
      setRemainingMs(0);
      return;
    }
    const targetMs = new Date(expiresAt).getTime();
    if (Number.isNaN(targetMs)) {
      setRemainingMs(0);
      return;
    }
    const updateTick = () => {
      const diff = targetMs - Date.now();
      setRemainingMs(diff > 0 ? diff : 0);
    };
    updateTick();
    const id = setInterval(updateTick, 1000);
    return () => clearInterval(id);
  }, [settings?.campaign_expires_at]);

  if (dismissed || !settings?.announcement_enabled) return null;

  const hasValidCountdown = Boolean(settings.campaign_expires_at && remainingMs > 0);
  const bannerText = settings.campaign_title || settings.announcement_text;
  if (!bannerText && !hasValidCountdown) return null;

  const days = Math.floor(remainingMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((remainingMs / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((remainingMs / (1000 * 60)) % 60);
  const secs = Math.floor((remainingMs / 1000) % 60);

  const targetHref = settings.campaign_product_id
    ? `/product/${settings.campaign_product_id}`
    : '/product/NB-STATIC-GK-2026';

  return (
    <div className="bg-[#0B1F3A] text-white border-b border-slate-800 px-4 py-2 text-xs">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 font-medium">
          {hasValidCountdown && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono font-bold tabular-nums">
              <Clock size={12} />
              {days > 0 ? `${days}d ` : ''}
              {String(hours).padStart(2, '0')}h:{String(mins).padStart(2, '0')}m:{String(secs).padStart(2, '0')}s
            </span>
          )}
          <span className="text-slate-100">{bannerText}</span>
          {settings.promo_code && Number(settings.promo_discount_percent) > 0 && (
            <span className="font-mono font-bold text-emerald-300">
              · Code: {settings.promo_code} ({settings.promo_discount_percent}% OFF)
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 ml-auto">
          <Link
            to={targetHref}
            className="inline-flex items-center gap-1 font-bold text-amber-300 hover:text-amber-200 transition-colors whitespace-nowrap"
          >
            View Notes <ArrowRight size={13} />
          </Link>
          <button
            onClick={() => setDismissed(true)}
            aria-label="Dismiss announcement"
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export const WhatsAppSupportButton: React.FC = () => {
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const { pathname } = useLocation();

  useEffect(() => {
    apiClient
      .getPublicSettings()
      .then((s) => {
        const clean = String(s.whatsapp_number || '').replace(/[^0-9]/g, '');
        if (clean.length >= 10) setWhatsappNumber(clean);
      })
      .catch(() => {});
  }, []);

  if (!whatsappNumber) return null;

  const isProductRoute = pathname.startsWith('/product/');
  const mobileBottomClass = isProductRoute ? 'bottom-[142px]' : 'bottom-[78px]';
  const waHref = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    'Hello NotesBazaar Support, I need assistance with study material PDFs or order verification.'
  )}`;

  return (
    <a
      href={waHref}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with NotesBazaar Support on WhatsApp"
      className={`fixed ${mobileBottomClass} md:bottom-6 left-4 md:left-6 z-30 inline-flex items-center justify-center gap-2 min-w-[44px] min-h-[44px] px-3.5 sm:px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xl shadow-emerald-900/25 transition-all hover:scale-105`}
    >
      <MessageCircle size={18} />
      <span className="hidden sm:inline">WhatsApp Support</span>
    </a>
  );
};
