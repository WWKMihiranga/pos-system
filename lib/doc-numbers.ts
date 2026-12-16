import { Prisma } from '@prisma/client';

/**
 * Safe document numbers (docs/security/DATA-INTEGRITY.md §2.4–2.5).
 *
 * Sequenced documents (returns, transfers, POs, production lines) keep their format
 * `<PREFIX>-<YEAR>-<NNNN>`, but the next number is the highest existing one for that year + 1
 * instead of "row count + 1" (which repeats after a delete and clashes when two are saved at once).
 * Callers wrap the create in `withUniqueRetry` so a simultaneous save simply takes the next number.
 */

/** Calendar year in Sri Lanka time (the shop's year, not the server's UTC year). */
export function documentYear(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', year: 'numeric' }).format(now));
}

/** `RET-2026-` style prefix for the current year. */
export function yearPrefix(code: string, now: Date = new Date()): string {
  return `${code}-${documentYear(now)}-`;
}

/** Next number after the highest existing one that starts with `prefix` (non-numeric tails are ignored). */
export function nextSequenceNumber(prefix: string, existing: string[], pad: number): string {
  let max = 0;
  for (const value of existing) {
    if (!value.startsWith(prefix)) continue;
    const tail = value.slice(prefix.length);
    if (/^\d+$/.test(tail)) max = Math.max(max, parseInt(tail, 10));
  }
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}

/** The till's proposed invoice number, or `<number>-2`, `-3`, … if it is already used. */
export function availableInvoiceNumber(base: string, taken: string[]): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base}-${i}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** True for a unique-constraint violation (optionally on a given column). */
export function isUniqueViolation(error: unknown, field?: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') return false;
  if (!field) return true;
  const target = (error.meta as { target?: unknown } | undefined)?.target;
  return Array.isArray(target) ? target.includes(field) : String(target ?? '').includes(field);
}

/** Run `fn`; if it fails on a unique clash of `field` (two saves at once), run it again (fresh number). */
export async function withUniqueRetry<T>(field: string, fn: () => Promise<T>, attempts = 5): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i >= attempts || !isUniqueViolation(error, field)) throw error;
    }
  }
}
