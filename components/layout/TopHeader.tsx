'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { Bell, Clock, ArrowLeft, LogOut, User as UserIcon, ShoppingCart, Building2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';

import { CashDrawerPill } from '@/components/pos/CashDrawerPill';
import { hasPermission } from '@/lib/permissions';
import { useAppRole } from '@/hooks/use-app-role';

export function TopHeader() {
  const pathname = usePathname() ?? '';
  const { data: session } = useSession();
  const { role } = useAppRole();
  const [timeString, setTimeString] = useState('');
  const [lowStockCount, setLowStockCount] = useState<number | null>(null);
  const isPosRoute = pathname.startsWith('/pos');

  const isRetailStaff =
    role != null &&
    hasPermission(role, 'canViewRetailInventory') &&
    !hasPermission(role, 'canManageInventory');
  const isWholesaleStaff =
    role != null &&
    hasPermission(role, 'canViewWholesaleInventory') &&
    !hasPermission(role, 'canManageInventory');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeString(
        now.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!role) return;

    const scope = isRetailStaff ? 'RETAIL' : isWholesaleStaff ? 'WHOLESALE' : 'ALL';
    const canSeeAlerts =
      hasPermission(role, 'canManageInventory') ||
      hasPermission(role, 'canViewRetailInventory') ||
      hasPermission(role, 'canViewWholesaleInventory');

    if (!canSeeAlerts) {
      setLowStockCount(null);
      return;
    }

    const load = () => {
      fetch(`/api/inventory/low-stock-count?scope=${scope}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && typeof data.count === 'number') {
            setLowStockCount(data.count);
          }
        })
        .catch(() => {});
    };

    load();
    const interval = setInterval(load, 60_000);
    return () => clearInterval(interval);
  }, [role, isRetailStaff, isWholesaleStaff]);

  const username = session?.user?.username || session?.user?.name || 'Staff';

  if (!role) {
    return null;
  }
  const isRetailPos = pathname.startsWith('/pos/retail');
  const isWholesalePos = pathname.startsWith('/pos/wholesale');
  const showRetailPosNav = isRetailStaff;
  const showWholesalePosNav = isWholesaleStaff;
  const showRetailCash = hasPermission(role, 'canAccessRetailPos');
  const showWholesaleCash =
    hasPermission(role, 'canAccessWholesalePos') && !isRetailPos;
  const showMainCash = hasPermission(role, 'canManageCreditLimits');

  const lowStockHref = isRetailStaff
    ? '/inventory?pool=RETAIL'
    : isWholesaleStaff
    ? '/inventory?pool=WHOLESALE'
    : '/inventory';

  return (
    <header className="h-14 bg-surface border-b border-border px-4 md:px-6 flex items-center justify-between shrink-0 select-none print:hidden">
      {/* Left: contextual terminal switcher & cash drawer sync (POS routes) */}
      <div className="flex items-center gap-3 min-w-0">
        {isPosRoute ? (
          <>
            <Link
              href={
                isRetailPos
                  ? '/inventory?pool=RETAIL'
                  : isWholesalePos
                  ? '/inventory?pool=WHOLESALE'
                  : '/inventory'
              }
              className="flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {isRetailPos ? 'Retail stock' : isWholesalePos ? 'Wholesale stock' : 'Stock overview'}
            </Link>
            <span className="w-px h-4 bg-border" />
            <span className="text-xs font-medium text-text-primary">
              {isWholesalePos ? 'Wholesale POS' : isRetailPos ? 'Retail POS' : 'POS'}
            </span>
            <span className="w-px h-4 bg-border" />
            {isRetailPos && showRetailCash && <CashDrawerPill tray="RETAIL" />}
            {isWholesalePos && showWholesaleCash && <CashDrawerPill tray="WHOLESALE" />}
            {!isRetailPos && !isWholesalePos && (
              <>
                {showRetailPosNav && (
                  <Link
                    href="/pos/retail"
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold bg-accent text-white hover:bg-accent-hover transition-colors"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    Retail POS
                  </Link>
                )}
                {showWholesalePosNav && (
                  <Link
                    href="/pos/wholesale"
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-xs font-semibold bg-surface text-text-primary border border-border hover:bg-surface-hover transition-colors"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    Wholesale POS
                  </Link>
                )}
                {(showRetailPosNav || showWholesalePosNav) && (showRetailCash || showWholesaleCash) && (
                  <span className="w-px h-4 bg-border" />
                )}
                {showRetailCash && <CashDrawerPill tray="RETAIL" />}
                {showWholesaleCash && <CashDrawerPill tray="WHOLESALE" />}
              </>
            )}
            {showMainCash && <CashDrawerPill tray="MAIN" />}
          </>
        ) : (
          <div className="flex items-center gap-2">
            {showRetailPosNav && (
              <Link
                href="/pos/retail"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold bg-accent text-white hover:bg-accent-hover transition-colors"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                Retail POS
              </Link>
            )}
            {showWholesalePosNav && (
              <Link
                href="/pos/wholesale"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold bg-surface text-text-primary border border-border hover:bg-surface-hover transition-colors"
              >
                <Building2 className="w-3.5 h-3.5" />
                Wholesale POS
              </Link>
            )}
            {showRetailCash && <CashDrawerPill tray="RETAIL" />}
            {showWholesaleCash && <CashDrawerPill tray="WHOLESALE" />}
            {showMainCash && <CashDrawerPill tray="MAIN" />}
          </div>
        )}
      </div>

      {/* Right: clock, alerts, active user & Sign Out */}
      <div className="flex items-center gap-2 md:gap-4 shrink-0">
        <div className="hidden md:flex items-center gap-1.5 text-xs text-text-secondary tabular-nums">
          <Clock className="w-3.5 h-3.5" />
          <span>{timeString || '00:00:00 PM'}</span>
        </div>

        {lowStockCount != null && lowStockCount > 0 && (
          <Link
            href={lowStockHref}
            className="hidden lg:flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-sm bg-danger-soft border border-danger-soft-border text-danger hover:opacity-90 transition-opacity"
            title="View inventory"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {lowStockCount} low stock alert{lowStockCount === 1 ? '' : 's'}
            </span>
          </Link>
        )}

        <span className="w-px h-4 bg-border hidden sm:block" />

        {/* User Role Badge & Sign Out Button */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 text-xs">
            <UserIcon className="w-3.5 h-3.5 text-text-tertiary" />
            <span className="font-semibold text-text-primary capitalize">{username}</span>
            <Badge
              variant={
                role === 'SUPER_ADMIN'
                  ? 'danger'
                  : role === 'WHOLESALE_STAFF'
                  ? 'warning'
                  : 'neutral'
              }
              className="text-3xs px-1.5 py-0.5"
            >
              {role}
            </Badge>
          </div>

          <button
            onClick={() => signOut({ callbackUrl: '/login' })}
            title="Sign Out"
            className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-text-secondary hover:text-danger hover:bg-danger-soft transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
