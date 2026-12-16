import { SHOP_TIME_ZONE } from '@/lib/datetime';

/** Earliest calendar year shown in reports period pickers. */
export const ANALYTICS_START_YEAR = 2026;

/** Calendar date in shop timezone (YYYY-MM-DD). */
export function shopDateKey(value: Date): string {
  return value.toLocaleDateString('en-CA', { timeZone: SHOP_TIME_ZONE });
}

/** Calendar month in shop timezone (YYYY-MM). */
export function shopMonthKey(value: Date): string {
  return shopDateKey(value).slice(0, 7);
}

export function parseYearMonth(value: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

/** Inclusive calendar month bounds in shop TZ; `end` is exclusive (start of next month). */
export function shopMonthRangeUtc(year: number, month: number): { start: Date; end: Date } {
  const mm = String(month).padStart(2, '0');
  const start = new Date(`${year}-${mm}-01T00:00:00+05:30`);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const end = new Date(`${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+05:30`);
  return { start, end };
}

export function daysInShopMonth(year: number, month: number): number {
  const { start, end } = shopMonthRangeUtc(year, month);
  return Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

export function dayKeysForShopMonth(year: number, month: number): string[] {
  const count = daysInShopMonth(year, month);
  const mm = String(month).padStart(2, '0');
  const keys: string[] = [];
  for (let day = 1; day <= count; day++) {
    keys.push(`${year}-${mm}-${String(day).padStart(2, '0')}`);
  }
  return keys;
}

export function formatShopMonthLabel(year: number, month: number): string {
  const { start } = shopMonthRangeUtc(year, month);
  return start.toLocaleDateString('en-LK', {
    timeZone: SHOP_TIME_ZONE,
    month: 'long',
    year: 'numeric',
  });
}

export function currentShopMonthKey(reference = new Date()): string {
  return shopMonthKey(reference);
}

export function lastNDayKeys(dayCount: number, fromDate = new Date()): string[] {
  const keys: string[] = [];
  const msPerDay = 24 * 60 * 60 * 1000;
  for (let offset = dayCount - 1; offset >= 0; offset--) {
    const d = new Date(fromDate.getTime() - offset * msPerDay);
    keys.push(shopDateKey(d));
  }
  return keys;
}

export function startOfShopDayUtc(daysAgo: number): Date {
  const keys = lastNDayKeys(daysAgo + 1);
  const oldest = keys[0];
  return new Date(`${oldest}T00:00:00+05:30`);
}

export function isInRange(date: Date, start: Date, end: Date): boolean {
  return date >= start && date < end;
}

/** Month keys (YYYY-MM) for the last `count` calendar months including current. */
export function recentShopMonthKeys(count: number, reference = new Date()): string[] {
  const keys: string[] = [];
  let y = parseInt(shopMonthKey(reference).slice(0, 4), 10);
  let m = parseInt(shopMonthKey(reference).slice(5, 7), 10);
  for (let i = 0; i < count; i++) {
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return keys;
}
