import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { buildMainCashSummary } from '@/lib/main-cash-summary';
import { getTrayFullLabel, getTrayShortLabel } from '@/lib/cash-drawer-labels';
import {
  CashDrawerActionPayload,
  CashDrawerData,
  CashDrawerLogEntry,
  CashDrawerLogType,
  getDrawerTotal,
  PosTrayType,
  TrayType,
} from '@/lib/cash-drawer-types';

/** How many recent cash log lines the screens load (display only; nothing is deleted). */
const LOG_LIMIT = 500;
const TRAYS: TrayType[] = ['RETAIL', 'WHOLESALE', 'MAIN'];

function emptyDrawer(): CashDrawerData {
  return {
    openingFloat: 0,
    cashSales: 0,
    manualAdds: 0,
    cashDrops: 0,
    lastUpdated: new Date().toISOString(),
  };
}

function mapTray(row: {
  openingFloat: number;
  cashSales: number;
  manualAdds: number;
  cashDrops: number;
  updatedAt: Date;
}): CashDrawerData {
  return {
    openingFloat: row.openingFloat,
    cashSales: row.cashSales,
    manualAdds: row.manualAdds,
    cashDrops: row.cashDrops,
    lastUpdated: row.updatedAt.toISOString(),
  };
}

function mapLog(row: {
  id: string;
  logCode: string;
  timestamp: Date;
  type: string;
  amount: number;
  balanceAfter: number;
  note: string | null;
  terminal: string;
}): CashDrawerLogEntry {
  return {
    id: row.logCode,
    timestamp: row.timestamp.toISOString(),
    type: row.type as CashDrawerLogType,
    amount: row.amount,
    balanceAfter: row.balanceAfter,
    note: row.note ?? undefined,
    terminal: row.terminal as CashDrawerLogEntry['terminal'],
  };
}

/**
 * Concurrency (docs/security/DATA-INTEGRITY.md §2.1): every tray change runs in a transaction
 * that first locks the tray rows (SELECT … FOR UPDATE, always in the same order), then reads,
 * calculates and writes. Two changes to one tray can no longer overwrite each other, and
 * balance checks happen under the lock. The arithmetic, log lines and messages are unchanged.
 */
type CashDrawerTx = Pick<Prisma.TransactionClient, 'cashDrawerTray' | 'cashDrawerLog' | '$queryRaw'>;

async function ensureTray(tray: TrayType) {
  await db.cashDrawerTray.upsert({
    where: { tray },
    create: { tray },
    update: {},
  });
}

async function ensureAllTrays() {
  for (const tray of TRAYS) {
    await ensureTray(tray);
  }
}

async function ensureTrayInTx(tx: CashDrawerTx, tray: TrayType) {
  await tx.cashDrawerTray.upsert({
    where: { tray },
    create: { tray },
    update: {},
  });
}

/** Lock tray rows for the rest of the transaction (sorted, so concurrent callers can't deadlock each other). */
async function lockTrays(tx: CashDrawerTx, trays: TrayType[]) {
  const unique = [...new Set(trays)].sort();
  for (const tray of unique) await ensureTrayInTx(tx, tray);
  await tx.$queryRaw`SELECT "tray" FROM "CashDrawerTray" WHERE "tray" IN (${Prisma.join(unique)}) ORDER BY "tray" FOR UPDATE`;
}

async function readTrayInTx(tx: CashDrawerTx, tray: TrayType): Promise<CashDrawerData> {
  const row = await tx.cashDrawerTray.findUniqueOrThrow({ where: { tray } });
  return mapTray(row);
}

async function saveTrayInTx(tx: CashDrawerTx, tray: TrayType, data: CashDrawerData) {
  await tx.cashDrawerTray.update({
    where: { tray },
    data: {
      openingFloat: data.openingFloat,
      cashSales: data.cashSales,
      manualAdds: data.manualAdds,
      cashDrops: data.cashDrops,
    },
  });
}

function newLogCode() {
  return `LOG-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .substring(2, 5)
    .toUpperCase()}`;
}

async function addLogInTx(
  tx: CashDrawerTx,
  type: CashDrawerLogType,
  amount: number,
  balanceAfter: number,
  note: string | undefined,
  terminal: TrayType | 'SYSTEM'
) {
  await tx.cashDrawerLog.create({
    data: {
      logCode: newLogCode(),
      type,
      amount,
      balanceAfter,
      note: note ?? null,
      terminal,
    },
  });
}

