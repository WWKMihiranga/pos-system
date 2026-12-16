import { db } from '@/lib/db';
import { buildMainCashSummary } from '@/lib/main-cash-summary';
import { getTrayFullLabel } from '@/lib/cash-drawer-labels';
import {
  CashDrawerActionPayload,
  CashDrawerData,
  CashDrawerLogEntry,
  CashDrawerLogType,
  getDrawerTotal,
  PosTrayType,
  TrayType,
} from '@/lib/cash-drawer-types';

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

async function getTrayData(tray: TrayType): Promise<CashDrawerData> {
  await ensureTray(tray);
  const row = await db.cashDrawerTray.findUniqueOrThrow({ where: { tray } });
  return mapTray(row);
}

async function saveTray(tray: TrayType, data: CashDrawerData) {
  await db.cashDrawerTray.update({
    where: { tray },
    data: {
      openingFloat: data.openingFloat,
      cashSales: data.cashSales,
      manualAdds: data.manualAdds,
      cashDrops: data.cashDrops,
    },
  });
}

async function trimLogs() {
  const excess = await db.cashDrawerLog.findMany({
    orderBy: { timestamp: 'desc' },
    skip: LOG_LIMIT,
    select: { id: true },
  });
  if (excess.length === 0) return;
  await db.cashDrawerLog.deleteMany({
    where: { id: { in: excess.map((e) => e.id) } },
  });
}

async function addLog(
  type: CashDrawerLogType,
  amount: number,
  balanceAfter: number,
  note: string | undefined,
  terminal: TrayType | 'SYSTEM'
) {
  const logCode = `LOG-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .substring(2, 5)
    .toUpperCase()}`;
  await db.cashDrawerLog.create({
    data: {
      logCode,
      type,
      amount,
      balanceAfter,
      note: note ?? null,
      terminal,
    },
  });
  await trimLogs();
}

export async function fetchCashDrawerState(logTray?: TrayType) {
  await ensureAllTrays();
  const rows = await db.cashDrawerTray.findMany();
  const trays = {} as Record<TrayType, CashDrawerData>;
  for (const t of TRAYS) {
    const row = rows.find((r) => r.tray === t);
    trays[t] = row ? mapTray(row) : emptyDrawer();
  }

  const logs = await db.cashDrawerLog.findMany({
    where: logTray ? { terminal: logTray } : undefined,
    orderBy: { timestamp: 'desc' },
    take: LOG_LIMIT,
  });

  const mainCashSummary = await buildMainCashSummary(trays.MAIN);

  return {
    trays,
    logs: logs.map(mapLog),
    mainCashSummary,
  };
}

async function addLogAndSave(
  tray: TrayType,
  updated: CashDrawerData,
  log: {
    type: CashDrawerLogType;
    amount: number;
    balanceAfter: number;
    note?: string;
  }
) {
  await saveTray(tray, updated);
  await addLog(log.type, log.amount, log.balanceAfter, log.note, tray);
  return updated;
}

export async function serverRecordCashSale(tray: TrayType, amount: number, note?: string) {
  const current = await getTrayData(tray);
  const updated: CashDrawerData = {
    ...current,
    cashSales: current.cashSales + Math.max(0, amount),
    lastUpdated: new Date().toISOString(),
  };
  const total = getDrawerTotal(updated);
  return addLogAndSave(tray, updated, {
    type: 'CASH_SALE',
    amount: Math.max(0, amount),
    balanceAfter: total,
    note: note || `${tray} Cash Sale Collected`,
  });
}

export async function serverRecordCashAdd(tray: TrayType, amount: number, note?: string) {
  const current = await getTrayData(tray);
  const updated: CashDrawerData = {
    ...current,
    manualAdds: (current.manualAdds || 0) + Math.max(0, amount),
    lastUpdated: new Date().toISOString(),
  };
  const total = getDrawerTotal(updated);
  return addLogAndSave(tray, updated, {
    type: 'MANUAL_ADD',
    amount: Math.max(0, amount),
    balanceAfter: total,
    note:
      note ||
      (tray === 'MAIN'
        ? 'Manual addition to Main Cash'
        : `Manual cash addition to ${tray} tray`),
  });
}

