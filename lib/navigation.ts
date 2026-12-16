import type { LucideIcon } from 'lucide-react';
import {
  ArrowRightLeft,
  BadgePercent,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  Database,
  Factory,
  FileCheck,
  Landmark,
  LayoutDashboard,
  Layers,
  Package,
  Receipt,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import type { UserRole } from '@/types';
import { hasPermission } from '@/lib/permissions';

/**
 * Single source of truth for app navigation. Extracted verbatim from the original
 * Sidebar (labels, hrefs, permission checks) so the sidebar, mobile menu, bottom
 * tabs and command palette always offer exactly the same destinations per role.
 */

export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  allowed: boolean;
  badge?: string;
  /** Short label for the phone tab bar. */
  shortName?: string;
}

export interface NavGroup {
  /** Empty title = no heading (the Dashboard link). */
  title: string;
  items: NavItem[];
}

export function getRoleFlags(role: UserRole) {
  const isRetailStaff =
    hasPermission(role, 'canViewRetailInventory') && !hasPermission(role, 'canManageInventory');
  const isWholesaleStaff =
    hasPermission(role, 'canViewWholesaleInventory') && !hasPermission(role, 'canManageInventory');
  return { isRetailStaff, isWholesaleStaff };
}

export function getNavGroups(role: UserRole): NavGroup[] {
  const { isRetailStaff, isWholesaleStaff } = getRoleFlags(role);

  const cashDrawerHref = isWholesaleStaff
    ? '/pos/cash-drawer?tray=WHOLESALE'
    : isRetailStaff
    ? '/pos/cash-drawer?tray=RETAIL'
    : '/pos/cash-drawer';

  return [
    {
      title: '',
      items: [
        {
          name: 'Dashboard',
          shortName: 'Home',
          href: '/dashboard',
          icon: LayoutDashboard,
          allowed: hasPermission(role, 'canViewDashboard'),
        },
      ],
    },
    {
      title: 'Point of Sale',
      items: [
        {
          name: 'Retail POS',
          shortName: 'Till',
          href: '/pos/retail',
          icon: ShoppingCart,
          badge: 'POS',
          allowed: isRetailStaff,
        },
        {
          name: 'Wholesale POS',
          shortName: 'Till',
          href: '/pos/wholesale',
          icon: Building2,
          badge: 'POS',
          allowed: isWholesaleStaff,
        },
        {
          name: 'Cash Drawer Logs',
          shortName: 'Cash',
          href: cashDrawerHref,
          icon: Wallet,
          badge: 'Logs',
          allowed:
            hasPermission(role, 'canAccessRetailPos') || hasPermission(role, 'canAccessWholesalePos'),
        },
      ],
    },
    {
      title: isRetailStaff ? 'Retail' : isWholesaleStaff ? 'Wholesale' : 'Inventory & Manufacturing',
      items: [
        {
          name: isRetailStaff
            ? 'Retail Inventory'
            : isWholesaleStaff
            ? 'Wholesale Inventory'
            : 'Product Inventory',
          shortName: 'Stock',
          href: '/inventory',
          icon: Package,
          badge: 'Stock',
          allowed:
            hasPermission(role, 'canManageInventory') ||
            hasPermission(role, 'canViewRetailInventory') ||
            hasPermission(role, 'canViewWholesaleInventory'),
        },
        {
          name: 'Raw Material Stock',
          href: '/inventory/materials',
          icon: Boxes,
          badge: 'Inputs',
          allowed: hasPermission(role, 'canManageInventory'),
        },
        {
          name: 'Production Lines',
          href: '/inventory/production',
          icon: Factory,
          badge: 'Make',
          allowed: hasPermission(role, 'canManageInventory'),
        },
        {
          name: 'Stock Transfers',
          href: '/inventory/transfers',
          icon: ArrowRightLeft,
          badge: 'Move',
          allowed: hasPermission(role, 'canManageInventory'),
        },
        {
          name: 'Products & Variants',
          href: '/inventory/products',
          icon: Layers,
          badge: 'Catalog',
          allowed: hasPermission(role, 'canManageInventory'),
        },
        {
          name: 'Stock Adjustments',
          href: '/inventory/adjustments',
          icon: ShieldAlert,
          allowed: hasPermission(role, 'canAdjustStock'),
        },
      ],
    },
    {
      title: 'Purchasing',
      items: [
        {
          name: 'Suppliers',
          href: '/purchasing/suppliers',
          icon: Truck,
          allowed: hasPermission(role, 'canManageSuppliers'),
        },
        {
          name: 'Purchase Orders',
          href: '/purchasing/orders',
          icon: Receipt,
          allowed: hasPermission(role, 'canManagePurchaseOrders'),
        },
        {
          name: 'Purchase Ledger',
          href: '/purchasing/ledger',
          icon: BookOpen,
          allowed: hasPermission(role, 'canManagePurchaseOrders'),
        },
        {
          name: 'Cheque Register',
          href: '/purchasing/cheques',
          icon: FileCheck,
          allowed:
            hasPermission(role, 'canManagePurchaseOrders') ||
            hasPermission(role, 'canManageCreditLimits'),
        },
      ],
    },
    {
      title: 'Customers & Sales',
      items: [
        {
          name: 'Customers & Credit',
          shortName: 'Dealers',
          href: '/customers',
          icon: Users,
          allowed: hasPermission(role, 'canManageCustomers'),
        },
        {
          name: 'Sales Ledger',
          shortName: 'Sales',
          href: '/sales/history',
          icon: Receipt,
          allowed: hasPermission(role, 'canViewSalesHistory'),
        },
        {
          name: 'Returns & Refunds',
          shortName: 'Returns',
          href: '/sales/returns',
          icon: RotateCcw,
          allowed: hasPermission(role, 'canProcessReturns'),
        },
      ],
    },
    {
      title: 'Analytics & Admin',
      items: [
        {
          name: 'Reports & Analytics',
          shortName: 'Reports',
          href: '/reports',
          icon: BarChart3,
          allowed: hasPermission(role, 'canViewReports'),
        },
        {
          name: 'User Management',
          href: '/settings/users',
          icon: ShieldCheck,
          allowed: false,
        },
        {
          name: 'Main Cash',
          href: '/settings/main-cash',
          icon: Landmark,
          allowed: hasPermission(role, 'canManageCreditLimits'),
        },
        {
          name: 'Store Settings',
          href: '/settings/store',
          icon: Store,
          allowed: hasPermission(role, 'canManageCreditLimits'),
        },
        {
          name: 'Promo Codes',
          href: '/settings/promo-codes',
          icon: BadgePercent,
          allowed: hasPermission(role, 'canManageCreditLimits'),
        },
        {
          name: 'Backup',
          href: '/settings/backup',
          icon: Database,
          allowed: hasPermission(role, 'canManageUsers'),
        },
      ],
    },
  ];
}

