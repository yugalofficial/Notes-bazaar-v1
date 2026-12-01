import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import type { AdminDashboardData, AdminRole, User } from '../types';
import {
  AdminModuleKey,
  canAccessAdminModule,
  normalizeAdminRole,
} from '../utils/adminPermissions';
import { apiClient, setCachedUser } from '../utils/apiClient';
import { adminApi, type RazorpayGatewayConfigStatus } from '../utils/adminApi';
import { fetchCategoriesFirestore, signOutFirebase } from '../utils/firebaseStore';
import { DEFAULT_CATEGORIES, type ProductCategoryRecord } from '../utils/launchCatalog';
import { AdminLayout } from '../components/admin/AdminLayout';
import { AdminToastBanner, TableSkeleton, type ToastMessage } from '../components/admin/AdminUiPrimitives';
import { OverviewModule } from '../components/admin/modules/OverviewModule';
import { ProductsModule } from '../components/admin/modules/ProductsModule';
import { FileManagerModule } from '../components/admin/modules/FileManagerModule';
import { OrdersModule } from '../components/admin/modules/OrdersModule';
import { PaymentsModule } from '../components/admin/modules/PaymentsModule';
import { CustomersModule } from '../components/admin/modules/CustomersModule';
import { CouponsModule } from '../components/admin/modules/CouponsModule';
import { ContentCmsModule } from '../components/admin/modules/ContentCmsModule';
import { MarketingModule } from '../components/admin/modules/MarketingModule';
import { ReportsModule } from '../components/admin/modules/ReportsModule';
import { SupportModule } from '../components/admin/modules/SupportModule';
import { TeamRbacModule } from '../components/admin/modules/TeamRbacModule';
import { ActivityNotificationsModule } from '../components/admin/modules/ActivityNotificationsModule';
import { SettingsHealthModule } from '../components/admin/modules/SettingsHealthModule';

interface AdminDashboardProps {
  user: User;
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({ user }) => {
  const navigate = useNavigate();
  const [activeModule, setActiveModule] = useState<AdminModuleKey>('overview');
  const [moduleSearchSeed, setModuleSearchSeed] = useState<Record<string, string>>({});
  const [dashboardData, setDashboardData] = useState<AdminDashboardData | null>(null);
  const [categories, setCategories] = useState<ProductCategoryRecord[]>(DEFAULT_CATEGORIES);
  const [paymentConfig, setPaymentConfig] = useState<RazorpayGatewayConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (tone: ToastMessage['tone'], title: string, description?: string) => {
      setToast({ id: String(Date.now()), tone, title, description });
    },
    []
  );

  const adminRole: AdminRole = normalizeAdminRole(
    dashboardData?.adminRole || user.adminRole || (user.role === 'admin' ? 'owner' : 'customer_support')
  );

  const loadAll = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError('');

