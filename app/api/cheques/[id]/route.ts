import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  mainCashOnIncomingChequeDeposited,
  mainCashReverseIncomingChequeDeposited,
  mainCashReverseIncomingChequeInHand,
  mainCashUndoIncomingChequeDeposit,
} from '@/lib/cheque-main-cash';
import { addMainCashInTx, deductMainCashInTx } from '@/lib/cash-drawer-server';

const CHEQUE_INCLUDE = {
  customer: true,
  supplier: true,
  sourceCheque: {
    select: {
      id: true,
      chequeNumber: true,
      customer: { select: { businessName: true, name: true } },
    },
  },
} as const;

const VALID_STATUSES = ['IN_HAND', 'DEPOSITED', 'CLEARED', 'BOUNCED', 'PASSED', 'ISSUED'] as const;

type ChequeStatus = (typeof VALID_STATUSES)[number];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const {
      status,
      chequeNumber,
      chequeDate,
      bankAccountId,
      amount,
      notes,
    } = body;

    if (status && !VALID_STATUSES.includes(status)) {
      return NextResponse.json({ success: false, error: 'Invalid cheque status' }, { status: 400 });
    }

    const cheque = await db.$transaction(async (tx) => {
      const existing = await tx.cheque.findUnique({
        where: { id },
        include: { supplier: true, customer: true },
      });
      if (!existing) {
        throw new Error('Cheque not found');
      }
      if (existing.status !== 'IN_HAND' && (chequeNumber !== undefined || amount !== undefined || bankAccountId !== undefined)) {
        throw new Error('Only in-hand cheques can be edited');
      }

      const updateData: any = {};
      if (chequeNumber !== undefined) updateData.chequeNumber = chequeNumber.trim();
      if (chequeDate !== undefined) updateData.chequeDate = new Date(chequeDate);
      if (notes !== undefined) updateData.notes = notes?.trim() || null;
      if (amount !== undefined) {
        const parsedAmount = parseFloat(amount);
        if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
          throw new Error('Valid cheque amount is required');
        }
        updateData.amount = parsedAmount;
      }
      if (bankAccountId !== undefined) {
        if (bankAccountId) {
          const account = await tx.bankAccount.findFirst({
            where: { id: bankAccountId, isActive: true },
          });
          if (account) {
            updateData.bankAccountId = account.id;
            updateData.bankName = account.bankName;
            updateData.branchName = account.branchName || null;
          }
        } else {
          updateData.bankAccountId = null;
        }
      }

      if (status) {
        const requested = status as ChequeStatus;
        const storedStatus: ChequeStatus =
          requested === 'DEPOSITED' && existing.direction === 'INCOMING'
            ? 'CLEARED'
            : requested;

        const affectsMainCash = existing.direction === 'INCOMING' && !existing.bankAccountId;
        if (affectsMainCash && existing.status !== storedStatus) {
          const from = existing.status;
          const to = storedStatus;
          const { amount: amt, chequeNumber: num } = existing;

          if (from === 'IN_HAND' && to === 'CLEARED') {
            await mainCashOnIncomingChequeDeposited(tx, amt, num);
          } else if ((from === 'CLEARED' || from === 'DEPOSITED') && to === 'IN_HAND') {
            await mainCashUndoIncomingChequeDeposit(tx, amt, num);
          } else if (from === 'IN_HAND' && to === 'BOUNCED') {
            await mainCashReverseIncomingChequeInHand(tx, amt, num);
          } else if ((from === 'CLEARED' || from === 'DEPOSITED') && to === 'BOUNCED') {
            await mainCashReverseIncomingChequeDeposited(tx, amt, num);
          }
        }

        // Outgoing issued cheques deduct from Main Cash when cleared on or after the cheque date
        if (existing.direction === 'OUTGOING' && existing.status !== storedStatus) {
          const from = existing.status;
          const to = storedStatus;
          const { amount: amt, chequeNumber: num } = existing;

          if (from === 'ISSUED' && to === 'CLEARED') {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const chequeDay = new Date(existing.chequeDate);
            chequeDay.setHours(0, 0, 0, 0);
            if (chequeDay > today) {
              throw new Error('Cannot deduct from Main Cash before the cheque date');
            }

            const supplierName = existing.supplier?.name;
            const logNote = `Issued cheque cleared · #${num}${supplierName ? ` · ${supplierName}` : ''}`;
            await deductMainCashInTx(tx, amt, logNote);
          } else if (from === 'CLEARED' && (to === 'ISSUED' || to === 'BOUNCED')) {
            const refundNote =
              to === 'BOUNCED'
                ? `Issued cheque bounced · #${num}`
                : `Issued cheque deduction reversed · #${num}`;
            await addMainCashInTx(tx, amt, refundNote);
          }
        }

        const depositedNow = storedStatus === 'CLEARED' && (existing.status === 'IN_HAND' || existing.status === 'ISSUED');
        updateData.status = storedStatus;
        if (depositedNow) {
          updateData.clearedDate = new Date();
        } else if (storedStatus === 'ISSUED' && existing.status === 'CLEARED') {
          updateData.clearedDate = null;
        }
      }

      return tx.cheque.update({
        where: { id },
        data: updateData,
        include: CHEQUE_INCLUDE,
      });
    }, { timeout: 15000 });

    return NextResponse.json({ success: true, cheque });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update cheque';
    const statusCode = message === 'Cheque not found' ? 404 : 400;
    return NextResponse.json({ success: false, error: message }, { status: statusCode });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await db.cheque.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Cheque not found' }, { status: 404 });
    }
    if (existing.status !== 'IN_HAND') {
      return NextResponse.json(
        { success: false, error: 'Only in-hand cheques can be deleted' },
        { status: 400 }
      );
    }

    await db.cheque.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete cheque';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
