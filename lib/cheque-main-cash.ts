import { addMainCashInTx, deductMainCashInTx } from '@/lib/cash-drawer-server';

type ChequeMainCashTx = Parameters<typeof deductMainCashInTx>[0];

function chequeNote(prefix: string, chequeNumber: string) {
  const num = chequeNumber.trim();
  return num ? `${prefix} · ${num}` : prefix;
}

/** Record customer cheque in hand: move value from physical Main Cash to cheque register. */
export async function mainCashOnIncomingChequeInHand(
  tx: ChequeMainCashTx,
  amount: number,
  chequeNumber: string
) {
  await deductMainCashInTx(tx, amount, chequeNote('Cheque received (in hand)', chequeNumber));
}

/** Cheque deposited to bank: physical Main Cash increases; in-hand register entry clears. */
export async function mainCashOnIncomingChequeDeposited(
  tx: ChequeMainCashTx,
  amount: number,
  chequeNumber: string
) {
  await addMainCashInTx(tx, amount, chequeNote('Cheque deposited', chequeNumber));
}

/** Reverse in-hand cheque (e.g. bounced before deposit). */
export async function mainCashReverseIncomingChequeInHand(
  tx: ChequeMainCashTx,
  amount: number,
  chequeNumber: string
) {
  await addMainCashInTx(tx, amount, chequeNote('Cheque bounced (in hand)', chequeNumber));
}

/** Reverse deposited cheque (e.g. bounced after deposit). */
export async function mainCashReverseIncomingChequeDeposited(
  tx: ChequeMainCashTx,
  amount: number,
  chequeNumber: string
) {
  await deductMainCashInTx(tx, amount, chequeNote('Cheque bounced (deposited)', chequeNumber));
}

/** Undo deposit (status back to in hand). */
export async function mainCashUndoIncomingChequeDeposit(
  tx: ChequeMainCashTx,
  amount: number,
  chequeNumber: string
) {
  await deductMainCashInTx(tx, amount, chequeNote('Cheque deposit reversed', chequeNumber));
}
