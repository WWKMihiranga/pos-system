import {
  CASH_TRAY_OPTIONS,
  CashDrawerData,
  CashDrawerLogEntry,
  CashDrawerLogType,
  CashDropDestination,
  MainCashSummary,
  PosTrayType,
  TrayType,
  getDrawerTotal,
  isTransferLogType,
} from '@/lib/cash-drawer-types';
import type { CashDrawerActionPayload } from '@/lib/cash-drawer-types';
import { getTrayShortLabel } from '@/lib/cash-drawer-labels';

export type {
  CashDrawerData,
  CashDrawerLogEntry,
  CashDrawerLogType,
  CashDropDestination,
  PosTrayType,
  TrayType,
};

export { CASH_TRAY_OPTIONS, getDrawerTotal, isTransferLogType };

const EVENT_NAME = 'cash_drawer_updated';

type CashDrawerCache = {
  trays: Record<TrayType, CashDrawerData>;
  logs: CashDrawerLogEntry[];
  mainCashSummary: MainCashSummary | null;
};

function emptyDrawer(): CashDrawerData {
  return {
    openingFloat: 0,
    cashSales: 0,
    manualAdds: 0,
    cashDrops: 0,
    lastUpdated: new Date().toISOString(),
  };
}

function defaultCache(): CashDrawerCache {
  return {
    trays: {
      RETAIL: emptyDrawer(),
      WHOLESALE: emptyDrawer(),
      MAIN: emptyDrawer(),
    },
    logs: [],
    mainCashSummary: null,
  };
}

let cache: CashDrawerCache = defaultCache();
let hydratePromise: Promise<void> | null = null;
let isHydrated = false;

export function isCashDrawerHydrated(): boolean {
  return isHydrated;
}

function notifyUpdate(detail?: {
  tray?: TrayType;
  data?: CashDrawerData;
  logsUpdated?: boolean;
}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: detail ?? { logsUpdated: true } }));
}

function applyState(
  trays: Record<TrayType, CashDrawerData>,
  logs: CashDrawerLogEntry[],
  mainCashSummary?: MainCashSummary | null
) {
  isHydrated = true;
  cache = {
    trays,
    logs,
    mainCashSummary:
      mainCashSummary !== undefined ? mainCashSummary : cache.mainCashSummary,
  };
  notifyUpdate({ logsUpdated: true });
}

async function postCashDrawerAction(payload: CashDrawerActionPayload) {
  const res = await fetch('/api/cash-drawer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok || json.success === false) {
    const message =
      typeof json.error === 'string' ? json.error : 'Cash drawer request failed';
    return { success: false as const, error: message };
  }
  if (json.trays && json.logs) {
    applyState(json.trays, json.logs, json.mainCashSummary ?? undefined);
  } else {
    await refreshCashDrawerCache();
  }
  return json;
}

export async function refreshCashDrawerCache(): Promise<void> {
  if (typeof window === 'undefined') return;
  const res = await fetch('/api/cash-drawer', { cache: 'no-store' });
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.error || 'Failed to load cash drawer');
  }
  const trays = json.trays as Record<TrayType, CashDrawerData>;
  const logs = json.logs as CashDrawerLogEntry[];
  const mainCashSummary = (json.mainCashSummary as MainCashSummary | undefined) ?? null;
  applyState(trays, logs, mainCashSummary);
}

export function ensureCashDrawerHydrated(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (!hydratePromise) {
    hydratePromise = refreshCashDrawerCache().catch((err) => {
      hydratePromise = null;
      console.error(err);
    });
  }
  return hydratePromise;
}

export function getCashDrawerData(tray: TrayType = 'RETAIL'): CashDrawerData {
  void ensureCashDrawerHydrated();
  return cache.trays[tray] ?? emptyDrawer();
}

export function getMainCashSummary(): MainCashSummary | null {
  void ensureCashDrawerHydrated();
  if (cache.mainCashSummary) return cache.mainCashSummary;
  const cash = getDrawerTotal(getCashDrawerData('MAIN'));
  return { cash, chequesInRegister: 0, total: cash };
}

export function getAdminCashActivityLogs(): CashDrawerLogEntry[] {
  return getCashDrawerLogs().filter(
    (log) => log.terminal === 'MAIN' || isTransferLogType(log.type)
  );
}

export function getMainCashOnlyLogs(): CashDrawerLogEntry[] {
  return getCashDrawerLogs('MAIN');
}

export function getTransferLogs(): CashDrawerLogEntry[] {
  return getCashDrawerLogs().filter((log) => isTransferLogType(log.type));
}

export function getCashDrawerLogs(tray?: TrayType): CashDrawerLogEntry[] {
  void ensureCashDrawerHydrated();
  const logs = cache.logs;
  return tray ? logs.filter((log) => log.terminal === tray) : logs;
}

export type CashDrawerActionResult =
  | { success: true; data: CashDrawerData; mainCashDelta?: number }
  | { success: false; error: string };

export type CashTrayTransferResult =
  | { success: true; from: CashDrawerData; to: CashDrawerData; reference: string }
  | { success: false; error: string };

export async function recordCashSale(
  amount: number,
  tray: TrayType = 'RETAIL',
  note?: string
): Promise<CashDrawerData> {
  const json = await postCashDrawerAction({
    action: 'recordCashSale',
    tray,
    amount,
    note,
  });
  if (json.success === false) {
    throw new Error(json.error);
  }
  return json.data as CashDrawerData;
}

export async function recordCashAdd(
  amount: number,
  tray: TrayType = 'RETAIL',
  note?: string
): Promise<CashDrawerData> {
  const json = await postCashDrawerAction({ action: 'recordCashAdd', tray, amount, note });
  if (json.success === false) throw new Error(json.error);
  return json.data as CashDrawerData;
}

