import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { deductMainCashForSupplierPaymentInTx } from '@/lib/cash-drawer-server';
import { createPurchasePaymentInTx } from '@/lib/purchase-payment';

const PASSABLE_INCOMING_STATUSES = ['IN_HAND'] as const;
const ALLOWED_METHODS = new Set(['CASH', 'CHEQUE']);

type PaymentLineInput = {
  method?: string;
  amount?: number;
  incomingChequeId?: string;
};

function parsePaymentLines(body: Record<string, unknown>): PaymentLineInput[] {
  if (!Array.isArray(body.payments)) return [];
  return (body.payments as PaymentLineInput[])
    .map((line) => ({
      method: String(line.method || 'CASH').toUpperCase(),
      amount: Math.max(0, parseFloat(String(line.amount)) || 0),
      incomingChequeId:
        typeof line.incomingChequeId === 'string' ? line.incomingChequeId.trim() : undefined,
    }))
    .filter((line) => line.amount > 0 && ALLOWED_METHODS.has(line.method));
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: supplierId } = await params;
    const body = await request.json().catch(() => ({}));
    const lines = parsePaymentLines(body as Record<string, unknown>);

    if (lines.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Add at least one payment with an amount greater than zero' },
        { status: 400 }
      );
    }

    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const referenceNo = typeof body.referenceNo === 'string' ? body.referenceNo.trim() : '';

    const result = await db.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({ where: { id: supplierId } });
      if (!supplier) {
        throw new Error('Supplier not found');
      }

      const usedIncomingChequeIds = new Set<string>();
      const created = [];

      for (const line of lines) {
        const method = line.method as 'CASH' | 'CHEQUE';
        const amount = line.amount!;

        if (method === 'CHEQUE') {
          const incomingChequeId = line.incomingChequeId;
          if (!incomingChequeId) {
            throw new Error('Select a cheque from the register for each cheque payment');
          }
          if (usedIncomingChequeIds.has(incomingChequeId)) {
            throw new Error('Each register cheque can only be used once per payment');
          }

          const source = await tx.cheque.findUnique({ where: { id: incomingChequeId } });
          if (!source || source.direction !== 'INCOMING') {
            throw new Error('Selected cheque is not in the register');
          }
          if (source.status === 'PASSED') {
            throw new Error(`Cheque ${source.chequeNumber} was already passed to a supplier`);
          }
          if (
            !PASSABLE_INCOMING_STATUSES.includes(
              source.status as (typeof PASSABLE_INCOMING_STATUSES)[number]
            )
          ) {
            throw new Error(`Cheque ${source.chequeNumber} is not available to pass`);
          }

          const chequePayAmount = source.amount;
          usedIncomingChequeIds.add(incomingChequeId);

          await tx.cheque.update({
            where: { id: incomingChequeId },
            data: { status: 'PASSED' },
          });

          await tx.cheque.create({
            data: {
              chequeNumber: source.chequeNumber,
              bankAccountId: source.bankAccountId,
              bankName: source.bankName,
              branchName: source.branchName,
              amount: chequePayAmount,
              chequeDate: source.chequeDate,
              direction: 'OUTGOING',
              status: 'ISSUED',
              supplierId,
              sourceChequeId: incomingChequeId,
              notes: `Supplier payment on account${referenceNo ? ` · ${referenceNo}` : ''}${
                notes ? ` · ${notes}` : ''
              }`,
            },
          });

          await createPurchasePaymentInTx(tx, {
            supplierId,
            amount: chequePayAmount,
            paymentMethod: 'CHEQUE',
            chequeNumber: source.chequeNumber,
            bankAccountId: source.bankAccountId,
            chequeDate: source.chequeDate,
            notes: notes || `Register cheque ${source.chequeNumber}`,
          });
          created.push({ method, amount: chequePayAmount });
          continue;
        } else {
          const cashNote =
            notes ||
            (referenceNo
              ? `Supplier payment on account · ${supplier.name} · ${referenceNo}`
              : `Supplier payment on account · ${supplier.name}`);
          await deductMainCashForSupplierPaymentInTx(tx, amount, cashNote);
          await createPurchasePaymentInTx(tx, {
            supplierId,
            amount,
            paymentMethod: 'CASH',
            notes: notes || (referenceNo ? `Supplier payment · ${referenceNo}` : 'Supplier payment on account'),
          });
        }

        created.push({ method, amount });
      }

      const totalAmount = created.reduce((sum, p) => sum + p.amount, 0);
      return { supplier, totalAmount, paymentCount: created.length };
    });

    return NextResponse.json({
      success: true,
      totalAmount: result.totalAmount,
      paymentCount: result.paymentCount,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to record supplier payment';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
