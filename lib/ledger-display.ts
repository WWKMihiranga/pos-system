export type LedgerSortOrder = 'newest' | 'oldest' | 'amount_high' | 'amount_low';

export const LEDGER_SORT_OPTIONS: { value: LedgerSortOrder; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'amount_high', label: 'Amount (high → low)' },
  { value: 'amount_low', label: 'Amount (low → high)' },
];

export function sortLedgerRows<T>(
  rows: T[],
  order: LedgerSortOrder,
  accessors: {
    date: (row: T) => string;
    amount?: (row: T) => number;
  }
): T[] {
  const copy = [...rows];
  const amountOf = accessors.amount ?? (() => 0);

  copy.sort((a, b) => {
    if (order === 'amount_high' || order === 'amount_low') {
      const diff = amountOf(b) - amountOf(a);
      if (diff !== 0) return order === 'amount_high' ? diff : -diff;
      return new Date(accessors.date(b)).getTime() - new Date(accessors.date(a)).getTime();
    }

    const dateDiff = new Date(accessors.date(a)).getTime() - new Date(accessors.date(b)).getTime();
    return order === 'oldest' ? dateDiff : -dateDiff;
  });

  return copy;
}

export function filterLedgerByType<T extends { type: string }>(
  rows: T[],
  typeFilter: string
): T[] {
  if (!typeFilter || typeFilter === 'ALL') return rows;
  return rows.filter((row) => row.type === typeFilter);
}

/** Debit/credit line amount for statement rows. */
export function statementLineAmount(row: { debit?: number; credit?: number }): number {
  return Math.max(row.debit ?? 0, row.credit ?? 0);
}
