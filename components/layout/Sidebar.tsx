'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  Layers,
  Truck,
  Users,
  Receipt,
  RotateCcw,
  BarChart3,
  ShieldCheck,
  Store,
  BadgePercent,
  ShieldAlert,
  Wallet,
  Boxes,
  Factory,
  ArrowRightLeft,
  ShoppingCart,
  Building2,
  FileCheck,
  Landmark,
  BookOpen,
  Database,
} from 'lucide-react';
import { UserRole } from '@/types';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';

interface SidebarProps {
  currentRole: UserRole;
}

const SIDEBAR_WIDTH_KEY = 'paradent-sidebar-width';
const DEFAULT_SIDEBAR_WIDTH = 240;
const MIN_SIDEBAR_WIDTH = 180;
const MAX_SIDEBAR_WIDTH = 420;

export function Sidebar({ currentRole }: SidebarProps) {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const [width, setWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const widthRef = useRef(DEFAULT_SIDEBAR_WIDTH);
  const isResizing = useRef(false);
  const startX = useRef(0);
  const startWidth = useRef(DEFAULT_SIDEBAR_WIDTH);

  useEffect(() => {
    const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (saved) {
      const parsed = Number.parseInt(saved, 10);
      if (!Number.isNaN(parsed)) {
        const clamped = Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, parsed));
        widthRef.current = clamped;
        setWidth(clamped);
      }
    }
  }, []);

  const handleResizeMove = useCallback((event: MouseEvent) => {
    if (!isResizing.current) return;

    const nextWidth = Math.min(
      MAX_SIDEBAR_WIDTH,
      Math.max(MIN_SIDEBAR_WIDTH, startWidth.current + (event.clientX - startX.current))
    );
    widthRef.current = nextWidth;
    setWidth(nextWidth);
  }, []);

  const handleResizeEnd = useCallback(() => {
    if (!isResizing.current) return;

    isResizing.current = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    window.removeEventListener('mousemove', handleResizeMove);
    window.removeEventListener('mouseup', handleResizeEnd);

    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(widthRef.current));
  }, [handleResizeMove]);

  const handleResizeStart = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();
      isResizing.current = true;
      startX.current = event.clientX;
      startWidth.current = widthRef.current;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      window.addEventListener('mousemove', handleResizeMove);
      window.addEventListener('mouseup', handleResizeEnd);
    },
    [handleResizeMove, handleResizeEnd]
  );

  useEffect(() => {
    return () => {
      window.removeEventListener('mousemove', handleResizeMove);
      window.removeEventListener('mouseup', handleResizeEnd);
    };
  }, [handleResizeMove, handleResizeEnd]);

  interface NavItem {
    name: string;
    href: string;
    icon: any;
    allowed: boolean;
    badge?: string;
  }

  const pathnameMatchesNavItem = (href: string) => {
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
  };

  const getActiveNavHref = (items: NavItem[]) => {
    const match = items
      .filter((item) => item.allowed && pathnameMatchesNavItem(item.href))
      .sort((a, b) => b.href.length - a.href.length)[0];
    return match?.href ?? null;
  };

  const isRetailStaff =
    hasPermission(currentRole, 'canViewRetailInventory') &&
    !hasPermission(currentRole, 'canManageInventory');
  const isWholesaleStaff =
    hasPermission(currentRole, 'canViewWholesaleInventory') &&
    !hasPermission(currentRole, 'canManageInventory');

  const cashDrawerHref = isWholesaleStaff
    ? '/pos/cash-drawer?tray=WHOLESALE'
    : isRetailStaff
    ? '/pos/cash-drawer?tray=RETAIL'
    : '/pos/cash-drawer';

  const navItems: Array<{ title: string; items: NavItem[] }> = [
    {
      title: 'Point of Sale',
      items: [
        {
          name: 'Retail POS',
          href: '/pos/retail',
          icon: ShoppingCart,
          badge: 'POS',
          allowed: isRetailStaff,
        },
        {
          name: 'Wholesale POS',
          href: '/pos/wholesale',
          icon: Building2,
          badge: 'POS',
          allowed: isWholesaleStaff,
        },
        {
          name: 'Cash Drawer Logs',
          href: cashDrawerHref,
          icon: Wallet,
          badge: 'Logs',
          allowed:
            hasPermission(currentRole, 'canAccessRetailPos') ||
            hasPermission(currentRole, 'canAccessWholesalePos'),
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
          href: '/inventory',
          icon: Package,
          badge: 'Stock',
          allowed:
            hasPermission(currentRole, 'canManageInventory') ||
            hasPermission(currentRole, 'canViewRetailInventory') ||
            hasPermission(currentRole, 'canViewWholesaleInventory'),
        },
        {
          name: 'Raw Material Stock',
          href: '/inventory/materials',
          icon: Boxes,
          badge: 'Inputs',
          allowed: hasPermission(currentRole, 'canManageInventory'),
        },
        {
          name: 'Production Lines',
          href: '/inventory/production',
          icon: Factory,
          badge: 'Make',
          allowed: hasPermission(currentRole, 'canManageInventory'),
        },
        {
          name: 'Stock Transfers',
          href: '/inventory/transfers',
          icon: ArrowRightLeft,
          badge: 'Move',
          allowed: hasPermission(currentRole, 'canManageInventory'),
        },
        {
          name: 'Products & Variants',
          href: '/inventory/products',
          icon: Layers,
          badge: 'Catalog',
          allowed: hasPermission(currentRole, 'canManageInventory'),
        },
        {
          name: 'Stock Adjustments',
          href: '/inventory/adjustments',
          icon: ShieldAlert,
          allowed: hasPermission(currentRole, 'canAdjustStock'),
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
          allowed: hasPermission(currentRole, 'canManageSuppliers'),
        },
        {
          name: 'Purchase Orders',
          href: '/purchasing/orders',
          icon: Receipt,
          allowed: hasPermission(currentRole, 'canManagePurchaseOrders'),
        },
        {
          name: 'Purchase Ledger',
          href: '/purchasing/ledger',
          icon: BookOpen,
          allowed: hasPermission(currentRole, 'canManagePurchaseOrders'),
        },
        {
          name: 'Cheque Register',
          href: '/purchasing/cheques',
          icon: FileCheck,
          allowed:
            hasPermission(currentRole, 'canManagePurchaseOrders') ||
            hasPermission(currentRole, 'canManageCreditLimits'),
        },
      ],
    },
    {
      title: 'Customers & Sales',
      items: [
        {
          name: 'Customers & Credit',
          href: '/customers',
          icon: Users,
          allowed: hasPermission(currentRole, 'canManageCustomers'),
        },
        {
          name: 'Sales Ledger',
          href: '/sales/history',
          icon: Receipt,
          allowed: hasPermission(currentRole, 'canViewSalesHistory'),
        },
        {
          name: 'Returns & Refunds',
          href: '/sales/returns',
          icon: RotateCcw,
          allowed: hasPermission(currentRole, 'canProcessReturns'),
        },
      ],
    },
    {
      title: 'Analytics & Admin',
      items: [
        {
          name: 'Reports & Analytics',
          href: '/reports',
          icon: BarChart3,
          allowed: hasPermission(currentRole, 'canViewReports'),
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
          allowed: hasPermission(currentRole, 'canManageCreditLimits'),
        },
        {
          name: 'Store Settings',
          href: '/settings/store',
          icon: Store,
          allowed: hasPermission(currentRole, 'canManageCreditLimits'),
        },
        {
          name: 'Promo Codes',
          href: '/settings/promo-codes',
          icon: BadgePercent,
          allowed: hasPermission(currentRole, 'canManageCreditLimits'),
        },
        {
          name: 'Backup',
          href: '/settings/backup',
          icon: Database,
          allowed: hasPermission(currentRole, 'canManageUsers'),
        },
      ],
    },
  ];

  const activeNavHref = getActiveNavHref(navItems.flatMap((group) => group.items));

  return (
    <div className="flex h-screen shrink-0 print:hidden">
      <aside
        style={{ width }}
        className="bg-surface border-r border-border flex flex-col h-full min-w-0 select-none"
      >
      {/* Brand */}
      <div className="h-16 px-4 border-b border-border flex items-center gap-2.5 shrink-0">
        <div className="w-8 h-8 rounded-sm bg-accent flex items-center justify-center text-white font-bold text-sm">
          P
        </div>
        <div className="min-w-0">
          <h1 className="font-semibold text-sm text-text-primary leading-tight truncate">
            Paradent POS
          </h1>
          <p className="text-2xs text-text-tertiary leading-tight truncate">
            Inventory & POS System
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-4">
        {hasPermission(currentRole, 'canViewDashboard') && (
          <Link
            href="/dashboard"
            className={cn(
              'flex items-center gap-2.5 px-3 py-2 rounded-sm text-sm font-medium border-l-2 transition-colors',
              pathname === '/dashboard'
                ? 'border-accent bg-accent-soft text-accent font-semibold'
                : 'border-transparent text-text-secondary hover:bg-surface-hover hover:text-text-primary'
            )}
          >
            <LayoutDashboard className="w-4 h-4" strokeWidth={2} />
            Dashboard
          </Link>
        )}

        {navItems.map((group, idx) => {
          const visibleItems = group.items.filter((item) => item.allowed);
          if (visibleItems.length === 0) return null;
          return (
            <div key={idx}>
              <h2 className="text-2xs font-medium text-text-tertiary px-3 mb-1 uppercase tracking-wide">
                {group.title}
              </h2>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.href === activeNavHref;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center justify-between gap-2 px-3 py-2 rounded-sm text-sm border-l-2 transition-colors',
                        isActive
                          ? 'border-accent bg-accent-soft text-accent font-semibold'
                          : 'border-transparent text-text-secondary hover:bg-surface-hover hover:text-text-primary font-medium'
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" strokeWidth={2} />
                        <span className="truncate">{item.name}</span>
                      </span>
                      {item.badge && (
                        <span className="text-3xs font-mono text-text-tertiary border border-border rounded-sm px-1 py-0.5 shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Active user */}
      <div className="p-3 border-t border-border shrink-0">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-8 h-8 rounded-full bg-surface-hover border border-border flex items-center justify-center font-semibold text-xs text-text-secondary shrink-0">
            {currentRole.substring(0, 2)}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-primary truncate">{currentRole}</p>
            <p className="text-2xs text-text-tertiary flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              Terminal active
            </p>
          </div>
        </div>
      </div>
      </aside>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        onMouseDown={handleResizeStart}
        className="w-1.5 shrink-0 h-full cursor-col-resize hover:bg-accent/20 active:bg-accent/35"
      />
    </div>
  );
}
