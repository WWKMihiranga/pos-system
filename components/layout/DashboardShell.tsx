'use client';

import React, { ViewTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopHeader } from '@/components/layout/TopHeader';
import { MobileNav } from '@/components/layout/MobileNav';
import { BottomTabBar } from '@/components/layout/BottomTabBar';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { ShellProvider } from '@/components/layout/ShellContext';
import { BrandMark } from '@/components/layout/BrandMark';
import { useAppRole } from '@/hooks/use-app-role';
import { canAccessRoute, getDefaultRouteForRole } from '@/lib/route-access';
import { cn } from '@/lib/utils';

import { PageLoadingScreen } from '@/components/ui/NavigationLoadingScreen';

function ShellMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh w-full flex-col items-center justify-center gap-3 bg-canvas text-sm font-medium text-text-secondary">
      <BrandMark className="animate-pulse" />
      {children}
    </div>
  );
}

/** The signed-in app frame: menus, header and the role redirect. */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { role, isLoading, isAuthenticated } = useAppRole();

  // The two tills fill the content area edge to edge and hide the phone tab bar
  // (their cart bar sits there). They keep the sidebar like every other screen.
  const isPosTerminal =
    pathname.startsWith('/pos/retail') || pathname.startsWith('/pos/wholesale');

  React.useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated || !role) {
      router.replace('/login');
      return;
    }

    if (!canAccessRoute(role, pathname)) {
      router.replace(getDefaultRouteForRole(role));
    }
  }, [isLoading, isAuthenticated, role, pathname, router]);

  if (isLoading || !role) {
    return <ShellMessage>Loading Paradent POS...</ShellMessage>;
  }

  if (!canAccessRoute(role, pathname)) {
    return <ShellMessage>Redirecting...</ShellMessage>;
  }

  return (
    <ShellProvider>
      <div className="flex h-dvh bg-canvas text-text-primary overflow-hidden">
        {/* Every screen, tills included, keeps the sidebar (icon rail on tablets; hidden on phones). */}
        <React.Suspense fallback={null}>
          <Sidebar currentRole={role} />
        </React.Suspense>

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <React.Suspense fallback={<div className="h-14 shrink-0 border-b border-border bg-surface md:h-16" />}>
            <TopHeader />
          </React.Suspense>
          <main
            className={cn(
              'relative flex-1 min-h-0',
              isPosTerminal
                ? 'overflow-hidden'
                : 'overflow-y-auto px-3 py-4 sm:px-4 md:p-6 xl:px-8',
              // Room for the phone tab bar (not shown on the tills).
              !isPosTerminal && 'max-md:pb-[calc(5rem+env(safe-area-inset-bottom))]'
            )}
          >
            <React.Suspense fallback={null}>
              <PageLoadingScreen />
            </React.Suspense>
            <ViewTransition key={pathname} enter="page-enter" exit="page-exit" default="none">
              <div className={cn(isPosTerminal && 'h-full')}>{children}</div>
            </ViewTransition>
          </main>
        </div>
      </div>

      <React.Suspense fallback={null}>
        {!isPosTerminal && <BottomTabBar role={role} />}
        <MobileNav role={role} />
      </React.Suspense>
      <CommandPalette role={role} />
    </ShellProvider>
  );
}