/**
 * Run one tray operation atomically. Cash log lines are kept permanently (they used to be
 * trimmed to the newest 500, which destroyed cash history); screens still load the newest
 * LOG_LIMIT lines.
 */
async function runCashOp<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return db.$transaction(fn);
}

export async function fetchCashDrawerState(logTray?: TrayType, visibleTrays?: TrayType[]) {
  await ensureAllTrays();
  // `visibleTrays` limits what a till role can see: other trays come back empty,
  // logs only for its own trays, and no Main Cash summary.
  const canSee = (t: TrayType) => !visibleTrays || visibleTrays.includes(t);
  const rows = await db.cashDrawerTray.findMany();
  const trays = {} as Record<TrayType, CashDrawerData>;
  for (const t of TRAYS) {
    const row = rows.find((r) => r.tray === t);
    trays[t] = row && canSee(t) ? mapTray(row) : emptyDrawer();
  }

  const logTrays = logTray ? [logTray].filter(canSee) : visibleTrays;
  const logs = await db.cashDrawerLog.findMany({
    where: logTrays ? { terminal: { in: logTrays } } : undefined,
    orderBy: { timestamp: 'desc' },
    take: LOG_LIMIT,
  });

  const mainCashSummary = canSee('MAIN') ? await buildMainCashSummary(trays.MAIN) : null;

  return {
    trays,
    logs: logs.map(mapLog),
    mainCashSummary,
  };
}

/** Lock, read, apply `change`, save and log, all inside `tx`. */
async function changeTrayInTx(
  tx: CashDrawerTx,
  tray: TrayType,
  change: (current: CashDrawerData) => CashDrawerData,
  log: { type: CashDrawerLogType; amount: number; note: string }
): Promise<CashDrawerData> {
  await lockTrays(tx, [tray]);
  const current = await readTrayInTx(tx, tray);
  const updated = { ...change(current), lastUpdated: new Date().toISOString() };
  await saveTrayInTx(tx, tray, updated);
  await addLogInTx(tx, log.type, log.amount, getDrawerTotal(updated), log.note, tray);
  return updated;
}

/** Credit a cash sale to a tray inside an existing transaction (used by POST /api/sales). */
export async function recordCashSaleInTx(tx: CashDrawerTx, tray: TrayType, amount: number, note?: string) {
  return changeTrayInTx(
    tx,
    tray,
    (current) => ({ ...current, cashSales: current.cashSales + Math.max(0, amount) }),
    { type: 'CASH_SALE', amount: Math.max(0, amount), note: note || `${tray} Cash Sale Collected` }
  );
}

export async function serverRecordCashSale(tray: TrayType, amount: number, note?: string) {
  return runCashOp((tx) => recordCashSaleInTx(tx, tray, amount, note));
}

export async function serverRecordCashAdd(tray: TrayType, amount: number, note?: string) {
  return runCashOp((tx) =>
    changeTrayInTx(
      tx,
      tray,
      (current) => ({ ...current, manualAdds: (current.manualAdds || 0) + Math.max(0, amount) }),
      {
        type: 'MANUAL_ADD',
        amount: Math.max(0, amount),
        note:
          note ||
          (tray === 'MAIN'
            ? 'Manual addition to Main Cash'
            : `Manual cash addition to ${tray} tray`),
      }
    )
  );
}

export async function serverSetOpeningFloat(tray: TrayType, amount: number, note?: string) {
  return runCashOp((tx) =>
    changeTrayInTx(
      tx,
      tray,
      (current) => ({ ...current, openingFloat: Math.max(0, amount) }),
      { type: 'FLOAT_UPDATE', amount: Math.max(0, amount), note: note || `${tray} Opening Cash Float Updated` }
    )
  );
}

function resetTrayInTx(tx: CashDrawerTx, tray: TrayType, newFloat: number, note?: string) {
  return changeTrayInTx(
    tx,
    tray,
    () => ({
      openingFloat: Math.max(0, newFloat),
      cashSales: 0,
      manualAdds: 0,
      cashDrops: 0,
      lastUpdated: '',
    }),
    { type: 'SHIFT_RESET', amount: Math.max(0, newFloat), note: note || `${tray} Tray Reset for New Shift` }
  );
}

