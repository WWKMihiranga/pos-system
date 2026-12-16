'use client';

import { toast as sonnerToast } from 'sonner';

/**
 * Single import point for user feedback, replacing `window.alert()`.
 *
 *   toast.success('Sale saved');
 *   toast.error(err instanceof Error ? err.message : 'Could not save sale');
 *
 * Keep the SAME message text as the alert being replaced (workflow parity).
 * Errors that block a checkout/payment step must ALSO be shown inline next to
 * the field or total — a toast alone is too easy to miss at the till.
 */
export const toast = {
  success: (message: string, description?: string) => sonnerToast.success(message, { description }),
  error: (message: string, description?: string) =>
    sonnerToast.error(message, { description, duration: 7000 }),
  /** Till errors that stop a sale: stays until the cashier closes it (like the old alert). */
  blocking: (message: string, description?: string) =>
    sonnerToast.error(message, { description, duration: Infinity, closeButton: true }),
  warning: (message: string, description?: string) =>
    sonnerToast.warning(message, { description, duration: 6000 }),
  info: (message: string, description?: string) => sonnerToast.info(message, { description }),
  loading: (message: string) => sonnerToast.loading(message),
  dismiss: (id?: string | number) => sonnerToast.dismiss(id),
  promise: sonnerToast.promise,
};
