import { UserRole } from '@/types';

export const ROLE_PERMISSIONS: Record<UserRole, {
  canAccessRetailPos: boolean;
  canAccessWholesalePos: boolean;
  canViewRetailInventory: boolean;
  canViewWholesaleInventory: boolean;
  canManageInventory: boolean;
  canAdjustStock: boolean;
  canManageSuppliers: boolean;
  canManagePurchaseOrders: boolean;
  canViewReports: boolean;
  canViewProfit: boolean;
  canManageUsers: boolean;
  canManageCreditLimits: boolean;
  canManageCustomers: boolean;
  canViewDashboard: boolean;
  canProcessReturns: boolean;
  canViewSalesHistory: boolean;
  canTransferCashTrays: boolean;
}> = {
  SUPER_ADMIN: {
    canAccessRetailPos: true,
    canAccessWholesalePos: true,
    canViewRetailInventory: true,
    canViewWholesaleInventory: true,
    canManageInventory: true,
    canAdjustStock: true,
    canManageSuppliers: true,
    canManagePurchaseOrders: true,
    canViewReports: true,
    canViewProfit: true,
    canManageUsers: true,
    canManageCreditLimits: true,
    canManageCustomers: true,
    canViewDashboard: true,
    canProcessReturns: true,
    canViewSalesHistory: true,
    canTransferCashTrays: true,
  },
  MANAGER: {
    canAccessRetailPos: true,
    canAccessWholesalePos: true,
    canViewRetailInventory: true,
    canViewWholesaleInventory: true,
    canManageInventory: true,
    canAdjustStock: true,
    canManageSuppliers: true,
    canManagePurchaseOrders: true,
    canViewReports: true,
    canViewProfit: true,
    canManageUsers: false,
    canManageCreditLimits: true,
    canManageCustomers: true,
    canViewDashboard: true,
    canProcessReturns: true,
    canViewSalesHistory: true,
    canTransferCashTrays: false,
  },
  WHOLESALE_STAFF: {
    canAccessRetailPos: false,
    canAccessWholesalePos: true,
    canViewRetailInventory: false,
    canViewWholesaleInventory: true,
    canManageInventory: false,
    canAdjustStock: false,
    canManageSuppliers: false,
    canManagePurchaseOrders: false,
    canViewReports: false,
    canViewProfit: false,
    canManageUsers: false,
    canManageCreditLimits: false,
    canManageCustomers: true,
    canViewDashboard: false,
    canProcessReturns: true,
    canViewSalesHistory: true,
    canTransferCashTrays: false,
  },
  CASHIER: {
    canAccessRetailPos: true,
    canAccessWholesalePos: false,
    canViewRetailInventory: true,
    canViewWholesaleInventory: false,
    canManageInventory: false,
    canAdjustStock: false,
    canManageSuppliers: false,
    canManagePurchaseOrders: false,
    canViewReports: false,
    canViewProfit: false,
    canManageUsers: false,
    canManageCreditLimits: false,
    canManageCustomers: false,
    canViewDashboard: false,
    canProcessReturns: true,
    canViewSalesHistory: true,
    canTransferCashTrays: false,
  },
};

export function hasPermission(role: UserRole, permissionKey: keyof (typeof ROLE_PERMISSIONS)['SUPER_ADMIN']): boolean {
  return ROLE_PERMISSIONS[role]?.[permissionKey] ?? false;
}
