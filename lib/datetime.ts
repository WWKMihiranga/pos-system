/** Shop-local display (Sri Lanka). Stored timestamps remain UTC in the database. */
export const SHOP_TIME_ZONE = 'Asia/Colombo';

export function parseDateTime(value: string | Date | number | null | undefined): Date | null {
  if (value == null || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(
  value: string | Date | number | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = parseDateTime(value);
  if (!date) return '—';

  return date.toLocaleString('en-LK', {
    timeZone: SHOP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...options,
  });
}

export function formatDateOnly(value: string | Date | number | null | undefined): string {
  const date = parseDateTime(value);
  if (!date) return '—';

  return date.toLocaleDateString('en-LK', {
    timeZone: SHOP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}