export async function setOpeningFloat(
  amount: number,
  tray: TrayType = 'RETAIL',
  note?: string
): Promise<CashDrawerData> {
  const json = await postCashDrawerAction({ action: 'setOpeningFloat', tray, amount, note });
  if (json.success === false) throw new Error(json.error);
  return json.data as CashDrawerData;
}

export async function resetCashDrawer(
  newFloat: number = 0,
  tray: TrayType = 'RETAIL',
  note?: string
): Promise<CashDrawerData> {
  const json = await postCashDrawerAction({
    action: 'resetCashDrawer',
    tray,
    newFloat,
    note,
  });
  if (json.success === false) throw new Error(json.error);
  return json.data as CashDrawerData;
}

export type FundChangeResult =
  | { success: true; funded: false }
  | ({ success: true; funded: true } & CashTrayTransferResult)
  | { success: false; error: string };

/** Move cash from Main to a POS tray when the tray balance is below change due. */
export async function fundPosChangeFromMainIfNeeded(
  tray: PosTrayType,
  changeDue: number,
  reason: string
): Promise<FundChangeResult> {
  const change = Math.max(0, changeDue);
  if (change <= 0) {
    return { success: true, funded: false };
  }

  await refreshCashDrawerCache();

  const trayTotal = getDrawerTotal(getCashDrawerData(tray));
  if (change <= trayTotal + 0.001) {
    return { success: true, funded: false };
  }

  const needFromMain = change - trayTotal;
  const mainTotal = getDrawerTotal(getCashDrawerData('MAIN'));
  if (needFromMain > mainTotal + 0.001) {
    return {
      success: false,
      error: `Not enough cash to give change. ${getTrayShortLabel(tray)} has ${trayTotal.toFixed(2)}; change is ${change.toFixed(2)}; Main Cash has ${mainTotal.toFixed(2)}. Add Main Cash or use another payment method.`,
    };
  }

  const transfer = await addCashFromMainToPosTray(tray, needFromMain, reason);
  if (!transfer.success) {
    return { success: false, error: transfer.error };
  }
  return { ...transfer, success: true, funded: true };
}

export async function addCashFromMainToPosTray(
  tray: PosTrayType,
  amount: number,
  reason: string
): Promise<CashTrayTransferResult> {
  const json = await postCashDrawerAction({
    action: 'addCashFromMainToPosTray',
    tray,
    amount,
    reason,
  });
  if (json.success === false) return { success: false, error: json.error };
  return {
    success: true,
    from: json.from as CashDrawerData,
    to: json.to as CashDrawerData,
    reference: json.reference as string,
  };
}

export async function dropCashFromPosTray(
  tray: PosTrayType,
  amount: number,
  reason: string,
  destination: CashDropDestination = 'MAIN'
): Promise<CashDrawerActionResult> {
  const json = await postCashDrawerAction({
    action: 'dropCashFromPosTray',
    tray,
    amount,
    reason,
    destination,
  });
  if (json.success === false) return { success: false, error: json.error };
  return {
    success: true,
    data: json.data as CashDrawerData,
    mainCashDelta: json.mainCashDelta as number | undefined,
  };
}

export async function resetPosCashDrawerWithMainSync(
  tray: PosTrayType,
  newFloat: number,
  note?: string
): Promise<CashDrawerActionResult> {
  const json = await postCashDrawerAction({
    action: 'resetPosCashDrawerWithMainSync',
    tray,
    newFloat,
    note,
  });
  if (json.success === false) return { success: false, error: json.error };
  return {
    success: true,
    data: json.data as CashDrawerData,
    mainCashDelta: json.mainCashDelta as number | undefined,
  };
}

export async function recordCashDrop(
  amount: number,
  tray: TrayType = 'RETAIL',
  note?: string
): Promise<CashDrawerData> {
  const json = await postCashDrawerAction({ action: 'recordCashDrop', tray, amount, note });
  if (json.success === false) throw new Error(json.error);
  return json.data as CashDrawerData;
}

export async function transferCashBetweenTrays(
  fromTray: TrayType,
  toTray: TrayType,
  amount: number,
  reason: string
): Promise<CashTrayTransferResult> {
  const json = await postCashDrawerAction({
    action: 'transfer',
    fromTray,
    toTray,
    amount,
    reason,
  });
  if (json.success === false) return { success: false, error: json.error };
  return {
    success: true,
    from: json.from as CashDrawerData,
    to: json.to as CashDrawerData,
    reference: json.reference as string,
  };
}

export function subscribeCashDrawer(
  callback: (update: { tray: TrayType; data: CashDrawerData; logsUpdated?: boolean }) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  void ensureCashDrawerHydrated();

  const handleCustom = (e: Event) => {
    const custom = e as CustomEvent<{
      tray?: TrayType;
      data?: CashDrawerData;
      logsUpdated?: boolean;
    }>;

    if (custom.detail?.logsUpdated) {
      for (const t of ['RETAIL', 'WHOLESALE', 'MAIN'] as TrayType[]) {
        callback({ tray: t, data: getCashDrawerData(t), logsUpdated: true });
      }
      return;
    }

    if (custom.detail?.tray && custom.detail?.data) {
      callback({ tray: custom.detail.tray, data: custom.detail.data });
      return;
    }

    callback({ tray: 'RETAIL', data: getCashDrawerData('RETAIL'), logsUpdated: true });
  };

  window.addEventListener(EVENT_NAME, handleCustom);

  return () => {
    window.removeEventListener(EVENT_NAME, handleCustom);
  };
}