    try {
      const [dashRes, catsRes, payCfgRes] = await Promise.all([
        apiClient.getAdminDashboard(),
        fetchCategoriesFirestore(true).catch(() => DEFAULT_CATEGORIES),
        adminApi.getPaymentGatewayConfig().catch(() => ({ success: false, message: '', data: undefined })),
      ]);

      if (!dashRes.success || !dashRes.data) {
        setLoadError(dashRes.message || 'Unable to verify administrator session with server.');
      } else {
        setDashboardData(dashRes.data);
      }

      if (Array.isArray(catsRes) && catsRes.length > 0) {
        setCategories(catsRes);
      }
      if (payCfgRes.success && payCfgRes.data) {
        setPaymentConfig(payCfgRes.data);
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Network error while loading NotesBazaar Admin Console.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const handleSelectModule = (mod: AdminModuleKey) => {
    if (!canAccessAdminModule(adminRole, mod)) {
      showToast('warning', 'Permission Restricted', `Your role (${adminRole}) does not have access to this module.`);
      return;
    }
    setActiveModule(mod);
  };

  const handleQuickJump = ({ module, search }: { module: AdminModuleKey; search?: string }) => {
    if (!canAccessAdminModule(adminRole, module)) return;
    if (search) {
      setModuleSearchSeed((prev) => ({ ...prev, [module]: search }));
    }
    setActiveModule(module);
  };

  const handleMarkNotificationRead = async (id?: string, markAll = false) => {
    await adminApi.markNotificationsRead(id, markAll);
    setDashboardData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notifications: (prev.notifications || []).map((n) =>
          markAll || n.id === id ? { ...n, read: true } : n
        ),
      };
    });
  };

  const handleLogout = async () => {
    await signOutFirebase().catch(() => {});
    await apiClient.logout().catch(() => {});
    setCachedUser(null);
    navigate('/admin-login', { replace: true });
  };

  const openTicketsCount = (dashboardData?.tickets || []).filter((t) => t.status !== 'resolved').length;

  return (
    <>
      <AdminLayout
        activeModule={activeModule}
        onSelectModule={handleSelectModule}
        adminUser={user}
        adminRole={adminRole}
        notifications={dashboardData?.notifications || []}
        onMarkNotificationRead={handleMarkNotificationRead}
        onRefresh={() => loadAll(true)}
        refreshing={refreshing}
        onLogout={handleLogout}
        products={dashboardData?.products || []}
        orders={dashboardData?.orders || []}
        customers={dashboardData?.customers || []}
        openTicketsCount={openTicketsCount}
        onQuickJump={handleQuickJump}
      >
        {loading && !dashboardData ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-24 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
              ))}
            </div>
            <TableSkeleton rows={6} cols={6} />
          </div>
        ) : loadError && !dashboardData ? (
          <div className="max-w-lg mx-auto my-12 rounded-lg border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
            <ShieldAlert className="w-8 h-8 text-rose-600 mx-auto" />
            <h2 className="text-sm font-semibold">Admin Session Verification Failed</h2>
            <p className="text-xs text-slate-500 leading-relaxed">{loadError}</p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => loadAll(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 dark:bg-blue-600 text-white px-4 py-2 text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-md border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium"
              >
                Sign In Again
              </button>
            </div>
          </div>
        ) : dashboardData ? (
          <>
            {activeModule === 'overview' && (
              <OverviewModule
                data={dashboardData}
                adminRole={adminRole}
                paymentConfig={paymentConfig}
                onNavigate={handleSelectModule}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'products' && (
              <ProductsModule
                key={moduleSearchSeed.products || 'products'}
                products={dashboardData.products}
                categories={categories}
                initialSearch={moduleSearchSeed.products || ''}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'files' && <FileManagerModule onToast={showToast} />}
            {activeModule === 'orders' && (
              <OrdersModule
                key={moduleSearchSeed.orders || 'orders'}
                orders={dashboardData.orders}
                settings={dashboardData.settings}
                initialSearch={moduleSearchSeed.orders || ''}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'payments' && (
              <PaymentsModule
                orders={dashboardData.orders}
                payments={dashboardData.payments}
                webhookEvents={dashboardData.webhookEvents || []}
                paymentConfig={paymentConfig}
                adminRole={adminRole}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'customers' && (
              <CustomersModule
                key={moduleSearchSeed.customers || 'customers'}
                customers={dashboardData.customers}
                orders={dashboardData.orders}
                tickets={dashboardData.tickets}
                initialSearch={moduleSearchSeed.customers || ''}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'coupons' && (
              <CouponsModule
                coupons={dashboardData.coupons}
                products={dashboardData.products}
                orders={dashboardData.orders}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'cms' && <ContentCmsModule onToast={showToast} />}
            {activeModule === 'marketing' && (
              <MarketingModule
                products={dashboardData.products}
                campaigns={dashboardData.campaigns}
                orders={dashboardData.orders}
                subscribers={dashboardData.newsletterSubscribers || []}
                settings={dashboardData.settings || ({ razorpay_key: '', enable_razorpay: true } as any)}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'reports' && <ReportsModule data={dashboardData} onToast={showToast} />}
            {activeModule === 'support' && (
              <SupportModule
                tickets={dashboardData.tickets}
                adminEmail={user.email}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'team' && (
              <TeamRbacModule currentAdminEmail={user.email} onToast={showToast} />
            )}
            {activeModule === 'activity' && (
              <ActivityNotificationsModule
                logs={dashboardData.auditLogs}
                notifications={dashboardData.notifications || []}
                onMarkNotificationRead={handleMarkNotificationRead}
              />
            )}
            {activeModule === 'settings' && (
              <SettingsHealthModule
                mode="settings"
                settings={dashboardData.settings || ({ razorpay_key: '', enable_razorpay: true } as any)}
                adminRole={adminRole}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
            {activeModule === 'health' && (
              <SettingsHealthModule
                mode="health"
                settings={dashboardData.settings || ({ razorpay_key: '', enable_razorpay: true } as any)}
                adminRole={adminRole}
                onRefresh={() => loadAll(true)}
                onToast={showToast}
              />
            )}
          </>
        ) : null}
      </AdminLayout>

      <AdminToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
};

export default AdminDashboard;
