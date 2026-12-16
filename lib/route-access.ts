import { UserRole } from '@/types';
import { hasPermission } from '@/lib/permissions';

export function isValidRole(role: unknown): role is UserRole {
  return (
    role === 'SUPER_ADMIN' ||
    role === 'MANAGER' ||
    role === 'CASHIER' ||
    role === 'WHOLESALE_STAFF'
  );
}

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'CASHIER':
      return '/pos/retail';
    case 'WHOLESALE_STAFF':
      return '/pos/wholesale';
    default:
      return '/dashboard';
  }
}

export function canAccessRoute(role: UserRole | null | undefined, pathname: string): boolean {
  if (!role || !isValidRole(role)) return false;

  const path = pathname.split('?')[0];

  if (path.startsWith('/pos/retail')) {
    return hasPermission(role, 'canAccessRetailPos');
  }
  if (path.startsWith('/pos/wholesale')) {
    return hasPermission(role, 'canAccessWholesalePos');
  }
  if (path.startsWith('/pos/cash-drawer') || path.startsWith('/pos')) {
    return (
      hasPermission(role, 'canAccessRetailPos') || hasPermission(role, 'canAccessWholesalePos')
    );
  }

  if (
    path.startsWith('/inventory/materials') ||
    path.startsWith('/inventory/production') ||
    path.startsWith('/inventory/transfers') ||
    path.startsWith('/inventory/products')
  ) {
    return hasPermission(role, 'canManageInventory');
  }
  if (path.startsWith('/inventory/adjustments')) {
    return hasPermission(role, 'canAdjustStock');
  }
  if (path.startsWith('/inventory')) {
    return (
      hasPermission(role, 'canManageInventory') ||
      hasPermission(role, 'canViewRetailInventory') ||
      hasPermission(role, 'canViewWholesaleInventory')
    );
  }

  if (path.startsWith('/purchasing/suppliers')) {
    return hasPermission(role, 'canManageSuppliers');
  }
  if (path.startsWith('/purchasing/ledger')) {
    return hasPermission(role, 'canManagePurchaseOrders');
  }
  if (path.startsWith('/purchasing/orders')) {
    return hasPermission(role, 'canManagePurchaseOrders');
  }
  if (path.startsWith('/purchasing/cheques')) {
    return (
      hasPermission(role, 'canManagePurchaseOrders') || hasPermission(role, 'canManageCreditLimits')
    );
  }
  if (path.startsWith('/purchasing')) {
    return (
      hasPermission(role, 'canManageSuppliers') ||
      hasPermission(role, 'canManagePurchaseOrders') ||
      hasPermission(role, 'canManageCreditLimits')
    );
  }

  if (path.startsWith('/customers')) {
    return hasPermission(role, 'canManageCustomers');
  }
  if (path.startsWith('/sales/history')) {
    return hasPermission(role, 'canViewSalesHistory');
  }
  if (path.startsWith('/sales/returns')) {
    return hasPermission(role, 'canProcessReturns');
  }
  if (path.startsWith('/sales')) {
    return (
      hasPermission(role, 'canViewSalesHistory') || hasPermission(role, 'canProcessReturns')
    );
  }

  if (path.startsWith('/reports')) {
    return hasPermission(role, 'canViewReports');
  }
  if (path.startsWith('/settings/users') || path.startsWith('/settings/backup')) {
    return hasPermission(role, 'canManageUsers');
  }
  if (
    path.startsWith('/settings/store') ||
    path.startsWith('/settings/promo-codes') ||
    path.startsWith('/settings/main-cash')
  ) {
    return hasPermission(role, 'canManageCreditLimits');
  }
  if (path.startsWith('/settings')) {
    return (
      hasPermission(role, 'canManageUsers') ||
      hasPermission(role, 'canManageCreditLimits')
    );
  }

  if (path.startsWith('/dashboard')) {
    return hasPermission(role, 'canViewDashboard');
  }

  if (path === '/') {
    return true;
  }

  return hasPermission(role, 'canViewDashboard');
}