export async function serverResetCashDrawer(tray: TrayType, newFloat: number, note?: string) {
  return runCashOp((tx) => resetTrayInTx(tx, tray, newFloat, note));
}

function recordCashDropInTx(tx: CashDrawerTx, tray: TrayType, amount: number, note?: string) {
  return changeTrayInTx(
    tx,
    tray,
    (current) => ({ ...current, cashDrops: current.cashDrops + Math.max(0, amount) }),
    { type: 'CASH_DROP', amount: Math.max(0, amount), note: note || `${tray} Safe Cash Drop / Deposit` }
  );
}

export async function serverRecordCashDrop(tray: TrayType, amount: number, note?: string) {
  return runCashOp((tx) => recordCashDropInTx(tx, tray, amount, note));
}

type TransferResult =
  | { success: false; error: string }
  | { success: true; from: CashDrawerData; to: CashDrawerData; reference: string };

async function transferInTx(
  tx: CashDrawerTx,
  fromTray: TrayType,
  toTray: TrayType,
  amount: number,
  reason: string
): Promise<TransferResult> {
  if (fromTray === toTray) {
    return { success: false as const, error: 'Choose two different cash locations.' };
  }

  const transferAmount = Math.max(0, amount);
  if (transferAmount <= 0) {
    return { success: false as const, error: 'Transfer amount must be greater than zero.' };
  }

  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    return { success: false as const, error: 'A reason is required for cash transfers.' };
  }

  await lockTrays(tx, [fromTray, toTray]);
  const fromData = await readTrayInTx(tx, fromTray);
  const available = getDrawerTotal(fromData);
  if (transferAmount > available) {
    return {
      success: false as const,
      error: `Not enough cash in the source tray (available ${available.toFixed(2)}).`,
    };
  }

  const reference = `XFER-${Date.now().toString().slice(-6)}`;
  const outNote = `${trimmedReason} · To ${getTrayFullLabel(toTray)} (${reference})`;
  const inNote = `${trimmedReason} · From ${getTrayFullLabel(fromTray)} (${reference})`;

  const updatedFrom: CashDrawerData = {
    ...fromData,
    cashDrops: fromData.cashDrops + transferAmount,
    lastUpdated: new Date().toISOString(),
  };
  await saveTrayInTx(tx, fromTray, updatedFrom);
  await addLogInTx(tx, 'TRANSFER_OUT', transferAmount, getDrawerTotal(updatedFrom), outNote, fromTray);

  const toData = await readTrayInTx(tx, toTray);
  const updatedTo: CashDrawerData = {
    ...toData,
    manualAdds: (toData.manualAdds || 0) + transferAmount,
    lastUpdated: new Date().toISOString(),
  };
  await saveTrayInTx(tx, toTray, updatedTo);
  await addLogInTx(tx, 'TRANSFER_IN', transferAmount, getDrawerTotal(updatedTo), inNote, toTray);

  return {
    success: true as const,
    from: updatedFrom,
    to: updatedTo,
    reference,
  };
}

export async function serverTransferCashBetweenTrays(
  fromTray: TrayType,
  toTray: TrayType,
  amount: number,
  reason: string
) {
  return runCashOp((tx) => transferInTx(tx, fromTray, toTray, amount, reason));
}

export async function serverDropCashFromPosTray(
  tray: PosTrayType,
  amount: number,
  reason: string,
  destination: 'MAIN' | 'OTHER' = 'MAIN'
) {
  const dropAmount = Math.max(0, amount);
  if (dropAmount <= 0) {
    return { success: false as const, error: 'Drop amount must be greater than zero.' };
  }
  const trimmedReason = reason.trim();
  if (!trimmedReason) {
    return { success: false as const, error: 'A reason is required for cash drops.' };
  }

  return runCashOp(async (tx) => {
    await lockTrays(tx, destination === 'MAIN' ? [tray, 'MAIN'] : [tray]);
    const available = getDrawerTotal(await readTrayInTx(tx, tray));
    if (dropAmount > available) {
      return {
        success: false as const,
        error: `Not enough cash in the tray (available ${available.toFixed(2)}).`,
      };
    }

    if (destination === 'MAIN') {
      const transfer = await transferInTx(tx, tray, 'MAIN', dropAmount, trimmedReason);
      if (!transfer.success) return { success: false as const, error: transfer.error };
      return { success: true as const, data: transfer.from, mainCashDelta: dropAmount };
    }

    const data = await recordCashDropInTx(tx, tray, dropAmount, `${trimmedReason} · Other (not Main Cash)`);
    return { success: true as const, data, mainCashDelta: 0 };
  });
}

