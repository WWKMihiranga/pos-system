'use client';

import React from 'react';
import { TooltipProvider } from '@/components/shadcn/tooltip';
import { Toaster } from '@/components/shadcn/sonner';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';
import { useIsDesktopDialog } from '@/hooks/use-media-query';

/** App-wide UI services: tooltips, the confirm dialog (useConfirm) and toasts (lib/toast). */
export function UiProviders({ children }: { children: React.ReactNode }) {
  const isDesktop = useIsDesktopDialog();

  return (
    <TooltipProvider delayDuration={300}>
      <ConfirmProvider>
        {children}
        {/* Phones: top-center so the thumb zone and bottom bars stay clear. */}
        <Toaster
          position={isDesktop ? 'bottom-right' : 'top-center'}
          closeButton={isDesktop}
          duration={4000}
          visibleToasts={3}
          offset={isDesktop ? 24 : 12}
        />
      </ConfirmProvider>
    </TooltipProvider>
  );
}
