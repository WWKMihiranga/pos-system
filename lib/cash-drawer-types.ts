export interface CashDrawerData {
  openingFloat: number;
  cashSales: number;
  manualAdds: number;
  cashDrops: number;
  lastUpdated: string;
}

export type TrayType = 'RETAIL' | 'WHOLESALE' | 'MAIN';

export const CASH_TRAY_OPTIONS: TrayType[] = ['RETAIL', 'WHOLESALE', 'MAIN'];

export type CashDrawerLogType =
  | 'SHIFT_RESET'
  | 'CASH_SALE'
  | 'MANUAL_ADD'
  | 'CASH_DROP'
  | 'FLOAT_UPDATE'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN';

export interface CashDrawerLogEntry {
  id: string;
  timestamp: string;
  type: CashDrawerLogType;
  amount: number;
  balanceAfter: number;
  note?: string;
  terminal: TrayType | 'SYSTEM';
}

export type PosTrayType = 'RETAIL' | 'WHOLESALE';

export type CashDropDestination = 'MAIN' | 'OTHER';

/** Main office liquidity: physical cash + cheques held in register. */
export interface MainCashSummary {
  cash: number;
  chequesInRegister: number;
  total: number;
}

export function getDrawerTotal(data: CashDrawerData): number {
  return Math.max(
    0,
    data.openingFloat + data.cashSales + (data.manualAdds || 0) - data.cashDrops
  );
}

export function isTransferLogType(type: CashDrawerLogType): boolean {
  return type === 'TRANSFER_IN' || type === 'TRANSFER_OUT';
}

export type CashDrawerActionPayload =
  | { action: 'recordCashSale'; tray: TrayType; amount: number; note?: string }
  | { action: 'recordCashAdd'; tray: TrayType; amount: number; note?: string }
  | { action: 'setOpeningFloat'; tray: TrayType; amount: number; note?: string }
  | { action: 'resetCashDrawer'; tray: TrayType; newFloat: number; note?: string }
  | { action: 'recordCashDrop'; tray: TrayType; amount: number; note?: string }
  | { action: 'transfer'; fromTray: TrayType; toTray: TrayType; amount: number; reason: string }
  | {
      action: 'addCashFromMainToPosTray';
      tray: PosTrayType;
      amount: number;
      reason: string;
    }
  | {
      action: 'dropCashFromPosTray';
      tray: PosTrayType;
      amount: number;
      reason: string;
      destination?: CashDropDestination;
    }
  | {
      action: 'resetPosCashDrawerWithMainSync';
      tray: PosTrayType;
      newFloat: number;
      note?: string;
    };