export async function serverResetPosCashDrawerWithMainSync(
  tray: PosTrayType,
  newFloat: number,
  note?: string
) {
  const floatVal = Math.max(0, newFloat);
  const baseNote = note?.trim() || `${getTrayFullLabel(tray)} reset`;

  return runCashOp(async (tx) => {
    await lockTrays(tx, [tray, 'MAIN']);
    const currentTotal = getDrawerTotal(await readTrayInTx(tx, tray));
    const surplusInTray = currentTotal - floatVal;

    if (surplusInTray > 0) {
      const transfer = await transferInTx(tx, tray, 'MAIN', surplusInTray, `${baseNote} · Surplus to Main Cash`);
      if (!transfer.success) return { success: false as const, error: transfer.error };
    } else if (surplusInTray < 0) {
      const shortfall = -surplusInTray;
      const transfer = await transferInTx(tx, 'MAIN', tray, shortfall, `${baseNote} · Float top-up from Main Cash`);
      if (!transfer.success) return { success: false as const, error: transfer.error };
    }

    const data = await resetTrayInTx(tx, tray, floatVal, baseNote);
    return { success: true as const, data, mainCashDelta: surplusInTray };
  });
}

/**
 * Make sure a till tray can give `changeDue` in change, topping it up from Main Cash if it
 * can't — inside the sale's transaction (FOLLOW-UPS.md item 6). Same rule, note and message
 * as the till's former browser-side fundPosChangeFromMainIfNeeded.
 */
export async function fundChangeFromMainInTx(
  tx: CashDrawerTx,
  tray: PosTrayType,
  changeDue: number,
  reason: string
) {
  const change = Math.max(0, changeDue);
  if (change <= 0) return { funded: false as const };

  await lockTrays(tx, [tray, 'MAIN']);
  const trayTotal = getDrawerTotal(await readTrayInTx(tx, tray));
  if (change <= trayTotal + 0.001) return { funded: false as const };

  const needFromMain = change - trayTotal;
  const mainTotal = getDrawerTotal(await readTrayInTx(tx, 'MAIN'));
  if (needFromMain > mainTotal + 0.001) {
    throw new Error(
      `Not enough cash to give change. ${getTrayShortLabel(tray)} has ${trayTotal.toFixed(2)}; change is ${change.toFixed(2)}; Main Cash has ${mainTotal.toFixed(2)}. Add Main Cash or use another payment method.`
    );
  }

  const transfer = await transferInTx(tx, 'MAIN', tray, needFromMain, reason);
  if (!transfer.success) throw new Error(transfer.error);
  return { funded: true as const, amount: needFromMain };
}

/** Current spendable balance in Main Cash (same formula as POS drawer). */
export async function getMainCashBalanceInTx(tx: CashDrawerTx): Promise<number> {
  await ensureTrayInTx(tx, 'MAIN');
  const row = await tx.cashDrawerTray.findUniqueOrThrow({ where: { tray: 'MAIN' } });
  return getDrawerTotal(mapTray(row));
}

export async function getMainCashBalance(): Promise<number> {
  return getMainCashBalanceInTx(db);
}

/** Deduct cash paid out from a POS tray (e.g. customer refund); throws if insufficient funds. */
export async function deductPosTrayCashInTx(
  tx: CashDrawerTx,
  tray: PosTrayType,
  amount: number,
  note: string
) {
  const deduct = Math.max(0, amount);
  if (deduct <= 0) return;

  await lockTrays(tx, [tray]);
  const current = await readTrayInTx(tx, tray);
  const available = getDrawerTotal(current);

  if (deduct > available + 0.001) {
    const label = tray === 'RETAIL' ? 'retail cash tray' : 'wholesale cash tray';
    throw new Error(
      `Insufficient ${label} (available ${available.toFixed(2)}, refund ${deduct.toFixed(2)}). Add cash to the tray or drop change from Main Cash before paying this refund.`
    );
  }

  const updated: CashDrawerData = {
    ...current,
    cashDrops: current.cashDrops + deduct,
    lastUpdated: new Date().toISOString(),
  };
  await saveTrayInTx(tx, tray, updated);

  const trimmedNote = note.trim() || 'Customer refund';
  await addLogInTx(
    tx,
    'CASH_DROP',
    deduct,
    getDrawerTotal(updated),
    trimmedNote.startsWith('Customer refund') ? trimmedNote : `Customer refund · ${trimmedNote}`,
    tray
  );
}

