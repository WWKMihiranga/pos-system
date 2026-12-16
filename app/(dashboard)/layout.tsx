'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopHeader } from '@/components/layout/TopHeader';
import { useAppRole } from '@/hooks/use-app-role';
import { canAccessRoute, getDefaultRouteForRole } from '@/lib/route-access';

import { PageLoadingScreen } from '@/components/ui/NavigationLoadingScreen';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { role, isLoading, isAuthenticated } = useAppRole();

  const isPosRoute = pathname.startsWith('/pos');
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
    return (
      <div className="flex h-screen w-full items-center justify-center bg-canvas text-text-secondary text-sm font-medium">
        Loading Paradent POS...
      </div>
    );
  }

  if (!canAccessRoute(role, pathname)) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-canvas text-text-secondary text-sm font-medium">
        Redirecting...
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-canvas text-text-primary overflow-hidden">
      {!isPosRoute && <Sidebar currentRole={role} />}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopHeader />
        <main
          className={
            isPosTerminal
              ? 'relative flex-1 min-h-0 overflow-hidden'
              : isPosRoute
              ? 'relative flex-1 min-h-0 overflow-y-auto'
              : 'relative flex-1 min-h-0 overflow-y-auto p-4 md:p-6'
          }
        >
          <React.Suspense fallback={null}>
            <PageLoadingScreen />
          </React.Suspense>
          {children}
        </main>
      </div>
    </div>
  );
}
