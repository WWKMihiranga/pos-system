'use client';

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/shadcn/alert-dialog';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

export type ConfirmOptions = {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for destructive or irreversible actions (delete, restore, reset). */
  tone?: 'default' | 'danger';
};

type ConfirmFn = (options: ConfirmOptions | string) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/**
 * Drop-in replacement for `window.confirm()` that works well on phones:
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm('Delete this backup?'))) return;
 *   if (!(await confirm({ title: 'Reset Main Cash?', tone: 'danger', confirmLabel: 'Reset' }))) return;
 */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used inside <ConfirmProvider>');
  }
  return ctx;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmOptions>({ title: '' });
  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  const settle = useCallback((value: boolean) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setOpen(false);
  }, []);

  const confirm = useCallback<ConfirmFn>((input) => {
    // A previous prompt still pending resolves as "cancel" so callers never hang.
    resolverRef.current?.(false);
    setOptions(typeof input === 'string' ? { title: input } : input);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const isDanger = options.tone === 'danger';
  const Icon = isDanger ? AlertTriangle : HelpCircle;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog open={open} onOpenChange={(next) => !next && settle(false)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] gap-5 rounded-lg p-5 sm:max-w-md sm:p-6">
          <AlertDialogHeader className="grid-cols-[auto_1fr] grid-rows-1 place-items-start gap-x-4 gap-y-1 text-left">
            {/* Neutral tile, coloured glyph — icon and background never share a colour family. */}
            <span
              aria-hidden
              className="row-span-2 mt-0.5 flex size-10 items-center justify-center rounded-md border border-border bg-canvas"
            >
              <Icon className={cn('size-5', isDanger ? 'text-danger' : 'text-text-secondary')} />
            </span>
            <AlertDialogTitle className="text-base font-semibold leading-snug text-text-primary">
              {options.title}
            </AlertDialogTitle>
            {options.description ? (
              <AlertDialogDescription className="text-sm text-text-secondary">
                {options.description}
              </AlertDialogDescription>
            ) : (
              <AlertDialogDescription className="sr-only">Please confirm to continue.</AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            {/* Radix focuses Cancel on open, so Enter never confirms a destructive action by accident. */}
            <AlertDialogPrimitive.Cancel asChild>
              <Button variant="secondary" size="lg" className="sm:h-10 sm:text-sm">
                {options.cancelLabel ?? 'Cancel'}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <Button
              variant={isDanger ? 'danger' : 'primary'}
              size="lg"
              className="sm:h-10 sm:text-sm"
              onClick={() => settle(true)}
            >
              {options.confirmLabel ?? 'Confirm'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
}
