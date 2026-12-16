'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Menu } from 'lucide-react';
import type { UserRole } from '@/types';
import { getActiveNavHref, getMobileTabs, getVisibleNavItems } from '@/lib/navigation';
import { useShell } from '@/components/layout/ShellContext';
import { cn } from '@/lib/utils';

/**
 * Phone-only tab bar (thumb zone): the role's 4 most-used existing screens + Menu.
 * Hidden on the POS tills, which own the bottom of the screen for the cart.
 */
export function BottomTabBar({ role }: { role: UserRole }) {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const { menuOpen, setMenuOpen } = useShell();

  const tabs = getMobileTabs(role);
  // Active = the most specific nav match overall, so e.g. /inventory/products does not light "Stock".
  const activeHref = getActiveNavHref(getVisibleNavItems(role), pathname, searchParams);
  const tabIsActive = tabs.some((t) => t.href === activeHref);

  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md supports-[backdrop-filter]:bg-surface/85 md:hidden print:hidden"
    >
      <ul className="grid h-16 grid-cols-5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.href === activeHref;
          return (
            <li key={tab.href} className="contents">
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 text-[0.6875rem] leading-none transition-colors active:bg-chrome-100',
                  active ? 'font-semibold text-ink' : 'font-medium text-text-tertiary'
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-0 h-[3px] w-8 rounded-b-full bg-brand transition-opacity duration-150',
                    active ? 'opacity-100' : 'opacity-0'
                  )}
                />
                <Icon aria-hidden className="size-[1.35rem]" strokeWidth={active ? 2.25 : 1.9} />
                <span className="max-w-full truncate px-1">{tab.shortName ?? tab.name}</span>
              </Link>
            </li>
          );
        })}
        {/* Fill empty slots so "Menu" always sits at the far right. */}
        {Array.from({ length: Math.max(0, 4 - tabs.length) }).map((_, i) => (
          <li key={`spacer-${i}`} aria-hidden />
        ))}
        <li className="contents">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            className={cn(
              'relative flex flex-col items-center justify-center gap-1 text-[0.6875rem] leading-none transition-colors active:bg-chrome-100',
              !tabIsActive && activeHref ? 'font-semibold text-ink' : 'font-medium text-text-tertiary'
            )}
          >
            <span
              aria-hidden
              className={cn(
                'absolute top-0 h-[3px] w-8 rounded-b-full bg-brand',
                !tabIsActive && activeHref ? 'opacity-100' : 'opacity-0'
              )}
            />
            <Menu aria-hidden className="size-[1.35rem]" strokeWidth={1.9} />
            <span>Menu</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
