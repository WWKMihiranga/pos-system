'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { CornerDownLeft, LogOut } from 'lucide-react';
import type { UserRole } from '@/types';
import { getVisibleNavGroups } from '@/lib/navigation';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/shadcn/command';
import { useShell } from '@/components/layout/ShellContext';

/**
 * Ctrl/⌘ + K: jump to any screen this role can already open. Navigation only —
 * it never performs actions other than "Sign out".
 */
export function CommandPalette({ role }: { role: UserRole }) {
  const router = useRouter();
  const { searchOpen, setSearchOpen } = useShell();
  const groups = getVisibleNavGroups(role);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!searchOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, setSearchOpen]);

  const go = (href: string) => {
    setSearchOpen(false);
    router.push(href);
  };

  return (
    <CommandDialog
      open={searchOpen}
      onOpenChange={setSearchOpen}
      title="Go to"
      description="Search screens by name"
      className="top-[12vh] translate-y-0 sm:max-w-lg"
    >
      <CommandInput placeholder="Go to… (e.g. sales, cheques, stock)" />
      <CommandList className="max-h-[min(60vh,26rem)]">
        <CommandEmpty>No screen matches that.</CommandEmpty>
        {groups.map((group, idx) => (
          <CommandGroup key={group.title || idx} heading={group.title || 'Overview'}>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.href}
                  value={`${item.name} ${group.title} ${item.badge ?? ''}`}
                  onSelect={() => go(item.href)}
                  className="group/cmd min-h-11 gap-3 rounded-md data-[selected=true]:bg-chrome-100"
                >
                  <Icon aria-hidden className="text-chrome-500 group-data-[selected=true]/cmd:text-ink" />
                  <span className="flex-1 truncate">{item.name}</span>
                  <CornerDownLeft
                    aria-hidden
                    className="!size-3.5 text-chrome-400 opacity-0 group-data-[selected=true]/cmd:opacity-100"
                  />
                </CommandItem>
              );
            })}
          </CommandGroup>
        ))}
        <CommandSeparator />
        <CommandGroup heading="Account">
          <CommandItem
            value="Sign out log out"
            onSelect={() => {
              setSearchOpen(false);
              void signOut({ callbackUrl: '/login' });
            }}
            className="min-h-11 gap-3 rounded-md data-[selected=true]:bg-chrome-100"
          >
            <LogOut aria-hidden className="text-danger" />
            <span>Sign out</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
