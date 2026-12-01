import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ExternalLink,
  FileStack,
  Globe,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Tag,
  Users,
  X,
  CheckCheck,
} from 'lucide-react';
import NotesBazaarLogo from '../NotesBazaarLogo';
import {
  ADMIN_ROLE_META,
  AdminModuleKey,
  canAccessAdminModule,
} from '../../utils/adminPermissions';
import type { AdminNotification, AdminRole, Note, Order, User } from '../../types';
import { formatDateTime, formatInr } from './AdminUiPrimitives';

interface NavGroup {
  label: string;
  items: Array<{
    key: AdminModuleKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }>;
}

interface AdminLayoutProps {
  activeModule: AdminModuleKey;
  onSelectModule: (mod: AdminModuleKey) => void;
  adminUser: User;
  adminRole: AdminRole;
  notifications: AdminNotification[];
  onMarkNotificationRead: (id?: string, markAll?: boolean) => void;
  onRefresh: () => void;
  refreshing?: boolean;
  onLogout: () => void;
  products: Note[];
  orders: Order[];
  customers: User[];
  openTicketsCount: number;
  onQuickJump: (target: { module: AdminModuleKey; search?: string }) => void;
  children: React.ReactNode;
}

const MODULE_LABELS: Record<AdminModuleKey, { title: string; section: string }> = {
  overview: { title: 'Dashboard Overview', section: 'Operations' },
  products: { title: 'Products & Catalog', section: 'Operations' },
  files: { title: 'Digital File Library', section: 'Operations' },
  orders: { title: 'Orders & Fulfilment', section: 'Operations' },
  payments: { title: 'Razorpay Payments & API', section: 'Operations' },
  customers: { title: 'Customers (CRM)', section: 'Operations' },
  coupons: { title: 'Discounts & Coupons', section: 'Growth' },
  cms: { title: 'Website Content (CMS)', section: 'Growth' },
  marketing: { title: 'Marketing & Newsletter', section: 'Growth' },
  reports: { title: 'Reports & Exports', section: 'Growth' },
  support: { title: 'Customer Support', section: 'Governance' },
  team: { title: 'Admin Team & RBAC', section: 'Governance' },
  activity: { title: 'Audit Log & Alerts', section: 'Governance' },
  settings: { title: 'System Settings', section: 'Governance' },
  health: { title: 'System Health & Recovery', section: 'Governance' },
};

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeModule,
  onSelectModule,
  adminUser,
  adminRole,
  notifications,
  onMarkNotificationRead,
  onRefresh,
  refreshing,
  onLogout,
  products,
  orders,
  customers,
  openTicketsCount,
  onQuickJump,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark') || localStorage.getItem('nb_theme') === 'dark';
  });

  const searchBoxRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('nb_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('nb_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) setSearchFocused(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const navGroups: NavGroup[] = useMemo(() => {
    const raw: NavGroup[] = [
      {
        label: 'Operations',
        items: [
          { key: 'overview', label: 'Overview', icon: LayoutDashboard },
          { key: 'products', label: 'Products', icon: Package },
          { key: 'files', label: 'File Library', icon: FileStack },
          { key: 'orders', label: 'Orders', icon: ShoppingBag },
          { key: 'payments', label: 'Payments & API', icon: CreditCard },
          { key: 'customers', label: 'Customers', icon: Users },
        ],
      },
      {
        label: 'Growth',
        items: [
          { key: 'coupons', label: 'Coupons', icon: Tag },
          { key: 'cms', label: 'Website CMS', icon: Globe },
          { key: 'marketing', label: 'Marketing', icon: Megaphone },
          { key: 'reports', label: 'Reports', icon: BarChart3 },
        ],
      },
      {
        label: 'Governance',
        items: [
          { key: 'support', label: 'Support Queue', icon: HelpCircle, badgeCount: openTicketsCount },
          { key: 'team', label: 'Team & RBAC', icon: ShieldCheck },
          { key: 'activity', label: 'Audit & Alerts', icon: Bell, badgeCount: unreadCount },
          { key: 'settings', label: 'Settings', icon: Settings },
          { key: 'health', label: 'System Health', icon: Activity },
        ],
      },
    ];
    return raw
      .map((g) => ({
        ...g,
        items: g.items.filter((i) => canAccessAdminModule(adminRole, i.key)),
      }))
      .filter((g) => g.items.length > 0);
  }, [adminRole, openTicketsCount, unreadCount]);

  const globalResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return null;
    const matchedProducts = products
      .filter((p) => p.title.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      .slice(0, 4);
    const matchedOrders = orders
      .filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          o.user_email.toLowerCase().includes(q) ||
          (o.payment_id || '').toLowerCase().includes(q) ||
          o.product_title.toLowerCase().includes(q)
      )
      .slice(0, 4);
    const matchedCustomers = customers
      .filter((c) => c.email.toLowerCase().includes(q) || (c.displayName || '').toLowerCase().includes(q))
      .slice(0, 4);
    const matchedModules = (Object.keys(MODULE_LABELS) as AdminModuleKey[])
      .filter((k) => canAccessAdminModule(adminRole, k) && MODULE_LABELS[k].title.toLowerCase().includes(q))
      .slice(0, 3);
    return { matchedProducts, matchedOrders, matchedCustomers, matchedModules };
  }, [searchQuery, products, orders, customers, adminRole]);

  const activeMeta = MODULE_LABELS[activeModule] || { title: 'Dashboard', section: 'Operations' };
  const roleMeta = ADMIN_ROLE_META[adminRole];

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full">
      <div className={`h-14 px-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center ${collapsed && !isMobile ? 'justify-center' : 'justify-between'}`}>
        <button
          type="button"
          onClick={() => {
            onSelectModule('overview');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 min-w-0 text-left"
        >
          <NotesBazaarLogo variant="mark" size={30} className="shrink-0" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0 leading-tight">
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
                Notes<span className="text-blue-600 dark:text-blue-400">Bazaar</span>
              </div>
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Admin Console</div>
            </div>
          )}
        </button>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5" aria-label="Admin navigation">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={collapsed && !isMobile ? item.label : undefined}
                    onClick={() => {
                      onSelectModule(item.key);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
                      collapsed && !isMobile ? 'justify-center' : 'justify-between'
                    } ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </span>
                    {(!collapsed || isMobile) && item.badgeCount && item.badgeCount > 0 ? (
                      <span
                        className={`text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {item.badgeCount > 99 ? '99+' : item.badgeCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1">
        <Link
          to="/"
          className={`w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 ${
            collapsed && !isMobile ? 'justify-center' : ''
          }`}
          title="Open public storefront"
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span className="truncate">View Storefront</span>}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-[width] duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                <span>Admin</span>
                <span>/</span>
                <span>{activeMeta.section}</span>
              </div>
              <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate leading-tight">
                {activeMeta.title}
              </h1>
            </div>
          </div>

          {/* Global Search */}
          <div ref={searchBoxRef} className="relative flex-1 max-w-md hidden md:block">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Jump to products, orders, customers, modules..."
              className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            {searchFocused && globalResults && (
              <div className="absolute left-0 right-0 mt-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl py-2 max-h-96 overflow-y-auto z-50">
                {globalResults.matchedModules.length === 0 &&
                globalResults.matchedProducts.length === 0 &&
                globalResults.matchedOrders.length === 0 &&
                globalResults.matchedCustomers.length === 0 ? (
                  <p className="px-3.5 py-3 text-xs text-slate-500">No matching records found.</p>
                ) : (
                  <div className="space-y-2">
                    {globalResults.matchedModules.length > 0 && (
                      <div>
                        <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Modules</div>
                        {globalResults.matchedModules.map((mod) => (
                          <button
                            key={mod}
                            type="button"
                            onClick={() => {
                              onQuickJump({ module: mod });
                              setSearchFocused(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-3.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {MODULE_LABELS[mod].title}
                          </button>
                        ))}
                      </div>
                    )}
                    {globalResults.matchedProducts.length > 0 && (
                      <div>
                        <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Products</div>
                        {globalResults.matchedProducts.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              onQuickJump({ module: 'products', search: p.id });
                              setSearchFocused(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-3.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                          >
                            <span className="truncate font-medium">{p.title}</span>
                            <span className="text-[11px] tabular-nums text-slate-500">{formatInr(p.price)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {globalResults.matchedOrders.length > 0 && (
                      <div>
                        <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Orders</div>
                        {globalResults.matchedOrders.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => {
                              onQuickJump({ module: 'orders', search: o.id });
                              setSearchFocused(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-3.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                          >
                            <span className="truncate font-mono">{o.id} · {o.user_email}</span>
                            <span className="text-[11px] tabular-nums text-slate-500">{formatInr(o.amount)}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {globalResults.matchedCustomers.length > 0 && (
                      <div>
                        <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Customers</div>
                        {globalResults.matchedCustomers.map((c) => (
                          <button
                            key={c.uid}
                            type="button"
                            onClick={() => {
                              onQuickJump({ module: 'customers', search: c.email });
                              setSearchFocused(false);
                              setSearchQuery('');
                            }}
                            className="w-full text-left px-3.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                          >
                            <span className="truncate">{c.displayName}</span>
                            <span className="text-[11px] text-slate-500 truncate">{c.email}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh live data"
              className="p-2 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notification Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded bg-rose-600 text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 sm:w-96 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl z-50">
                  <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold">Operational Alerts ({unreadCount} unread)</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onMarkNotificationRead(undefined, true)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-slate-500 text-center">No operational alerts recorded yet.</p>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.read) onMarkNotificationRead(n.id, false);
                            if (n.module && canAccessAdminModule(adminRole, n.module as AdminModuleKey)) {
                              onSelectModule(n.module as AdminModuleKey);
                            }
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                            n.read ? 'opacity-70' : 'bg-blue-50/40 dark:bg-blue-950/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{n.title}</span>
                            <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">{formatDateTime(n.createdAt)}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModule('activity');
                        setNotifOpen(false);
                      }}
                      className="w-full text-center text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Open full Activity & Audit Log
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Admin Profile Menu */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span className="w-6 h-6 rounded bg-slate-900 dark:bg-blue-600 text-white text-[11px] font-semibold flex items-center justify-center uppercase">
                  {(adminUser.displayName || adminUser.email || 'A').slice(0, 1)}
                </span>
                <div className="hidden sm:block leading-tight">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 max-w-[130px] truncate">
                    {adminUser.displayName || adminUser.email.split('@')[0]}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">{roleMeta.label}</div>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl py-2 z-50">
                  <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-semibold truncate">{adminUser.displayName}</div>
                    <div className="text-[11px] text-slate-500 truncate">{adminUser.email}</div>
                    <div className="text-[10px] text-blue-600 dark:text-blue-400 font-medium mt-1">
                      Role: {roleMeta.label}
                    </div>
                  </div>
                  <Link
                    to="/"
                    className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open Storefront
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out of Admin
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
