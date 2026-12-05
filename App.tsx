import React, { useState, useEffect, useRef, Suspense, lazy, Component, ErrorInfo, ReactNode } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import CartDrawer from './components/CartDrawer';
import PurchaseToast from './components/PurchaseToast';
import { CampaignCountdownBanner, WhatsAppSupportButton } from './components/CampaignSupport';
import { PWAInstallBanner, OfflineIndicator } from './components/PWAInstallPrompt';
import { NotesBazaarLogo } from './components/NotesBazaarLogo';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import ProtectedRoute from './components/ProtectedRoute';
import { User } from './types';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './utils/firebase';
import { syncFirebaseUserProfile } from './utils/firebaseStore';
import { apiClient, AUTH_CHANGE_EVENT, getCachedUser, setCachedUser } from './utils/apiClient';
import { applySeoMetadata, getRouteSeo } from './utils/seo';
import { motion, useScroll, useSpring, AnimatePresence } from 'motion/react';
import { ArrowUp } from 'lucide-react';

// Code-split secondary & portal routes for fast initial load
const Shop = lazy(() => import('./pages/Shop'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const AdminLogin = lazy(() => import('./pages/AdminLogin'));
const Membership = lazy(() => import('./pages/Membership'));
const ThankYou = lazy(() => import('./pages/ThankYou'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
const NotFound = lazy(() => import('./pages/NotFound'));

interface ErrorBoundaryProps {
  children: ReactNode;
}
interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('NotesBazaar captured render error:', error, errorInfo);
  }

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAFBFD] dark:bg-slate-950 p-6 text-center transition-colors">
          <div className="max-w-md bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800">
            <div className="flex justify-center mb-4">
              <NotesBazaarLogo variant="seal" size={64} />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Display Reset</h2>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">
              A temporary display glitch occurred. Tap below to reload NotesBazaar smoothly.
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.hash = '#/';
                window.location.reload();
              }}
              className="w-full py-3 bg-primary hover:bg-primary-dark text-white font-semibold rounded-xl transition-all shadow-md active:scale-[0.98] cursor-pointer"
            >
              Reload NotesBazaar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const ScrollToTopAndSeo = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    applySeoMetadata(getRouteSeo(pathname));
  }, [pathname]);
  return null;
};

const ScrollProgressAndTopBtn: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });
  const [showTop, setShowTop] = useState(false);
  const { pathname } = useLocation();
  const isProductRoute = pathname.startsWith('/product/');

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-violet-700 via-indigo-600 to-emerald-500 origin-left z-[60] pointer-events-none"
      />
      <AnimatePresence>
        {showTop && (
          <motion.button
            initial={{ opacity: 0, scale: 0.85, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 12 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Back to top"
            className={`fixed ${isProductRoute ? 'bottom-[142px]' : 'bottom-[78px]'} md:bottom-6 right-4 sm:right-6 z-30 w-11 h-11 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white border border-slate-700/70 shadow-xl hover:bg-primary hover:border-primary flex items-center justify-center transition-colors cursor-pointer`}
          >
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
};

const RouteFallbackSpinner = () => (
  <div className="min-h-[55vh] flex items-center justify-center">
    <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
  </div>
);

const AppShell: React.FC<{
  user: User | null;
  authChecking: boolean;
  renderDashboardRoute: (initialSection?: 'overview' | 'library' | 'orders' | 'downloads' | 'profile' | 'support') => React.ReactNode;
}> = ({ user, authChecking, renderDashboardRoute }) => {
  const { pathname } = useLocation();
  const isAdminConsole = pathname === '/admin' || pathname.startsWith('/admin/');

  if (isAdminConsole) {
    return (
      <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <OfflineIndicator />
        <Suspense fallback={<RouteFallbackSpinner />}>
          <Routes>
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute user={user} authChecking={authChecking} requireAdmin>
                  {user ? <AdminDashboard user={user} /> : null}
                </ProtectedRoute>
              }
            />
          </Routes>
        </Suspense>
      </div>
    );
  }

  return (
    <>
      <ScrollProgressAndTopBtn />
      <div className="flex flex-col min-h-screen w-full overflow-x-clip bg-[#FAFBFD] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <OfflineIndicator />
        <CampaignCountdownBanner />
        <Navbar user={user} />
        <main className="flex-grow pb-24 md:pb-0">
          <Suspense fallback={<RouteFallbackSpinner />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/shop" element={<Shop />} />
              <Route path="/membership" element={<Membership />} />
              <Route path="/product/:id" element={<ProductDetail user={user} />} />
              <Route path="/checkout" element={<Checkout user={user} />} />
              <Route path="/thank-you" element={<ThankYou />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />

              <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
              <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <Register />} />
              <Route path="/verify-email" element={<VerifyEmail user={user} />} />
              <Route path="/admin-login" element={<AdminLogin user={user} />} />

              {/* Protected Customer Dashboard & Account Management Routes */}
              <Route path="/account" element={renderDashboardRoute('profile')} />
              <Route path="/dashboard" element={renderDashboardRoute('overview')} />
              <Route path="/dashboard/library" element={renderDashboardRoute('library')} />
              <Route path="/dashboard/orders" element={renderDashboardRoute('orders')} />
              <Route path="/dashboard/downloads" element={renderDashboardRoute('downloads')} />
              <Route path="/dashboard/profile" element={renderDashboardRoute('profile')} />
              <Route path="/dashboard/support" element={renderDashboardRoute('support')} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
        <CartDrawer />
        <PurchaseToast />
        <WhatsAppSupportButton />
        <PWAInstallBanner />
        <Footer />
      </div>
    </>
  );
};

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(() => getCachedUser());
  const [authChecking, setAuthChecking] = useState(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;

    const handleAuthEvent = (e: Event) => {
      const detail = (e as CustomEvent<User | null>).detail;
      if (mountedRef.current) {
        setUser(detail || null);
      }
    };

    window.addEventListener(AUTH_CHANGE_EVENT, handleAuthEvent);

    const unsubscribeFirebase = onAuthStateChanged(auth, async (fbUser) => {
      if (!mountedRef.current) return;
      if (fbUser) {
        try {
          const synced = await syncFirebaseUserProfile(fbUser);
          if (mountedRef.current) {
            setUser(synced);
            setCachedUser(synced);
            setAuthChecking(false);
          }
        } catch {
          if (mountedRef.current) setAuthChecking(false);
        }
      } else {
        // Check legacy backend session token when no Firebase user is active
        try {
          const verifiedUser = await apiClient.getCurrentSession();
          if (mountedRef.current) {
            setUser(verifiedUser);
          }
        } catch {
          // Keep offline cache if network unavailable
        } finally {
          if (mountedRef.current) setAuthChecking(false);
        }
      }
    });

    return () => {
      mountedRef.current = false;
      window.removeEventListener(AUTH_CHANGE_EVENT, handleAuthEvent);
      unsubscribeFirebase();
    };
  }, []);

  const renderDashboardRoute = (initialSection?: 'overview' | 'library' | 'orders' | 'downloads' | 'profile' | 'support') => {
    return (
      <ProtectedRoute user={user} authChecking={authChecking}>
        {user ? <Dashboard user={user} initialSection={initialSection} /> : null}
      </ProtectedRoute>
    );
  };

  return (
    <ErrorBoundary>
      <HashRouter>
        <ScrollToTopAndSeo />
        <AppShell user={user} authChecking={authChecking} renderDashboardRoute={renderDashboardRoute} />
      </HashRouter>
    </ErrorBoundary>
  );
};

export default App;
