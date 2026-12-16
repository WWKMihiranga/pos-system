import { TrayType } from '@/lib/cash-drawer-types';

export function getTrayShortLabel(tray: TrayType): string {
  switch (tray) {
    case 'MAIN':
      return 'Main Cash';
    case 'WHOLESALE':
      return 'Wholesale';
    default:
      return 'Retail';
  }
}

export function getTrayFullLabel(tray: TrayType): string {
  switch (tray) {
    case 'MAIN':
      return 'Main Cash';
    case 'WHOLESALE':
      return 'Wholesale Cash Tray';
    default:
      return 'Retail Cash Tray';
  }
}

export function getTrayContextLine(tray: TrayType): string {
  switch (tray) {
    case 'MAIN':
      return 'Office cash reserve managed by admin';
    case 'WHOLESALE':
      return 'Synchronized for Wholesale POS operations';
    default:
      return 'Synchronized for Retail POS operations';
  }
}

export function getTrayLogsHref(tray: TrayType): string {
  if (tray === 'MAIN') return '/settings/main-cash';
  return `/pos/cash-drawer?tray=${tray}`;
}
