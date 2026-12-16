import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { resolveChequeBankFields } from '@/lib/bank-account-fields';
import { mainCashOnIncomingChequeInHand } from '@/lib/cheque-main-cash';

const CHEQUE_INCLUDE = {
  bankAccount: true,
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

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const direction = searchParams.get('direction');
    const search = searchParams.get('search')?.trim();
    const date = searchParams.get('date')?.trim();

    const where: any = {};
    if (direction) {
      where.direction = direction;
    }
    if (date) {
      const startOfDay = new Date(`${date}T00:00:00.000Z`);
      const endOfDay = new Date(`${date}T23:59:59.999Z`);
      where.chequeDate = {
        gte: startOfDay,
        lte: endOfDay,
      };
    }
    if (search) {
      where.OR = [
        { chequeNumber: { contains: search, mode: 'insensitive' as const } },
        { bankName: { contains: search, mode: 'insensitive' as const } },
        { branchName: { contains: search, mode: 'insensitive' as const } },
        { notes: { contains: search, mode: 'insensitive' as const } },
        { customer: { name: { contains: search, mode: 'insensitive' as const } } },
        { customer: { businessName: { contains: search, mode: 'insensitive' as const } } },
        { supplier: { name: { contains: search, mode: 'insensitive' as const } } },
      ];
    }

    const cheques = await db.cheque.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      include: CHEQUE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, cheques });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch cheques' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      direction,
      customerId,
      supplierId,
      sourceChequeId,
      chequeNumber,
      bankAccountId,
      bankName,
      branchName,
      amount,
      chequeDate,
      notes,
      applyCustomerCredit,
      deductMainCash,
    } = body;

    if (!chequeNumber?.trim()) {
      return NextResponse.json({ success: false, error: 'Cheque number is required' }, { status: 400 });
    }

    const parsedAmount = parseFloat(amount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      return NextResponse.json({ success: false, error: 'Valid cheque amount is required' }, { status: 400 });
    }

    if (!chequeDate) {
      return NextResponse.json({ success: false, error: 'Cheque date is required' }, { status: 400 });
    }

    const dir = direction === 'OUTGOING' ? 'OUTGOING' : 'INCOMING';

    if (dir === 'OUTGOING' && !supplierId) {
      return NextResponse.json(
        { success: false, error: 'Supplier is required for party cheques' },
        { status: 400 }
      );
    }

    const cheque = await db.$transaction(async (tx) => {
      const bankFields = await resolveChequeBankFields(tx, {
        bankAccountId,
        bankName,
        branchName,
        requireAccount: true,
      });

      if (dir === 'OUTGOING' && sourceChequeId) {
        const source = await tx.cheque.findUnique({ where: { id: sourceChequeId } });
        if (!source || source.direction !== 'INCOMING') {
          throw new Error('Selected customer cheque is invalid');
        }
        if (source.status === 'PASSED') {
          throw new Error('This customer cheque was already passed to a supplier');
        }
        if (parsedAmount > source.amount) {
          throw new Error('Party cheque amount cannot exceed the customer cheque amount');
        }

        await tx.cheque.update({
          where: { id: sourceChequeId },
          data: { status: 'PASSED' },
        });
      }

      const created = await tx.cheque.create({
        data: {
          chequeNumber: chequeNumber.trim(),
          bankAccountId: bankFields.bankAccountId,
          bankName: bankFields.bankName,
          branchName: bankFields.branchName,
          amount: parsedAmount,
          chequeDate: new Date(chequeDate),
          direction: dir,
          status: dir === 'INCOMING' ? 'IN_HAND' : 'ISSUED',
          customerId: dir === 'INCOMING' ? customerId || null : null,
          supplierId: dir === 'OUTGOING' ? supplierId : null,
          sourceChequeId: dir === 'OUTGOING' ? sourceChequeId || null : null,
          notes: notes?.trim() || null,
        },
        include: CHEQUE_INCLUDE,
      });

      if (dir === 'INCOMING' && applyCustomerCredit !== false && customerId) {
        await tx.customer.update({
          where: { id: customerId },
          data: {
            currentBalance: { decrement: parsedAmount },
          },
        });
      }

      // Do not deduct Main Cash when creating cheques from/for company bank accounts or when deductMainCash is false
      if (dir === 'INCOMING' && !bankFields.bankAccountId && deductMainCash !== false) {
        await mainCashOnIncomingChequeInHand(tx, parsedAmount, chequeNumber.trim());
      }

      return created;
    }, { timeout: 15000 });

    return NextResponse.json({ success: true, cheque }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to record cheque' },
      { status: 500 }
    );
  }
}
