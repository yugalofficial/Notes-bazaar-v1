import type { AdminRole } from '../types';

export type AdminPermission =
  | 'overview:view'
  | 'products:view'
  | 'products:write'
  | 'products:delete'
  | 'files:view'
  | 'files:write'
  | 'files:delete'
  | 'orders:view'
  | 'orders:manage'
  | 'orders:refund'
  | 'payments:view'
  | 'payments:reconcile'
  | 'customers:view'
  | 'customers:manage'
  | 'coupons:view'
  | 'coupons:write'
  | 'cms:view'
  | 'cms:write'
  | 'marketing:view'
  | 'marketing:write'
  | 'reports:view'
  | 'reports:export'
  | 'support:view'
  | 'support:manage'
  | 'notifications:view'
  | 'audit:view'
  | 'team:manage'
  | 'settings:view'
  | 'settings:critical'
  | 'health:view'
  | 'backup:export';

export type AdminModuleKey =
  | 'overview'
  | 'products'
  | 'files'
  | 'orders'
  | 'payments'
  | 'customers'
  | 'coupons'
  | 'cms'
  | 'marketing'
  | 'reports'
  | 'support'
  | 'team'
  | 'activity'
  | 'settings'
  | 'health';

export const ADMIN_ROLE_META: Record<
  AdminRole,
  {
    label: string;
    shortLabel: string;
    description: string;
    permissions: AdminPermission[];
  }
> = {
  owner: {
    label: 'Owner (Super Admin)',
    shortLabel: 'Owner',
    description: 'Full operational, financial, security, team RBAC, and critical system control.',
    permissions: [
      'overview:view',
      'products:view',
      'products:write',
      'products:delete',
      'files:view',
      'files:write',
      'files:delete',
      'orders:view',
      'orders:manage',
      'orders:refund',
      'payments:view',
      'payments:reconcile',
      'customers:view',
      'customers:manage',
      'coupons:view',
      'coupons:write',
      'cms:view',
      'cms:write',
      'marketing:view',
      'marketing:write',
      'reports:view',
      'reports:export',
      'support:view',
      'support:manage',
      'notifications:view',
      'audit:view',
      'team:manage',
      'settings:view',
      'settings:critical',
      'health:view',
      'backup:export',
    ],
  },
  product_manager: {
    label: 'Product Manager',
    shortLabel: 'Products',
    description: 'Manage products, categories, pricing, digital files, coupons, and merchandising.',
    permissions: [
      'overview:view',
      'products:view',
      'products:write',
      'products:delete',
      'files:view',
      'files:write',
      'files:delete',
      'coupons:view',
      'coupons:write',
      'marketing:view',
      'marketing:write',
      'reports:view',
      'reports:export',
      'notifications:view',
      'audit:view',
    ],
  },
  order_manager: {
    label: 'Order & Payment Manager',
    shortLabel: 'Orders',
    description: 'Manage orders, invoices, Razorpay reconciliation, legitimate refunds, and customer records.',
    permissions: [
      'overview:view',
      'orders:view',
      'orders:manage',
      'orders:refund',
      'payments:view',
      'payments:reconcile',
      'customers:view',
      'customers:manage',
      'support:view',
      'support:manage',
      'reports:view',
      'reports:export',
      'notifications:view',
      'audit:view',
    ],
  },
  customer_support: {
    label: 'Customer Support',
    shortLabel: 'Support',
    description: 'Handle support tickets, customer enquiries, download resets, and read-only order lookup.',
    permissions: [
      'overview:view',
      'orders:view',
      'customers:view',
      'support:view',
      'support:manage',
      'notifications:view',
    ],
  },
  content_manager: {
    label: 'Content & Marketing Manager',
    shortLabel: 'Content',
    description: 'Manage homepage copy, banners, FAQs, policies, SEO, campaigns, and newsletter lists.',
    permissions: [
      'overview:view',
      'products:view',
      'coupons:view',
      'coupons:write',
      'cms:view',
      'cms:write',
      'marketing:view',
      'marketing:write',
      'notifications:view',
    ],
  },
};

export const MODULE_REQUIRED_PERMISSION: Record<AdminModuleKey, AdminPermission> = {
  overview: 'overview:view',
  products: 'products:view',
  files: 'files:view',
  orders: 'orders:view',
  payments: 'payments:view',
  customers: 'customers:view',
  coupons: 'coupons:view',
  cms: 'cms:view',
  marketing: 'marketing:view',
  reports: 'reports:view',
  support: 'support:view',
  team: 'team:manage',
  activity: 'notifications:view',
  settings: 'settings:view',
  health: 'health:view',
};

export function normalizeAdminRole(role?: string | null): AdminRole {
  if (
    role === 'owner' ||
    role === 'product_manager' ||
    role === 'order_manager' ||
    role === 'customer_support' ||
    role === 'content_manager'
  ) {
    return role;
  }
  if (role === 'super_admin' || role === 'admin') return 'owner';
  return 'customer_support';
}

export function hasAdminPermission(role: AdminRole | undefined | null, permission: AdminPermission): boolean {
  if (!role) return false;
  const meta = ADMIN_ROLE_META[normalizeAdminRole(role)];
  return meta.permissions.includes(permission);
}

export function canAccessAdminModule(role: AdminRole | undefined | null, mod: AdminModuleKey): boolean {
  return hasAdminPermission(role, MODULE_REQUIRED_PERMISSION[mod]);
}
