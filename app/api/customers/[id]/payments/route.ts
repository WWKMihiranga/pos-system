import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getApiUser } from '@/lib/session-user';
import { resolveChequeBankFields } from '@/lib/bank-account-fields';
import { mainCashOnIncomingChequeInHand } from '@/lib/cheque-main-cash';
import { createWholesalePaymentInTx } from '@/lib/wholesale-payment';
type OnAccountPaymentLine = {
  paymentMethod: string;
  amount: number;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  bankName?: string | null;
  branchName?: string | null;
};

function parsePaymentLines(body: Record<string, unknown>): OnAccountPaymentLine[] {
  const allowed = new Set(['CASH', 'CHEQUE']);

  if (Array.isArray(body.paymentLines) && body.paymentLines.length > 0) {
    return (body.paymentLines as Record<string, unknown>[])
      .map((line) => ({
        paymentMethod: String(line.paymentMethod || 'CASH').toUpperCase(),
        amount: Math.max(0, parseFloat(String(line.amount)) || 0),
        chequeNumber:
          typeof line.chequeNumber === 'string' ? line.chequeNumber.trim() : undefined,
        chequeDate: typeof line.chequeDate === 'string' ? line.chequeDate.trim() : undefined,
        bankName: typeof line.bankName === 'string' ? line.bankName.trim() : undefined,
        branchName: typeof line.branchName === 'string' ? line.branchName.trim() : undefined,
      }))
      .filter((line) => line.amount > 0 && allowed.has(line.paymentMethod));
  }

  const amount = parseFloat(String(body.amount));
  if (Number.isNaN(amount) || amount <= 0) return [];

  return [
    {
      paymentMethod: String(body.paymentMethod || 'CASH').toUpperCase(),
      amount,
      chequeNumber: body.chequeNumber?.toString().trim() || undefined,
      chequeDate: body.chequeDate?.toString().trim() || undefined,
      bankName: body.bankName?.toString().trim() || undefined,
      branchName: body.branchName?.toString().trim() || undefined,
    },
  ];
}

function validateChequeLine(line: OnAccountPaymentLine): string | null {
  if (line.paymentMethod !== 'CHEQUE') return null;
  if (!line.chequeNumber) return 'Cheque number is required';
  if (!line.chequeDate) return 'Cheque date is required';
  if (!line.bankName) return 'Bank name is required';
  return null;
}

