'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { LogOut } from 'lucide-react';
import type { UserRole } from '@/types';
import { ROLE_LABELS, getActiveNavHref, getVisibleNavGroups } from '@/lib/navigation';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/shadcn/sheet';
import { BrandMark, BrandWordmark } from '@/components/layout/BrandMark';
import { useShell } from '@/components/layout/ShellContext';
import { cn } from '@/lib/utils';

/**
 * Full menu as a left sheet. Opened from the phone tab bar ("Menu") and from the
 * header menu button on POS screens (where the sidebar is hidden at every size).
 * Same destinations as the sidebar — both read lib/navigation.ts.
 */
export function MobileNav({ role }: { role: UserRole }) {
  const { menuOpen, setMenuOpen } = useShell();
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const { data: session } = useSession();

  const groups = getVisibleNavGroups(role);
  const activeHref = getActiveNavHref(
    groups.flatMap((g) => g.items),
    pathname,
    searchParams
  );
  const username = session?.user?.username || session?.user?.name || 'Staff';

  return (
    <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
      <SheetContent
        side="left"
        className="w-[min(20rem,86vw)] gap-0 border-border bg-surface p-0 sm:max-w-xs data-[state=open]:duration-300 data-[state=closed]:duration-200"
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-4 pt-[env(safe-area-inset-top)]">
          <BrandMark />
          <BrandWordmark />
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">All sections you can open</SheetDescription>
        </div>

        <nav aria-label="Main navigation" className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3">
          {groups.map((group, idx) => (
            <div key={group.title || idx} className={cn(idx > 0 && 'mt-4')}>
              {group.title && (
                <h2 className="mb-1 px-3 text-3xs font-semibold tracking-[0.08em] text-text-tertiary uppercase">
                  {group.title}
                </h2>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === activeHref;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setMenuOpen(false)}
                        className={cn(
                          'relative flex h-12 items-center gap-3 rounded-md px-3 text-[0.9375rem] transition-colors active:bg-chrome-100',
                          active ? 'bg-chrome-100 font-semibold text-ink' : 'font-medium text-text-secondary'
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            'absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full bg-brand',
                            active ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        <Icon aria-hidden className={cn('size-5 shrink-0', active ? 'text-ink' : 'text-chrome-500')} />
                        <span className="min-w-0 flex-1 truncate">{item.name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3 px-1">
            <UserInitials name={username} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold capitalize text-text-primary">{username}</p>
              <p className="truncate text-xs text-text-secondary">{ROLE_LABELS[role]}</p>
            </div>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: '/login' })}
              className="flex h-11 items-center gap-2 rounded-md border border-border px-3.5 text-sm font-medium text-text-primary transition-colors hover:bg-chrome-100 active:bg-chrome-100"
            >
              <LogOut aria-hidden className="size-4 text-danger" />
              Sign out
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Two-letter avatar: chrome plate with ink letters. */
export function UserInitials({ name, className }: { name: string; className?: string }) {
  const initials =
    name
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'U';
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full border border-chrome-300 bg-chrome-100 text-xs font-semibold text-ink',
        className
      )}
    >
      {initials}
    </span>
  );
}
