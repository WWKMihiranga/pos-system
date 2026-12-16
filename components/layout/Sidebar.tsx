'use client';

import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { UserRole } from '@/types';
import { getActiveNavHref, getVisibleNavGroups, type NavItem } from '@/lib/navigation';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/shadcn/tooltip';
import { BrandMark, BrandWordmark } from '@/components/layout/BrandMark';
import { cn } from '@/lib/utils';

/*
 * Desktop/tablet navigation.
 *   768–1279px  → icon rail (labels in tooltips), so content keeps its width on tablets.
 *   ≥1280px     → full sidebar; the user can fold it into the rail (remembered per device).
 * Phones (<768px) use the bottom tab bar + menu sheet instead (see MobileNav/BottomTabBar).
 */

const COLLAPSED_KEY = 'paradent-sidebar-collapsed';
const COLLAPSE_EVENT = 'paradent-sidebar-collapsed-change';

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function setCollapsed(next: boolean) {
  try {
    localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
  } catch {
    /* private mode — state just won't persist */
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

interface SidebarProps {
  currentRole: UserRole;
}

export function Sidebar({ currentRole }: SidebarProps) {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);

  const groups = getVisibleNavGroups(currentRole);
  const activeHref = getActiveNavHref(
    groups.flatMap((g) => g.items),
    pathname,
    searchParams
  );

  // Label visibility: hidden in rail mode, shown on wide screens unless folded.
  const showLabel = collapsed ? 'hidden' : 'hidden xl:inline';
  const showBlock = collapsed ? 'hidden' : 'hidden xl:block';

  return (
    <aside
      aria-label="Main navigation"
      className={cn(
        'hidden md:flex h-full shrink-0 flex-col border-r border-border bg-surface print:hidden',
        'w-[4.5rem] transition-[width] duration-200 ease-out motion-reduce:transition-none',
        !collapsed && 'xl:w-64'
      )}
    >
      {/* Brand */}
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-4.5">
        <BrandMark />
        <BrandWordmark className={showBlock} />
      </div>

      {/* Navigation */}
      <nav className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-3">
        {groups.map((group, idx) => (
          <div key={group.title || idx} className={cn(idx > 0 && 'mt-4')}>
            {group.title ? (
              <>
                <h2
                  className={cn(
                    'mb-1 px-3 text-3xs font-semibold tracking-[0.08em] text-text-tertiary uppercase',
                    showBlock
                  )}
                >
                  {group.title}
                </h2>
                {/* Rail mode: a thin rule separates groups instead of a heading. */}
                <div
                  aria-hidden
                  className={cn('mx-auto mb-2 h-px w-6 bg-border', collapsed ? 'block' : 'xl:hidden')}
                />
              </>
            ) : null}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <SidebarLink
                    item={item}
                    active={item.href === activeHref}
                    showLabel={showLabel}
                    railOnly={collapsed}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* Fold toggle (wide screens only — tablets are always the rail) */}
      <div className="hidden xl:block shrink-0 border-t border-border p-3">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'flex h-10 w-full items-center gap-2.5 rounded-md px-3 text-sm font-medium text-text-secondary',
            'transition-colors hover:bg-surface-hover hover:text-text-primary',
            collapsed && 'justify-center px-0'
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4.5 shrink-0" />
          ) : (
            <PanelLeftClose className="size-4.5 shrink-0" />
          )}
          <span className={showLabel}>Collapse</span>
        </button>
      </div>
    </aside>
  );
}

function SidebarLink({
  item,
  active,
  showLabel,
  railOnly,
}: {
  item: NavItem;
  active: boolean;
  showLabel: string;
  railOnly: boolean;
}) {
  const Icon = item.icon;

  const link = (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      aria-label={item.name}
      className={cn(
        'group/nav relative flex h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors duration-150',
        'justify-center',
        !railOnly && 'xl:justify-start',
        active
          ? 'bg-chrome-100 font-semibold text-ink'
          : 'font-medium text-text-secondary hover:bg-chrome-50 hover:text-text-primary'
      )}
    >
      {/* Brand-red marker for the current page (identity colour, not an action). */}
      <span
        aria-hidden
        className={cn(
          'absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-brand transition-opacity',
          active ? 'opacity-100' : 'opacity-0'
        )}
      />
      <Icon
        aria-hidden
        className={cn(
          'size-[1.15rem] shrink-0',
          active ? 'text-ink' : 'text-chrome-500 group-hover/nav:text-chrome-700'
        )}
        strokeWidth={active ? 2.25 : 2}
      />
      <span className={cn('min-w-0 flex-1 truncate', showLabel)}>{item.name}</span>
      {item.badge && (
        <span
          className={cn(
            'shrink-0 rounded-sm border border-border px-1 py-px font-mono text-3xs text-text-tertiary',
            showLabel
          )}
        >
          {item.badge}
        </span>
      )}
    </Link>
  );

  return (
    <Tooltip delayDuration={250}>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      {/* Only needed while labels are hidden (rail mode). */}
      <TooltipContent side="right" sideOffset={10} className={cn(!railOnly && 'xl:hidden')}>
        {item.name}
      </TooltipContent>
    </Tooltip>
  );
}
