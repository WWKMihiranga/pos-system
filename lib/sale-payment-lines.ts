import type { PaymentMethod, SalePaymentLine } from '@/types';
import { formatCurrency } from '@/lib/pricing-engine';

export const WHOLESALE_PAYMENT_METHODS = ['CASH', 'CHEQUE'] as const satisfies readonly PaymentMethod[];

export type WholesaleCheckoutMethod = (typeof WHOLESALE_PAYMENT_METHODS)[number];

/** Customer on-account payments on dealer ledger. */
export const ON_ACCOUNT_PAYMENT_METHODS = ['CASH', 'CHEQUE'] as const satisfies readonly PaymentMethod[];

export type OnAccountPaymentMethod = (typeof ON_ACCOUNT_PAYMENT_METHODS)[number];

export function activePaymentLines(lines: SalePaymentLine[]): SalePaymentLine[] {
  return lines.filter((line) => line.amount > 0);
}

export function sumPaymentLines(lines: SalePaymentLine[]): number {
  return lines.reduce((sum, line) => sum + Math.max(0, line.amount), 0);
}

export function resolveSalePaymentMethodFromLines(lines: SalePaymentLine[]): PaymentMethod {
  const active = activePaymentLines(lines);
  if (active.length === 0) return 'CREDIT';
  if (active.length === 1) return active[0].paymentMethod;
  return 'SPLIT';
}

export function formatPaymentBreakdown(lines: SalePaymentLine[]): string {
  return activePaymentLines(lines)
    .map((line) => `${line.paymentMethod.replace(/_/g, ' ')} ${formatCurrency(line.amount)}`)
    .join(' · ');
}
