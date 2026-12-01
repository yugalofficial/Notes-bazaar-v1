import React, { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { User } from '../types';
import {
  Home,
  BookOpen,
  CreditCard,
  User as UserIcon,
  Menu,
  X,
  LayoutDashboard,
  ShieldCheck,
  LogOut,
  Sun,
  Moon,
  Search,
  ShoppingBag,
  Info,
  HelpCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { apiClient } from '../utils/apiClient';
import { signOutFirebase } from '../utils/firebaseStore';
import { CART_CHANGE_EVENT, getCartItems, openCartDrawer } from '../utils/cartStore';
import { NotesBazaarLogo } from './NotesBazaarLogo';
import { PWAInstallButton } from './PWAInstallPrompt';

interface NavbarProps {
  user: User | null;
}

const EXAM_DRAWER_LINKS = [
  { label: 'UPSC Notes', exam: 'UPSC' },
  { label: 'SSC Notes', exam: 'SSC' },
  { label: 'Banking Notes', exam: 'Banking' },
  { label: 'Railway Notes', exam: 'Railways' },
  { label: 'State PSC', exam: 'State PSC' },
  { label: 'Defence Notes', exam: 'Defence' },
];

const Navbar: React.FC<NavbarProps> = ({ user }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [cartCount, setCartCount] = useState<number>(() => getCartItems().length);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {}
    try {
      if (window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    } catch {}
    return 'light';
  });

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('theme', theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    const onCart = () => setCartCount(getCartItems().length);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener(CART_CHANGE_EVENT, onCart);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener(CART_CHANGE_EVENT, onCart);
    };
  }, []);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const handleLogout = async () => {
    setIsMenuOpen(false);
    await Promise.all([apiClient.logout(), signOutFirebase().catch(() => {})]);
    navigate('/');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    setSearchOpen(false);
    setIsMenuOpen(false);
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
  };

  const navLinks = [
    { name: 'Home', path: '/' },
    { name: 'All Notes', path: '/shop' },
    { name: 'Membership', path: '/membership' },
    { name: 'About', path: '/about' },
    { name: 'Support', path: '/contact' },
  ];

  return (
    <>
      <header
        className={`sticky top-0 z-50 transition-all duration-200 ${
          scrolled
            ? 'bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-xs border-b border-slate-200/80 dark:border-slate-800 py-3'
            : 'bg-white dark:bg-slate-950 border-b border-slate-200/70 dark:border-slate-900 py-3.5'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center gap-4">
            {/* Zone 1: Single-line Brand Wordmark */}
            <Link to="/" className="flex items-center gap-2.5 group shrink-0">
              <NotesBazaarLogo
                variant="mark"
                size={38}
                className="group-hover:scale-105 transition-transform duration-200"
              />
              <span className="text-lg sm:text-xl font-extrabold font-heading text-violet-700 dark:text-violet-400 tracking-tight whitespace-nowrap shrink-0">
                Notes<span className="text-slate-900 dark:text-white">Bazaar</span>
              </span>
            </Link>

            {/* Zone 2: Clean Single-Line Desktop Nav Links */}
            <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
              {navLinks.map((link) => (
                <NavLink
                  key={link.path}
                  to={link.path}
                  className={({ isActive }) =>
                    `text-sm font-semibold transition-colors whitespace-nowrap shrink-0 relative py-1 ${
                      isActive
                        ? 'text-violet-700 dark:text-violet-400 after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-violet-700 dark:after:bg-violet-400 after:rounded-full'
                        : 'text-slate-600 dark:text-slate-300 hover:text-violet-700 dark:hover:text-violet-300'
                    }`
                  }
                >
                  {link.name}
                </NavLink>
              ))}
            </nav>

            {/* Zone 3: Desktop Utility Actions & Auth */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search study notes"
                className="p-2.5 text-slate-600 dark:text-slate-300 hover:text-violet-700 dark:hover:text-violet-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                <Search size={18} />
              </button>

              <button
                type="button"
                onClick={() => openCartDrawer()}
                aria-label="Open study bag"
                className="relative p-2.5 text-slate-600 dark:text-slate-300 hover:text-violet-700 dark:hover:text-violet-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                <ShoppingBag size={18} />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-700 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {cartCount}
                  </span>
                )}
              </button>

              <PWAInstallButton variant="compact" />

              <button
                type="button"
                onClick={toggleTheme}
                className="p-2.5 text-slate-500 dark:text-slate-400 hover:text-violet-700 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>

              {user ? (
                <div className="flex items-center gap-2.5 pl-2.5 ml-1 border-l border-slate-200 dark:border-slate-800">
                  <Link
                    to="/dashboard"
                    className="flex items-center gap-2.5 group whitespace-nowrap shrink-0"
                  >
                    <div className="text-right hidden lg:block">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-200 leading-tight max-w-[120px] truncate">
                        {user.displayName}
                      </p>
                      <p className="text-[10px] text-violet-700 dark:text-violet-400 font-bold uppercase tracking-wider">
                        My Library
                      </p>
                    </div>
                    <div className="w-9 h-9 bg-violet-700 text-white rounded-full flex items-center justify-center font-bold text-sm shadow-xs group-hover:scale-105 transition-transform">
                      {user.displayName.charAt(0).toUpperCase()}
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="p-2 text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 transition-colors cursor-pointer"
                    title="Sign Out"
                    aria-label="Sign out"
                  >
                    <LogOut size={18} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 pl-2.5 ml-1 border-l border-slate-200 dark:border-slate-800">
                  <Link
                    to="/login"
                    className="text-violet-700 dark:text-violet-300 font-semibold text-sm hover:text-violet-900 dark:hover:text-violet-200 px-3 py-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="bg-violet-700 hover:bg-violet-800 text-white px-4 py-2.5 rounded-xl font-semibold text-sm transition-colors whitespace-nowrap shrink-0 shadow-xs"
                  >
                    Sign Up Free
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Top Right Controls (Search + Login/Bag + Menu — inspired by Screenshot 3) */}
            <div className="flex md:hidden items-center gap-1">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="p-2 text-slate-600 dark:text-slate-300 rounded-xl min-w-[40px] min-h-[40px] flex items-center justify-center"
                aria-label="Search study notes"
              >
                <Search size={19} />
              </button>
              <button
                type="button"
                onClick={() => openCartDrawer()}
                className="relative p-2 text-slate-600 dark:text-slate-300 rounded-xl min-w-[40px] min-h-[40px] flex items-center justify-center"
                aria-label="Open study bag"
              >
                <ShoppingBag size={19} />
                {cartCount > 0 && (
                  <span className="absolute top-1 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-violet-700 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {cartCount}
                  </span>
                )}
              </button>
              {!user ? (
                <Link
                  to="/login"
                  className="text-sm font-bold text-violet-700 dark:text-violet-400 px-2 py-2 whitespace-nowrap shrink-0"
                >
                  Login
                </Link>
              ) : (
                <Link
                  to="/dashboard"
                  className="w-8 h-8 rounded-full bg-violet-700 text-white text-xs font-bold flex items-center justify-center shrink-0 mx-1"
                  aria-label="Open account"
                >
                  {user.displayName.charAt(0).toUpperCase()}
                </Link>
              )}
              <button
                type="button"
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors min-w-[42px] min-h-[42px] flex items-center justify-center"
                aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
              >
                {isMenuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>

        {/* Clean Top-Down Mobile Exam Menu Panel (Directly inspired by Screenshot 3) */}
        <AnimatePresence>
          {isMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsMenuOpen(false)}
                className="fixed inset-0 top-[64px] bg-slate-950/35 backdrop-blur-xs z-40 md:hidden"
              />
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.18 }}
                className="absolute left-0 right-0 top-full bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-2xl z-50 md:hidden px-5 py-5 space-y-5 max-h-[82vh] overflow-y-auto"
              >
                {/* Home Link */}
                <Link
                  to="/"
                  onClick={() => setIsMenuOpen(false)}
                  className="flex items-center gap-3 text-base font-semibold text-slate-900 dark:text-white py-1"
                >
                  <Home size={18} className="text-violet-700 dark:text-violet-400" />
                  Home
                </Link>

                {/* NOTES 2-Column Exam Category Grid */}
                <div className="space-y-3">
                  <p className="text-[11px] font-bold tracking-widest text-slate-400 dark:text-slate-500 uppercase">
                    Notes by Exam
                  </p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3 pl-1">
                    {EXAM_DRAWER_LINKS.map((item) => (
                      <Link
                        key={item.exam}
                        to={`/shop?exam=${encodeURIComponent(item.exam)}`}
                        onClick={() => setIsMenuOpen(false)}
                        className="text-[15px] font-medium text-slate-800 dark:text-slate-200 hover:text-violet-700 dark:hover:text-violet-400 py-1 transition-colors"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>

                {/* Secondary Links */}
                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Link
                    to="/membership"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center gap-3 text-[15px] font-medium text-slate-800 dark:text-slate-200 py-1.5"
                  >
                    <CreditCard size={18} className="text-violet-700 dark:text-violet-400" />
                    Membership Plans
                  </Link>
                  <Link
                    to="/about"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center gap-3 text-[15px] font-medium text-slate-800 dark:text-slate-200 py-1.5"
                  >
                    <Info size={18} className="text-slate-500" />
                    About Us
                  </Link>
                  <Link
                    to="/contact"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center gap-3 text-[15px] font-medium text-slate-800 dark:text-slate-200 py-1.5"
                  >
                    <HelpCircle size={18} className="text-slate-500" />
                    Support &amp; Help
                  </Link>
                  {user && (
                    <Link
                      to="/dashboard"
                      onClick={() => setIsMenuOpen(false)}
                      className="flex items-center gap-3 text-[15px] font-semibold text-violet-700 dark:text-violet-400 py-1.5"
                    >
                      <LayoutDashboard size={18} />
                      My Library &amp; Orders
                    </Link>
                  )}
                </div>

                {/* Theme & PWA Row */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 gap-3">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer"
                  >
                    {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                    {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                  </button>
                  <PWAInstallButton variant="compact" />
                </div>

                {/* Bottom Dual CTA Row (Login + Sign Up Free) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  {user ? (
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 font-semibold text-sm cursor-pointer"
                    >
                      <LogOut size={17} /> Sign Out
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <Link
                        to="/login"
                        onClick={() => setIsMenuOpen(false)}
                        className="py-3 text-center text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-full font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        Login
                      </Link>
                      <Link
                        to="/register"
                        onClick={() => setIsMenuOpen(false)}
                        className="py-3 text-center bg-violet-700 hover:bg-violet-800 text-white font-semibold rounded-full text-sm shadow-sm transition-colors"
                      >
                        Sign Up Free
                      </Link>
                    </div>
                  )}
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </header>

      {/* Quick Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/50 backdrop-blur-xs flex items-start justify-center pt-20 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <form
            onSubmit={handleSearchSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center gap-2.5">
              <Search size={18} className="text-violet-700 dark:text-violet-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search Static GK, SSC Maths, UPSC History, Railways..."
                className="flex-grow bg-transparent text-sm sm:text-base text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Close search"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                {['Static GK', 'SSC', 'UPSC', 'Banking', 'Railways'].map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      navigate(`/shop?q=${encodeURIComponent(term)}`);
                    }}
                    className="hover:text-violet-700 dark:hover:text-violet-400 font-medium cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-bold cursor-pointer"
              >
                Search
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border-t border-slate-200/80 dark:border-slate-800 px-4 py-2 flex justify-between items-center pb-safe shadow-[0_-8px_20px_rgba(0,0,0,0.04)]">
        <NavLink to="/" className={({ isActive }) => `mobile-nav-item dark:text-slate-300 ${isActive ? 'active' : ''}`}>
          {({ isActive }) => (
            <>
              <Home size={20} strokeWidth={isActive ? 2.4 : 1.7} />
              <span className={`text-[10px] font-bold uppercase tracking-tight ${isActive ? 'opacity-100' : 'opacity-65'}`}>
                Home
              </span>
            </>
          )}
        </NavLink>
        <NavLink to="/shop" className={({ isActive }) => `mobile-nav-item dark:text-slate-300 ${isActive ? 'active' : ''}`}>
          {({ isActive }) => (
            <>
              <BookOpen size={20} strokeWidth={isActive ? 2.4 : 1.7} />
              <span className={`text-[10px] font-bold uppercase tracking-tight ${isActive ? 'opacity-100' : 'opacity-65'}`}>
                Notes
              </span>
            </>
          )}
        </NavLink>
        <NavLink
          to="/membership"
          className={({ isActive }) => `mobile-nav-item dark:text-slate-300 ${isActive ? 'active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <CreditCard size={20} strokeWidth={isActive ? 2.4 : 1.7} />
              <span className={`text-[10px] font-bold uppercase tracking-tight ${isActive ? 'opacity-100' : 'opacity-65'}`}>
                Plans
              </span>
            </>
          )}
        </NavLink>
        <NavLink
          to={user ? '/dashboard' : '/login'}
          className={({ isActive }) => `mobile-nav-item dark:text-slate-300 ${isActive ? 'active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <UserIcon size={20} strokeWidth={isActive ? 2.4 : 1.7} />
              <span className={`text-[10px] font-bold uppercase tracking-tight ${isActive ? 'opacity-100' : 'opacity-65'}`}>
                {user ? 'Library' : 'Login'}
              </span>
            </>
          )}
        </NavLink>
      </div>
    </>
  );
};

export default Navbar;
