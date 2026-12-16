export const BACKUP_INTERVAL_VALUES = ['8H', '1D', '1W', '1M'] as const;
export type BackupInterval = (typeof BACKUP_INTERVAL_VALUES)[number];

export const BACKUP_INTERVAL_OPTIONS: Array<{ value: BackupInterval; label: string }> = [
  { value: '8H', label: 'Every 8 hours' },
  { value: '1D', label: 'Every 1 day' },
  { value: '1W', label: 'Every 1 week' },
  { value: '1M', label: 'Every 1 month' },
];

export function parseBackupInterval(value: unknown): BackupInterval | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toUpperCase();
  return (BACKUP_INTERVAL_VALUES as readonly string[]).includes(v) ? (v as BackupInterval) : null;
}

export function backupIntervalMs(interval: BackupInterval): number {
  switch (interval) {
    case '8H':
      return 8 * 60 * 60 * 1000;
    case '1D':
      return 24 * 60 * 60 * 1000;
    case '1W':
      return 7 * 24 * 60 * 60 * 1000;
    case '1M':
      return 30 * 24 * 60 * 60 * 1000;
    default:
      return 24 * 60 * 60 * 1000;
  }
}

export function backupIntervalLabel(interval: BackupInterval): string {
  return BACKUP_INTERVAL_OPTIONS.find((o) => o.value === interval)?.label ?? interval;
}

export function resolveBackupInterval(raw?: string | null): BackupInterval {
  return parseBackupInterval(raw ?? '1D') ?? '1D';
}