/** Deduct from Main Cash physical balance; throws if insufficient funds. */
export async function deductMainCashInTx(tx: CashDrawerTx, amount: number, note: string) {
  const deduct = Math.max(0, amount);
  if (deduct <= 0) return;

  await lockTrays(tx, ['MAIN']);
  const current = await readTrayInTx(tx, 'MAIN');
  const available = getDrawerTotal(current);

  if (deduct > available + 0.001) {
    throw new Error(
      `Insufficient Main Cash (available ${available.toFixed(2)}, need ${deduct.toFixed(2)}). Add cash under Settings → Main Cash first.`
    );
  }

  const updated: CashDrawerData = {
    ...current,
    cashDrops: current.cashDrops + deduct,
    lastUpdated: new Date().toISOString(),
  };
  await saveTrayInTx(tx, 'MAIN', updated);

  const trimmedNote = note.trim() || 'Main Cash withdrawal';
  await addLogInTx(tx, 'CASH_DROP', deduct, getDrawerTotal(updated), trimmedNote, 'MAIN');
}

/** Add to Main Cash physical balance (e.g. cheque deposited to bank). */
export async function addMainCashInTx(tx: CashDrawerTx, amount: number, note: string) {
  const add = Math.max(0, amount);
  if (add <= 0) return;

  await lockTrays(tx, ['MAIN']);
  const current = await readTrayInTx(tx, 'MAIN');
  const updated: CashDrawerData = {
    ...current,
    manualAdds: (current.manualAdds || 0) + add,
    lastUpdated: new Date().toISOString(),
  };
  await saveTrayInTx(tx, 'MAIN', updated);

  const trimmedNote = note.trim() || 'Main Cash addition';
  await addLogInTx(tx, 'MANUAL_ADD', add, getDrawerTotal(updated), trimmedNote, 'MAIN');
}

/** Deduct supplier cash payments from Main Cash; throws if insufficient funds. */
export async function deductMainCashForSupplierPaymentInTx(
  tx: CashDrawerTx,
  amount: number,
  note: string
) {
  const trimmedNote = note.trim() || 'Supplier payment';
  await deductMainCashInTx(
    tx,
    amount,
    trimmedNote.startsWith('Supplier payment') ? trimmedNote : `Supplier payment · ${trimmedNote}`
  );
}

export async function executeCashDrawerAction(payload: CashDrawerActionPayload) {
  switch (payload.action) {
    case 'recordCashSale': {
      const data = await serverRecordCashSale(payload.tray, payload.amount, payload.note);
      return { success: true, data };
    }
    case 'recordCashAdd': {
      const data = await serverRecordCashAdd(payload.tray, payload.amount, payload.note);
      return { success: true, data };
    }
    case 'setOpeningFloat': {
      const data = await serverSetOpeningFloat(payload.tray, payload.amount, payload.note);
      return { success: true, data };
    }
    case 'resetCashDrawer': {
      const data = await serverResetCashDrawer(payload.tray, payload.newFloat, payload.note);
      return { success: true, data };
    }
    case 'recordCashDrop': {
      const data = await serverRecordCashDrop(payload.tray, payload.amount, payload.note);
      return { success: true, data };
    }
    case 'transfer':
      return serverTransferCashBetweenTrays(
        payload.fromTray,
        payload.toTray,
        payload.amount,
        payload.reason
      );
    case 'addCashFromMainToPosTray':
      return serverTransferCashBetweenTrays('MAIN', payload.tray, payload.amount, payload.reason);
    case 'dropCashFromPosTray':
      return serverDropCashFromPosTray(
        payload.tray,
        payload.amount,
        payload.reason,
        payload.destination
      );
    case 'resetPosCashDrawerWithMainSync':
      return serverResetPosCashDrawerWithMainSync(payload.tray, payload.newFloat, payload.note);
    default:
      return { success: false as const, error: 'Unknown action' };
  }
}