/** Groups with only the items this role may open; empty groups removed. */
export function getVisibleNavGroups(role: UserRole): NavGroup[] {
  return getNavGroups(role)
    .map((group) => ({ ...group, items: group.items.filter((item) => item.allowed) }))
    .filter((group) => group.items.length > 0);
}

export function getVisibleNavItems(role: UserRole): NavItem[] {
  return getVisibleNavGroups(role).flatMap((group) => group.items);
}

/** Same matching rules as the original Sidebar (path prefix + required query params). */
export function pathnameMatchesNavItem(
  href: string,
  pathname: string,
  searchParams: { get(key: string): string | null } | null
): boolean {
  const [itemPath, itemQuery = ''] = href.split('?');

  const pathMatches =
    pathname === itemPath || (itemPath !== '/' && pathname.startsWith(`${itemPath}/`));
  if (!pathMatches) return false;

  if (!itemQuery) {
    if (pathname === itemPath) return true;
    return itemPath !== '/' && pathname.startsWith(`${itemPath}/`);
  }

  if (pathname !== itemPath) return false;

  const requiredParams = new URLSearchParams(itemQuery);
  for (const [key, value] of requiredParams.entries()) {
    if (searchParams?.get(key) !== value) return false;
  }
  return true;
}

/** The most specific matching item (longest href wins), or null. */
export function getActiveNavHref(
  items: NavItem[],
  pathname: string,
  searchParams: { get(key: string): string | null } | null
): string | null {
  const match = items
    .filter((item) => item.allowed && pathnameMatchesNavItem(item.href, pathname, searchParams))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.href ?? null;
}

/**
 * Phone tab bar: up to 4 of the role's most-used existing destinations
 * (the 5th slot is always "Menu"). Only items the role can already open.
 */
const TAB_PREFERENCE: Record<'retail' | 'wholesale' | 'office', string[]> = {
  retail: ['/pos/retail', '/sales/history', '/sales/returns', '/pos/cash-drawer'],
  wholesale: ['/pos/wholesale', '/customers', '/sales/history', '/pos/cash-drawer'],
  office: ['/dashboard', '/inventory', '/sales/history', '/reports'],
};

export function getMobileTabs(role: UserRole): NavItem[] {
  const { isRetailStaff, isWholesaleStaff } = getRoleFlags(role);
  const key = isRetailStaff ? 'retail' : isWholesaleStaff ? 'wholesale' : 'office';
  const items = getVisibleNavItems(role);
  return TAB_PREFERENCE[key]
    .map((prefix) => items.find((item) => item.href.split('?')[0] === prefix))
    .filter((item): item is NavItem => Boolean(item))
    .slice(0, 4);
}

/** Friendly role names for people (instead of SUPER_ADMIN etc.). */
export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Administrator',
  MANAGER: 'Manager',
  CASHIER: 'Retail cashier',
  WHOLESALE_STAFF: 'Wholesale staff',
};
