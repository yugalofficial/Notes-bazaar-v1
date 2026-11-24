/**
 * NotesBazaar SEO & Structured Data Utilities
 * Updates document title, meta description, OpenGraph tags, canonical link,
 * robots directives, and Schema.org JSON-LD blocks cleanly across SPA routes.
 */

export interface SeoConfig {
  title: string;
  description: string;
  noIndex?: boolean;
  canonicalPath?: string;
}

const DEFAULT_TITLE = 'NotesBazaar – Exam Prep & Study Material';
const DEFAULT_DESCRIPTION =
  'Concise, exam-oriented digital PDF notes for SSC, Banking, Railways, State PSC, and UPSC with secure Razorpay checkout and instant verified access.';

export function applySeoMetadata(config: SeoConfig) {
  if (typeof document === 'undefined') return;

  const fullTitle = config.title.includes('NotesBazaar')
    ? config.title
    : `${config.title} | NotesBazaar`;

  document.title = fullTitle;

  const setMeta = (selector: string, attr: 'name' | 'property', key: string, value: string) => {
    let el = document.querySelector(selector) as HTMLMetaElement | null;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', value);
  };

  setMeta('meta[name="description"]', 'name', 'description', config.description || DEFAULT_DESCRIPTION);
  setMeta('meta[property="og:title"]', 'property', 'og:title', fullTitle);
  setMeta('meta[property="og:description"]', 'property', 'og:description', config.description || DEFAULT_DESCRIPTION);
  setMeta(
    'meta[name="robots"]',
    'name',
    'robots',
    config.noIndex ? 'noindex, nofollow' : 'index, follow'
  );

  // Maintain canonical link tag
  try {
    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    const baseHref = window.location.origin + window.location.pathname;
    const pathPart = config.canonicalPath ? `#${config.canonicalPath}` : window.location.hash || '#/';
    canonical.setAttribute('href', `${baseHref}${pathPart}`);
  } catch {}
}

export function setStructuredDataJsonLd(id: string, payload: Record<string, any> | null) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(id);
  if (!payload) {
    if (existing) existing.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function getRouteSeo(pathname: string): SeoConfig {
  if (pathname === '/' || pathname === '') {
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      noIndex: false,
      canonicalPath: '/',
    };
  }
  if (pathname.startsWith('/shop')) {
    return {
      title: 'All Digital Notes & Exam Library | NotesBazaar',
      description:
        'Browse Static GK 2026, SSC Mathematics, Banking Reasoning, Railways Science, and UPSC Modern History PDF notes.',
      noIndex: false,
      canonicalPath: '/shop',
    };
  }
  if (pathname.startsWith('/membership')) {
    return {
      title: 'Aspirant All-Access Membership Plans | NotesBazaar',
      description: 'Explore digital study note packs and updates across SSC, Banking, Railways, and State PSC exams.',
      noIndex: false,
      canonicalPath: '/membership',
    };
  }
  if (pathname.startsWith('/about')) {
    return {
      title: 'About NotesBazaar – Your Success Partner',
      description: 'Learn how NotesBazaar delivers structured exam-oriented PDF study material for competitive exam aspirants.',
      noIndex: false,
      canonicalPath: '/about',
    };
  }
  if (pathname.startsWith('/contact')) {
    return {
      title: 'Customer Support & Helpdesk | NotesBazaar',
      description: 'Contact NotesBazaar support for payment verification, download assistance, and study material inquiries.',
      noIndex: false,
      canonicalPath: '/contact',
    };
  }
  if (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/thank-you') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/register')
  ) {
    return {
      title: 'Student & Admin Portal | NotesBazaar',
      description: DEFAULT_DESCRIPTION,
      noIndex: true,
      canonicalPath: pathname,
    };
  }
  return {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    noIndex: false,
    canonicalPath: pathname,
  };
}