export async function serverSetOpeningFloat(tray: TrayType, amount: number, note?: string) {
  const current = await getTrayData(tray);
  const updated: CashDrawerData = {
    ...current,
    openingFloat: Math.max(0, amount),
    lastUpdated: new Date().toISOString(),
  };
  const total = getDrawerTotal(updated);
  return addLogAndSave(tray, updated, {
    type: 'FLOAT_UPDATE',
    amount: Math.max(0, amount),
    balanceAfter: total,
    note: note || `${tray} Opening Cash Float Updated`,
  });
}

export async function serverResetCashDrawer(tray: TrayType, newFloat: number, note?: string) {
  const updated: CashDrawerData = {
    openingFloat: Math.max(0, newFloat),
    cashSales: 0,
    manualAdds: 0,
    cashDrops: 0,
    lastUpdated: new Date().toISOString(),
  };
  const total = getDrawerTotal(updated);
  return addLogAndSave(tray, updated, {
    type: 'SHIFT_RESET',
    amount: Math.max(0, newFloat),
    balanceAfter: total,
    note: note || `${tray} Tray Reset for New Shift`,
  });
}

export async function serverRecordCashDrop(tray: TrayType, amount: number, note?: string) {
  const current = await getTrayData(tray);
  const updated: CashDrawerData = {
    ...current,
    cashDrops: current.cashDrops + Math.max(0, amount),
    lastUpdated: new Date().toISOString(),
  };
  const total = getDrawerTotal(updated);
  return addLogAndSave(tray, updated, {
    type: 'CASH_DROP',
    amount: Math.max(0, amount),
    balanceAfter: total,
    note: note || `${tray} Safe Cash Drop / Deposit`,
  });
}

export async function serverTransferCashBetweenTrays(
  fromTray: TrayType,
  toTray: TrayType,
  amount: number,
  reason: string
) {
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

  const fromData = await getTrayData(fromTray);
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
  await saveTray(fromTray, updatedFrom);
  await addLog('TRANSFER_OUT', transferAmount, getDrawerTotal(updatedFrom), outNote, fromTray);

  const toData = await getTrayData(toTray);
  const updatedTo: CashDrawerData = {
    ...toData,
    manualAdds: (toData.manualAdds || 0) + transferAmount,
    lastUpdated: new Date().toISOString(),
  };
  await saveTray(toTray, updatedTo);
  await addLog('TRANSFER_IN', transferAmount, getDrawerTotal(updatedTo), inNote, toTray);

  return {
    success: true as const,
    from: updatedFrom,
    to: updatedTo,
    reference,
  };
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

  const available = getDrawerTotal(await getTrayData(tray));
  if (dropAmount > available) {
    return {
      success: false as const,
      error: `Not enough cash in the tray (available ${available.toFixed(2)}).`,
    };
  }

  if (destination === 'MAIN') {
    const transfer = await serverTransferCashBetweenTrays(tray, 'MAIN', dropAmount, trimmedReason);
    if (!transfer.success) return { success: false as const, error: transfer.error };
    return { success: true as const, data: transfer.from, mainCashDelta: dropAmount };
  }

  const data = await serverRecordCashDrop(tray, dropAmount, `${trimmedReason} · Other (not Main Cash)`);
  return { success: true as const, data, mainCashDelta: 0 };
}

export async function serverResetPosCashDrawerWithMainSync(
  tray: PosTrayType,
  newFloat: number,
  note?: string
) {
  const floatVal = Math.max(0, newFloat);
  const currentTotal = getDrawerTotal(await getTrayData(tray));
  const surplusInTray = currentTotal - floatVal;
  const baseNote = note?.trim() || `${getTrayFullLabel(tray)} reset`;

  if (surplusInTray > 0) {
    const transfer = await serverTransferCashBetweenTrays(
      tray,
      'MAIN',
      surplusInTray,
      `${baseNote} · Surplus to Main Cash`
    );
    if (!transfer.success) return { success: false as const, error: transfer.error };
  } else if (surplusInTray < 0) {
    const shortfall = -surplusInTray;
    const transfer = await serverTransferCashBetweenTrays(
      'MAIN',
      tray,
      shortfall,
      `${baseNote} · Float top-up from Main Cash`
    );
    if (!transfer.success) return { success: false as const, error: transfer.error };
  }

  const data = await serverResetCashDrawer(tray, floatVal, baseNote);
  return { success: true as const, data, mainCashDelta: surplusInTray };
}

