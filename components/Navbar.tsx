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
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { apiClient } from '../utils/apiClient';
import { NotesBazaarLogo } from './NotesBazaarLogo';
import { PWAInstallButton } from './PWAInstallPrompt';

interface NavbarProps {
  user: User | null;
}

const Navbar: React.FC<NavbarProps> = ({ user }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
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

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLogout = async () => {
    setIsMenuOpen(false);
    await apiClient.logout();
    navigate('/');
  };

  const navLinks = [
    { name: 'Home', path: '/', icon: Home },
    { name: 'All Notes', path: '/shop', icon: BookOpen },
    { name: 'Membership', path: '/membership', icon: CreditCard },
    { name: 'About', path: '/about', icon: ShieldCheck },
    { name: 'Support', path: '/contact', icon: UserIcon },
  ];

  return (
    <>
      <nav
        className={`sticky top-0 z-50 transition-all duration-300 ${
          scrolled
            ? 'bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-sm border-b border-slate-200/80 dark:border-slate-800/80 py-3'
            : 'bg-white/80 dark:bg-slate-950/80 backdrop-blur-md border-b border-slate-100/70 dark:border-slate-900 py-3.5'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center gap-4">
            <Link to="/" className="flex items-center gap-2.5 group shrink-0">
              <NotesBazaarLogo
                variant="mark"
                size={40}
                className="drop-shadow-sm group-hover:scale-105 transition-transform duration-300"
              />
              <span className="text-xl font-bold font-heading text-slate-900 dark:text-white tracking-tight whitespace-nowrap shrink-0">
                Notes<span className="text-primary">Bazaar</span>
              </span>
            </Link>

            <div className="hidden md:flex items-center gap-6 lg:gap-7">
              {navLinks.map((link) => (
                <NavLink
                  key={link.path}
                  to={link.path}
                  className={({ isActive }) =>
                    `text-sm font-semibold transition-colors whitespace-nowrap shrink-0 relative py-1 ${
                      isActive
                        ? 'text-primary after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-primary after:rounded-full'
                        : 'text-slate-600 dark:text-slate-300 hover:text-primary'
                    }`
                  }
                >
                  {link.name}
                </NavLink>
              ))}
            </div>

            <div className="hidden md:flex items-center gap-2.5 shrink-0">
              <PWAInstallButton variant="compact" />
              <button
                onClick={toggleTheme}
                className="p-2.5 text-slate-500 dark:text-slate-400 hover:text-primary dark:hover:text-amber-400 hover:bg-slate-100/80 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>

              {user ? (
                <div className="flex items-center gap-3 pl-2.5 border-l border-slate-200 dark:border-slate-800">
                  <Link
                    to={user.role === 'admin' ? '/admin' : '/dashboard'}
                    className="flex items-center gap-2.5 group whitespace-nowrap shrink-0"
                  >
                    <div className="text-right hidden lg:block">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-200 leading-tight max-w-[120px] truncate">
                        {user.displayName}
                      </p>
                      <p className="text-[10px] text-primary font-bold uppercase tracking-wider">{user.role}</p>
                    </div>
                    <div className="w-9 h-9 bg-slate-900 dark:bg-blue-600 text-white rounded-full flex items-center justify-center font-bold text-sm shadow-sm group-hover:scale-105 transition-transform">
                      {user.displayName.charAt(0).toUpperCase()}
                    </div>
                  </Link>
                  <button
                    onClick={handleLogout}
                    className="p-2 text-slate-400 hover:text-red-500 dark:text-slate-500 dark:hover:text-red-400 transition-colors cursor-pointer"
                    title="Sign Out"
                    aria-label="Sign out"
                  >
                    <LogOut size={18} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 pl-2.5 border-l border-slate-200 dark:border-slate-800">
                  <Link
                    to="/login"
                    className="text-slate-700 dark:text-slate-200 font-semibold text-sm hover:text-primary px-3 py-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/shop"
                    className="bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    Browse Notes
                  </Link>
                </div>
              )}
            </div>

            <div className="flex md:hidden items-center gap-1.5">
              <button
                onClick={toggleTheme}
                className="p-2.5 text-slate-500 dark:text-slate-400 rounded-xl min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Open menu"
              >
                {isMenuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {isMenuOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsMenuOpen(false)}
                className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-40 md:hidden"
              />
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 26, stiffness: 220 }}
                className="fixed right-0 top-0 bottom-0 w-72 max-w-[85vw] bg-white dark:bg-slate-900 z-50 md:hidden shadow-2xl p-6 flex flex-col overflow-y-auto"
              >
                <div className="flex justify-between items-center mb-6">
                  <span className="font-heading font-bold text-lg text-slate-900 dark:text-white">Menu</span>
                  <button
                    onClick={() => setIsMenuOpen(false)}
                    aria-label="Close menu"
                    className="p-2 text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="space-y-2 flex-grow">
                  {navLinks.map((link) => (
                    <Link
                      key={link.path}
                      to={link.path}
                      onClick={() => setIsMenuOpen(false)}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium transition-colors"
                    >
                      <link.icon size={19} className="text-slate-400" />
                      {link.name}
                    </Link>
                  ))}
                  {user && (
                    <Link
                      to={user.role === 'admin' ? '/admin' : '/dashboard'}
                      onClick={() => setIsMenuOpen(false)}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium transition-colors"
                    >
                      {user.role === 'admin' ? (
                        <ShieldCheck size={19} className="text-primary" />
                      ) : (
                        <LayoutDashboard size={19} className="text-primary" />
                      )}
                      {user.role === 'admin' ? 'Admin Panel' : 'My Library'}
                    </Link>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <PWAInstallButton variant="drawer" onAfterClick={() => setIsMenuOpen(false)} />
                  {user ? (
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 font-semibold text-sm cursor-pointer"
                    >
                      <LogOut size={17} />
                      Sign Out
                    </button>
                  ) : (
                    <div className="grid gap-2.5">
                      <Link
                        to="/login"
                        onClick={() => setIsMenuOpen(false)}
                        className="w-full py-3 text-center text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-sm"
                      >
                        Sign In
                      </Link>
                      <Link
                        to="/register"
                        onClick={() => setIsMenuOpen(false)}
                        className="w-full py-3 text-center bg-slate-900 dark:bg-blue-600 text-white font-semibold rounded-xl text-sm"
                      >
                        Create Account
                      </Link>
                    </div>
                  )}
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </nav>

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
          to={user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/login'}
          className={({ isActive }) => `mobile-nav-item dark:text-slate-300 ${isActive ? 'active' : ''}`}
        >
          {({ isActive }) => (
            <>
              <UserIcon size={20} strokeWidth={isActive ? 2.4 : 1.7} />
              <span className={`text-[10px] font-bold uppercase tracking-tight ${isActive ? 'opacity-100' : 'opacity-65'}`}>
                {user ? 'Library' : 'Sign In'}
              </span>
            </>
          )}
        </NavLink>
      </div>
    </>
  );
};

export default Navbar;
