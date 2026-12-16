'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { ArrowLeft, Bell, Building2, LogOut, Menu, Search, ShoppingCart } from 'lucide-react';

import { CashDrawerPill } from '@/components/pos/CashDrawerPill';
import type { TrayType } from '@/lib/cash-drawer-types';
import { hasPermission } from '@/lib/permissions';
import { useAppRole } from '@/hooks/use-app-role';
import { useMediaQuery } from '@/hooks/use-media-query';
import { ROLE_LABELS, getActiveNavHref, getVisibleNavItems } from '@/lib/navigation';
import { useShell } from '@/components/layout/ShellContext';
import { UserInitials } from '@/components/layout/MobileNav';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import { cn } from '@/lib/utils';

const iconButton =
  'flex size-10 shrink-0 items-center justify-center rounded-md text-chrome-600 transition-colors hover:bg-chrome-100 hover:text-ink active:bg-chrome-200 pointer-coarse:size-11';

function formatClock(date: Date) {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function TopHeader() {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const { role } = useAppRole();
  const { setMenuOpen, setSearchOpen } = useShell();
  const [timeString, setTimeString] = useState('');
  const [lowStockCount, setLowStockCount] = useState<number | null>(null);
  const isDesktop = useMediaQuery('(min-width: 1024px)', true);
  const isPosRoute = pathname.startsWith('/pos');

  const isRetailStaff =
    role != null &&
    hasPermission(role, 'canViewRetailInventory') &&
    !hasPermission(role, 'canManageInventory');
  const isWholesaleStaff =
    role != null &&
    hasPermission(role, 'canViewWholesaleInventory') &&
    !hasPermission(role, 'canManageInventory');

  const canSeeAlerts =
    role != null &&
    (hasPermission(role, 'canManageInventory') ||
      hasPermission(role, 'canViewRetailInventory') ||
      hasPermission(role, 'canViewWholesaleInventory'));

  // Minute-level clock (re-checks every 15s; no per-second re-renders).
  useEffect(() => {
    const update = () => setTimeString(formatClock(new Date()));
    update();
    const interval = setInterval(update, 15_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!role) return;

    const scope = isRetailStaff ? 'RETAIL' : isWholesaleStaff ? 'WHOLESALE' : 'ALL';
    if (!canSeeAlerts) return;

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
  }, [role, isRetailStaff, isWholesaleStaff, canSeeAlerts]);

  const username = session?.user?.username || session?.user?.name || 'Staff';

  if (!role) {
    return null;
  }
  const isRetailPos = pathname.startsWith('/pos/retail');
  const isWholesalePos = pathname.startsWith('/pos/wholesale');
  const isPosTerminal = isRetailPos || isWholesalePos;
  const showRetailPosNav = isRetailStaff;
  const showWholesalePosNav = isWholesaleStaff;
  const showRetailCash = hasPermission(role, 'canAccessRetailPos');
  const showWholesaleCash =
    hasPermission(role, 'canAccessWholesalePos') && !isRetailPos;
  const showMainCash = hasPermission(role, 'canManageCreditLimits');

  // Same trays as before: a till shows only its own tray (+ Main for managers).
  const trays: TrayType[] = [];
  if (isRetailPos) {
    if (showRetailCash) trays.push('RETAIL');
  } else if (isWholesalePos) {
    if (showWholesaleCash) trays.push('WHOLESALE');
  } else {
    if (showRetailCash) trays.push('RETAIL');
    if (showWholesaleCash) trays.push('WHOLESALE');
  }
  if (showMainCash) trays.push('MAIN');

  // Phones/tablets: trays move to a strip under the header (tills keep theirs inline).
  const traysInHeader = isDesktop || isPosTerminal;
  const showPosShortcuts = !isPosTerminal && (showRetailPosNav || showWholesalePosNav);

  const lowStockHref = isRetailStaff
    ? '/inventory?pool=RETAIL'
    : isWholesaleStaff
    ? '/inventory?pool=WHOLESALE'
    : '/inventory';

  const backHref = isRetailPos
    ? '/inventory?pool=RETAIL'
    : isWholesalePos
    ? '/inventory?pool=WHOLESALE'
    : '/inventory';
  const backLabel = isRetailPos ? 'Retail stock' : isWholesalePos ? 'Wholesale stock' : 'Stock overview';
  const posLabel = isWholesalePos ? 'Wholesale POS' : isRetailPos ? 'Retail POS' : 'POS';

  const navItems = getVisibleNavItems(role);
  const activeHref = getActiveNavHref(navItems, pathname, searchParams);
  const pageTitle = navItems.find((item) => item.href === activeHref)?.name ?? 'Paradent POS';

  const posShortcuts = showPosShortcuts ? (
    <div className="flex items-center gap-2">
      {showRetailPosNav && (
        <Link
          href="/pos/retail"
          className="flex h-9 items-center gap-2 rounded-md bg-ink px-3.5 text-xs font-semibold text-white transition-colors hover:bg-chrome-800 pointer-coarse:h-10"
        >
          <ShoppingCart aria-hidden className="size-4 text-retail-soft" />
          Retail POS
        </Link>
      )}
      {showWholesalePosNav && (
        <Link
          href="/pos/wholesale"
          className="flex h-9 items-center gap-2 rounded-md border border-border-strong bg-surface px-3.5 text-xs font-semibold text-text-primary transition-colors hover:bg-chrome-50 pointer-coarse:h-10"
        >
          <Building2 aria-hidden className="size-4 text-wholesale" />
          Wholesale POS
        </Link>
      )}
    </div>
  ) : null;

  const trayPills = trays.map((tray) => <CashDrawerPill key={tray} tray={tray} />);

  return (
    <>
      <header className="flex h-14 shrink-0 select-none items-center justify-between gap-2 border-b border-border bg-surface px-2 sm:px-4 md:h-16 md:px-6 print:hidden">
        {/* Left */}
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
          {isPosRoute ? (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                className={iconButton}
              >
                <Menu aria-hidden className="size-5" />
              </button>
              <Link
                href={backHref}
                aria-label={`Back to ${backLabel.toLowerCase()}`}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-text-secondary transition-colors hover:bg-chrome-100 hover:text-text-primary pointer-coarse:h-11"
              >
                <ArrowLeft aria-hidden className="size-4" />
                <span className="hidden sm:inline">{backLabel}</span>
              </Link>
              <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
              <span className="hidden truncate font-display text-base font-semibold tracking-wide text-ink sm:inline">
                {posLabel}
              </span>
              {traysInHeader && trays.length > 0 && (
                <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
              )}
              {!isPosTerminal && isDesktop && posShortcuts}
              {traysInHeader && <div className="flex min-w-0 items-center gap-2">{trayPills}</div>}
            </>
          ) : (
            <>
              <h1 className="truncate px-2 font-display text-lg font-semibold tracking-wide text-ink md:hidden">
                {pageTitle}
              </h1>
              <div className="hidden items-center gap-3 md:flex">
                {posShortcuts}
                {traysInHeader && trays.length > 0 && (
                  <>
                    {posShortcuts && <span aria-hidden className="h-5 w-px bg-border" />}
                    <div className="flex items-center gap-2">{trayPills}</div>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search screens"
            className={cn(iconButton, 'lg:hidden', isPosTerminal && 'max-sm:hidden')}
          >
            <Search aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden h-9 w-52 items-center gap-2 rounded-md border border-border bg-chrome-50 px-3 text-xs text-text-tertiary transition-colors hover:border-chrome-400 hover:bg-surface lg:flex"
          >
            <Search aria-hidden className="size-4 text-chrome-500" />
            <span className="flex-1 text-left">Go to screen…</span>
            <kbd className="rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-3xs text-text-secondary">
              Ctrl K
            </kbd>
          </button>

          <span className="hidden px-2 font-mono text-xs tabular-nums text-text-secondary md:inline">
            {timeString || '--:-- --'}
          </span>

          {canSeeAlerts && lowStockCount != null && lowStockCount > 0 && (
            <Link
              href={lowStockHref}
              title="View inventory"
              aria-label={`${lowStockCount} low stock alert${lowStockCount === 1 ? '' : 's'}`}
              className={cn(iconButton, 'relative xl:w-auto xl:gap-2 xl:px-3')}
            >
              <Bell aria-hidden className="size-5 xl:size-4" />
              <span className="absolute top-1 right-1 grid min-w-4.5 place-items-center rounded-full bg-danger px-1 text-[0.625rem] leading-4.5 font-bold text-white tabular-nums xl:static xl:min-w-0 xl:rounded-sm xl:px-1.5 xl:leading-5">
                {lowStockCount}
              </span>
              <span className="hidden text-xs font-medium text-text-secondary xl:inline">low stock</span>
            </Link>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Account"
              className="flex h-10 items-center gap-2.5 rounded-md pr-1 pl-1 transition-colors hover:bg-chrome-100 data-[state=open]:bg-chrome-100 pointer-coarse:h-11 lg:pr-3"
            >
              <UserInitials name={username} />
              <span className="hidden min-w-0 text-left leading-tight lg:block">
                <span className="block max-w-36 truncate text-xs font-semibold capitalize text-text-primary">
                  {username}
                </span>
                <span className="block text-2xs text-text-tertiary">{ROLE_LABELS[role]}</span>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-60">
              <DropdownMenuLabel className="py-2">
                <span className="block truncate text-sm font-semibold capitalize text-text-primary">
                  {username}
                </span>
                <span className="block text-xs font-normal text-text-secondary">{ROLE_LABELS[role]}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="min-h-10" onSelect={() => setSearchOpen(true)}>
                <Search aria-hidden className="text-chrome-500" />
                Go to screen
                <DropdownMenuShortcut>Ctrl K</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem className="min-h-10" onSelect={() => signOut({ callbackUrl: '/login' })}>
                <LogOut aria-hidden className="text-danger" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Phones & tablets: POS shortcuts + cash trays as a swipeable strip. */}
      {!traysInHeader && (trays.length > 0 || (showPosShortcuts && isPosRoute)) && (
        <div className="scrollbar-none flex shrink-0 items-center gap-2 overflow-x-auto border-b border-border bg-surface px-3 py-2 md:px-6 print:hidden">
          {isPosRoute && posShortcuts}
          {trayPills}
        </div>
      )}
    </>
  );
}