type CashDrawerTx = Pick<typeof db, 'cashDrawerTray' | 'cashDrawerLog'>;

async function ensureTrayInTx(tx: CashDrawerTx, tray: TrayType) {
  await tx.cashDrawerTray.upsert({
    where: { tray },
    create: { tray },
    update: {},
  });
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

  await ensureTrayInTx(tx, tray);
  const row = await tx.cashDrawerTray.findUniqueOrThrow({ where: { tray } });
  const current = mapTray(row);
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

  await tx.cashDrawerTray.update({
    where: { tray },
    data: {
      openingFloat: updated.openingFloat,
      cashSales: updated.cashSales,
      manualAdds: updated.manualAdds,
      cashDrops: updated.cashDrops,
    },
  });

  const logCode = `LOG-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .substring(2, 5)
    .toUpperCase()}`;
  const trimmedNote = note.trim() || 'Customer refund';
  await tx.cashDrawerLog.create({
    data: {
      logCode,
      type: 'CASH_DROP',
      amount: deduct,
      balanceAfter: getDrawerTotal(updated),
      note: trimmedNote.startsWith('Customer refund')
        ? trimmedNote
        : `Customer refund · ${trimmedNote}`,
      terminal: tray,
    },
  });
}

/** Deduct from Main Cash physical balance; throws if insufficient funds. */
export async function deductMainCashInTx(tx: CashDrawerTx, amount: number, note: string) {
  const deduct = Math.max(0, amount);
  if (deduct <= 0) return;

  await ensureTrayInTx(tx, 'MAIN');
  const row = await tx.cashDrawerTray.findUniqueOrThrow({ where: { tray: 'MAIN' } });
  const current = mapTray(row);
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

  await tx.cashDrawerTray.update({
    where: { tray: 'MAIN' },
    data: {
      openingFloat: updated.openingFloat,
      cashSales: updated.cashSales,
      manualAdds: updated.manualAdds,
      cashDrops: updated.cashDrops,
    },
  });

  const logCode = `LOG-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .substring(2, 5)
    .toUpperCase()}`;
  const trimmedNote = note.trim() || 'Main Cash withdrawal';
  await tx.cashDrawerLog.create({
    data: {
      logCode,
      type: 'CASH_DROP',
      amount: deduct,
      balanceAfter: getDrawerTotal(updated),
      note: trimmedNote,
      terminal: 'MAIN',
    },
  });
}

/** Add to Main Cash physical balance (e.g. cheque deposited to bank). */
export async function addMainCashInTx(tx: CashDrawerTx, amount: number, note: string) {
  const add = Math.max(0, amount);
  if (add <= 0) return;

  await ensureTrayInTx(tx, 'MAIN');
  const row = await tx.cashDrawerTray.findUniqueOrThrow({ where: { tray: 'MAIN' } });
  const current = mapTray(row);
  const updated: CashDrawerData = {
    ...current,
    manualAdds: (current.manualAdds || 0) + add,
    lastUpdated: new Date().toISOString(),
  };

  await tx.cashDrawerTray.update({
    where: { tray: 'MAIN' },
    data: {
      openingFloat: updated.openingFloat,
      cashSales: updated.cashSales,
      manualAdds: updated.manualAdds,
      cashDrops: updated.cashDrops,
    },
  });

  const logCode = `LOG-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .substring(2, 5)
    .toUpperCase()}`;
  const trimmedNote = note.trim() || 'Main Cash addition';
  await tx.cashDrawerLog.create({
    data: {
      logCode,
      type: 'MANUAL_ADD',
      amount: add,
      balanceAfter: getDrawerTotal(updated),
      note: trimmedNote,
      terminal: 'MAIN',
    },
  });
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
