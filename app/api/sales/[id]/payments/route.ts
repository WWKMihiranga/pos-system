import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getApiUser } from '@/lib/session-user';
import { resolveChequeBankFields } from '@/lib/bank-account-fields';
import { createWholesalePaymentInTx } from '@/lib/wholesale-payment';
import { mainCashOnIncomingChequeInHand } from '@/lib/cheque-main-cash';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: saleId } = await params;
    const body = await request.json();
    const user = await getApiUser(request);

    const amount = parseFloat(String(body.amount));
    if (Number.isNaN(amount) || amount <= 0) {
      return NextResponse.json({ success: false, error: 'Valid payment amount is required' }, { status: 400 });
    }

    const paymentMethod = String(body.paymentMethod || 'CASH').toUpperCase();
    const referenceNo = body.referenceNo?.trim() || null;
    const notes = body.notes?.trim() || null;
    const chequeNumber = body.chequeNumber?.trim() || null;
    const bankName = body.bankName?.trim() || null;
    const branchName = body.branchName?.trim() || null;
    const chequeDateRaw = body.chequeDate?.trim() || null;

    if (paymentMethod === 'CHEQUE') {
      if (!chequeNumber) {
        return NextResponse.json({ success: false, error: 'Cheque number is required' }, { status: 400 });
      }
      if (!chequeDateRaw) {
        return NextResponse.json({ success: false, error: 'Cheque date is required' }, { status: 400 });
      }
      if (!bankName) {
        return NextResponse.json({ success: false, error: 'Bank name is required' }, { status: 400 });
      }
    }

    const result = await db.$transaction(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id: saleId },
        include: { customer: true },
      });

      if (!sale) {
        throw new Error('Invoice not found');
      }
      if (sale.saleType !== 'WHOLESALE') {
        throw new Error('Payments can only be applied to wholesale invoices');
      }
      if (!sale.customerId) {
        throw new Error('Invoice has no customer account');
      }
      if (amount > sale.balanceDue + 0.01) {
        throw new Error(
          `Payment exceeds remaining balance on ${sale.invoiceNumber} (${sale.balanceDue.toFixed(2)})`
        );
      }

      const payment = await createWholesalePaymentInTx(tx, {
        userId: user?.id ?? null,
        saleId: sale.id,
        customerId: sale.customerId,
        amount,
        paymentMethod,
        referenceNo,
        notes,
        paymentDate: body.paymentDate ? new Date(body.paymentDate) : new Date(),
      });

      const newPaidAmount = sale.paidAmount + amount;
      const newBalanceDue = Math.max(0, sale.grandTotal - newPaidAmount);

      const updatedSale = await tx.sale.update({
        where: { id: sale.id },
        data: {
          paidAmount: newPaidAmount,
          balanceDue: newBalanceDue,
          status: newBalanceDue <= 0.01 ? 'COMPLETED' : 'PARTIAL',
        },
      });

      const updatedCustomer = await tx.customer.update({
        where: { id: sale.customerId },
        data: { currentBalance: { decrement: amount } },
      });

      if (paymentMethod === 'CHEQUE') {
        const bankFields = await resolveChequeBankFields(tx, {
          bankName,
          branchName,
        });

        await tx.cheque.create({
          data: {
            chequeNumber,
            bankAccountId: bankFields.bankAccountId,
            bankName: bankFields.bankName,
            branchName: bankFields.branchName,
            amount,
            chequeDate: new Date(chequeDateRaw!),
            direction: 'INCOMING',
            status: 'IN_HAND',
            customerId: sale.customerId,
            notes: `Payment on ${sale.invoiceNumber} · ${referenceNo || payment.id.slice(0, 8)}${
              notes ? ` · ${notes}` : ''
            }`,
          },
        });
        await mainCashOnIncomingChequeInHand(tx, amount, chequeNumber);
      }

      return { payment, sale: updatedSale, customer: updatedCustomer };
    }, { timeout: 15000 });

    return NextResponse.json({
      success: true,
      payment: {
        ...result.payment,
        paymentDate: result.payment.paymentDate.toISOString(),
        createdAt: result.payment.createdAt.toISOString(),
      },
      sale: {
        id: result.sale.id,
        invoiceNumber: result.sale.invoiceNumber,
        grandTotal: result.sale.grandTotal,
        paidAmount: result.sale.paidAmount,
        balanceDue: result.sale.balanceDue,
        status: result.sale.status,
      },
      customer: {
        id: result.customer.id,
        currentBalance: result.customer.currentBalance,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to record payment' },
      { status: 500 }
    );
  }
}