/** Advance / on-account payment (no invoice yet). Reduces balance; can create prepaid credit. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: customerId } = await params;
    const body = await request.json();
    const user = await getApiUser(request);

    const lines = parsePaymentLines(body);
    if (lines.length === 0) {
      return NextResponse.json({ success: false, error: 'Valid amount is required' }, { status: 400 });
    }

    for (const line of lines) {
      const chequeError = validateChequeLine(line);
      if (chequeError) {
        return NextResponse.json({ success: false, error: chequeError }, { status: 400 });
      }
    }

    const totalAmount = lines.reduce((sum, line) => sum + line.amount, 0);
    const referenceNo = body.referenceNo?.trim() || null;
    const notes = body.notes?.trim() || null;
    const paymentDate = body.paymentDate ? new Date(body.paymentDate) : new Date();
    const saleId = typeof body.saleId === 'string' && body.saleId.trim() ? body.saleId.trim() : null;

    const result = await db.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({ where: { id: customerId } });
      if (!customer) {
        throw new Error('Customer not found');
      }
      if (customer.customerType !== 'WHOLESALE') {
        throw new Error('Payments on account apply to wholesale dealer accounts only');
      }

      let updatedSale = null;
      if (saleId) {
        const targetSale = await tx.sale.findUnique({
          where: { id: saleId },
          include: { customer: true },
        });
        if (!targetSale) {
          throw new Error('Selected invoice not found');
        }
        if (targetSale.customerId !== customerId) {
          throw new Error('Selected invoice does not belong to this customer');
        }
        if (targetSale.saleType !== 'WHOLESALE') {
          throw new Error('Payments can only be applied to wholesale invoices');
        }
        if (totalAmount > targetSale.balanceDue + 0.01) {
          throw new Error(
            `Payment exceeds remaining balance on ${targetSale.invoiceNumber} (${targetSale.balanceDue.toFixed(2)})`
          );
        }

        const newPaidAmount = targetSale.paidAmount + totalAmount;
        const newBalanceDue = Math.max(0, targetSale.grandTotal - newPaidAmount);

        updatedSale = await tx.sale.update({
          where: { id: saleId },
          data: {
            paidAmount: newPaidAmount,
            balanceDue: newBalanceDue,
            status: newBalanceDue <= 0.01 ? 'COMPLETED' : 'CREDIT',
          },
          include: {
            customer: true,
            user: true,
            items: {
              include: {
                variant: {
                  include: { product: true },
                },
              },
            },
          },
        });
      }

      const payments = [];

      for (const line of lines) {
        const payment = await createWholesalePaymentInTx(tx, {
          userId: user?.id ?? null,
          customerId,
          saleId: saleId || null,
          amount: line.amount,
          paymentMethod: line.paymentMethod,
          referenceNo,
          notes: notes || (saleId ? `Payment on invoice` : 'Customer payment on account'),
          paymentDate,
        });
        payments.push(payment);

        if (line.paymentMethod === 'CHEQUE' && line.chequeNumber && line.chequeDate && line.bankName) {
          const bankFields = await resolveChequeBankFields(tx, {
            bankName: line.bankName,
            branchName: line.branchName,
          });

          await tx.cheque.create({
            data: {
              chequeNumber: line.chequeNumber,
              bankAccountId: bankFields.bankAccountId,
              bankName: bankFields.bankName,
              branchName: bankFields.branchName,
              amount: line.amount,
              chequeDate: new Date(line.chequeDate),
              direction: 'INCOMING',
              status: 'IN_HAND',
              customerId,
              notes: `${saleId ? 'Payment on invoice' : 'Customer payment on account'} · ${referenceNo || payment.id.slice(0, 8)}${
                notes ? ` · ${notes}` : ''
              }`,
            },
          });
          await mainCashOnIncomingChequeInHand(tx, line.amount, line.chequeNumber);
        }
      }

      const updatedCustomer = await tx.customer.update({
        where: { id: customerId },
        data: { currentBalance: { decrement: totalAmount } },
      });

      return { payments, customer: updatedCustomer, totalAmount, sale: updatedSale };
    }, { timeout: 15000 });

    const primary = result.payments[0];

    return NextResponse.json({
      success: true,
      totalAmount: result.totalAmount,
      paymentCount: result.payments.length,
      payment: {
        ...primary,
        paymentDate: primary.paymentDate.toISOString(),
        createdAt: primary.createdAt.toISOString(),
      },
      payments: result.payments.map((p) => ({
        ...p,
        paymentDate: p.paymentDate.toISOString(),
        createdAt: p.createdAt.toISOString(),
      })),
      customer: {
        id: result.customer.id,
        currentBalance: result.customer.currentBalance,
      },
      sale: result.sale
        ? {
            id: result.sale.id,
            invoiceNumber: result.sale.invoiceNumber,
            saleType: result.sale.saleType,
            status: result.sale.status,
            createdAt: result.sale.createdAt.toISOString(),
            dueDate: result.sale.dueDate?.toISOString() ?? null,
            subtotal: result.sale.subtotal,
            discountAmount: result.sale.discountAmount,
            taxAmount: result.sale.taxAmount,
            grandTotal: result.sale.grandTotal,
            paidAmount: result.sale.paidAmount,
            balanceDue: result.sale.balanceDue,
            paymentMethod: result.sale.paymentMethod,
            notes: result.sale.notes,
            user: result.sale.user ? { name: result.sale.user.name, role: result.sale.user.role } : null,
            customer: result.sale.customer
              ? {
                  name: result.sale.customer.name,
                  businessName: result.sale.customer.businessName,
                  contactPerson: result.sale.customer.contactPerson,
                  phone: result.sale.customer.phone,
                  address: result.sale.customer.address,
                  taxId: result.sale.customer.taxId,
                }
              : null,
            items: result.sale.items.map((item: any) => ({
              productName: item.variant?.product?.name ?? 'Product',
              sku: item.variant?.sku ?? '—',
              color: item.variant?.color ?? '—',
              size: item.variant?.size ?? '—',
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discount ?? 0,
              totalPrice: item.totalPrice,
            })),
          }
        : null,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to record payment' },
      { status: 500 }
    );
  }
}
