'use client';

import React from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

/**
 * Shell for the app's existing hand-built modals (Phase 4).
 * Keeps each modal's own header/fields/buttons as children, and adds:
 *   - phone: bottom sheet (full width, rounded top, safe-area padding)
 *   - ≥768px: centred dialog
 *   - focus trap, Esc to close, accessible title, page scroll lock
 * Outside clicks do NOT close it (same as before — protects half-filled forms).
 *
 * Do not put printable layouts (#printable-*) inside: see DESIGN-SYSTEM.md.
 */
export function ModalFrame({
  title,
  onClose,
  className,
  dismissible = true,
  children,
}: {
  /** Read by screen readers; the visible heading stays in the children. */
  title: string;
  onClose: () => void;
  /** Width on ≥768px, e.g. "md:max-w-xl". */
  className?: string;
  /** false while saving: Esc does nothing. */
  dismissible?: boolean;
  children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open && dismissible) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-ink/45 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onInteractOutside={(e) => e.preventDefault()}
          className={cn(
            'fixed z-50 flex flex-col overflow-y-auto overscroll-contain bg-surface text-text-primary shadow-float outline-none',
            // phone: bottom sheet
            'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl border-t border-border pb-[env(safe-area-inset-bottom)]',
            'data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-8 data-[state=open]:duration-300',
            // tablet/desktop: centred dialog
            'md:inset-x-auto md:bottom-auto md:top-1/2 md:left-1/2 md:w-[calc(100%-3rem)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2',
            'md:max-h-[90vh] md:rounded-lg md:border md:pb-0 md:data-[state=open]:slide-in-from-bottom-0 md:data-[state=open]:zoom-in-95 md:data-[state=open]:duration-200',
            className
          )}
        >
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
          <div aria-hidden className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-chrome-200 md:hidden" />
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
