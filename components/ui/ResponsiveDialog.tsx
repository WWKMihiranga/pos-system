'use client';

import React from 'react';
import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/shadcn/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@/components/shadcn/drawer';
import { useIsDesktopDialog } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';

type DialogSize = 'sm' | 'md' | 'lg' | 'xl';

const sizeClasses: Record<DialogSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
};

export interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Optional leading element in the header (e.g. an icon tile or ChannelTag). */
  leading?: React.ReactNode;
  /** Sticky action row. On phones it sits above the home indicator. */
  footer?: React.ReactNode;
  size?: DialogSize;
  /** Block closing by overlay tap / Esc / swipe (e.g. while a payment is saving). */
  dismissible?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * One modal pattern for the whole app:
 *  - tablet/desktop (≥768px): centred dialog
 *  - phone: bottom sheet you can swipe down, with the actions in thumb reach
 * Header and footer stay fixed; only the body scrolls.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  leading,
  footer,
  size = 'md',
  dismissible = true,
  className,
  bodyClassName,
  children,
}: ResponsiveDialogProps) {
  const isDesktop = useIsDesktopDialog();

  // Many callers unmount the dialog the moment it closes, which skips Radix's own
  // focus return. Put keyboard focus back where it was, but only if nothing else
  // has claimed it (e.g. the till re-focusing its scan box).
  React.useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    return () => {
      requestAnimationFrame(() => {
        const current = document.activeElement;
        if (previous?.isConnected && (!current || current === document.body)) {
          previous.focus({ preventScroll: true });
        }
      });
    };
  }, [open]);

  const handleOpenChange = (next: boolean) => {
    if (!next && !dismissible) return;
    onOpenChange(next);
  };

  const header = (TitleEl: typeof DialogTitle, DescEl: typeof DialogDescription, CloseEl: React.ElementType) => (
    <div className="flex items-start gap-3 border-b border-border px-5 py-4">
      {leading}
      <div className="min-w-0 flex-1">
        <TitleEl className="font-display text-lg font-semibold leading-tight tracking-tight text-text-primary">
          {title}
        </TitleEl>
        {description ? (
          <DescEl className="mt-1 text-sm text-text-secondary">{description}</DescEl>
        ) : (
          <DescEl className="sr-only">{typeof title === 'string' ? title : 'Dialog'}</DescEl>
        )}
      </div>
      {dismissible && (
        <CloseEl asChild>
          <button
            type="button"
            aria-label="Close"
            className="-mr-2 -mt-1 flex size-10 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
          >
            <X className="size-5" />
          </button>
        </CloseEl>
      )}
    </div>
  );

  const body = (
    <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4', bodyClassName)}>
      {children}
    </div>
  );

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          showCloseButton={false}
          onInteractOutside={(e) => !dismissible && e.preventDefault()}
          onEscapeKeyDown={(e) => !dismissible && e.preventDefault()}
          className={cn(
            'flex max-h-[min(88vh,56rem)] flex-col gap-0 overflow-hidden rounded-lg p-0',
            sizeClasses[size],
            className
          )}
        >
          {header(DialogTitle, DialogDescription, DialogPrimitive.Close)}
          {body}
          {footer && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-canvas/60 px-5 py-3">
              {footer}
            </div>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={handleOpenChange} dismissible={dismissible} repositionInputs={false}>
      <DrawerContent className={cn('flex max-h-[92dvh] flex-col rounded-t-xl', className)}>
        {header(DrawerTitle, DrawerDescription, DrawerClose)}
        {body}
        {footer && (
          <div className="grid auto-cols-fr grid-flow-col gap-2 border-t border-border bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
