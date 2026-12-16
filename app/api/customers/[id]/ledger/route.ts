import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { listCustomerWholesalePaymentsForLedger } from '@/lib/wholesale-payment-ledger';

type LedgerEntry = {
  id: string;
  date: string;
  type: 'INVOICE' | 'PAYMENT';
  refNo: string;
  description: string;
  debit: number;
  credit: number;
  saleId?: string;
  paymentId?: string;
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const customer = await db.customer.findUnique({ where: { id } });
    if (!customer) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 });
    }

    const [sales, cheques, wholesalePayments] = await Promise.all([
      db.sale.findMany({
        where: { customerId: id, saleType: 'WHOLESALE' },
        include: {
          items: {
            include: {
              variant: { include: { product: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      db.cheque.findMany({
        where: { customerId: id, direction: 'INCOMING' },
        orderBy: { createdAt: 'asc' },
      }),
      listCustomerWholesalePaymentsForLedger(id),
    ]);

    const rawEntries: Array<LedgerEntry & { sortAt: number }> = [];

    for (const sale of sales) {
      const itemSummary =
        sale.items.length === 0
          ? 'Wholesale invoice'
          : sale.items.length === 1
          ? `${sale.items[0].quantity}× ${sale.items[0].variant?.product?.name ?? 'Item'}`
          : `${sale.items.length} line items · ${formatCurrencyShort(sale.grandTotal)}`;

      rawEntries.push({
        id: `sale-${sale.id}`,
        date: sale.createdAt.toISOString(),
        type: 'INVOICE',
        refNo: sale.invoiceNumber,
        description: itemSummary,
        debit: sale.grandTotal,
        credit: 0,
        sortAt: sale.createdAt.getTime(),
        saleId: sale.id,
      });
    }

    for (const cheque of cheques) {
      // Cheques tied to wholesale payments are already counted via WholesalePayment rows.
      if (
        cheque.notes?.includes('Wholesale invoice') ||
        cheque.notes?.startsWith('Payment on') ||
        cheque.notes?.startsWith('Customer payment on account') ||
        cheque.notes?.startsWith('Advance payment on account')
      ) {
        continue;
      }

      rawEntries.push({
        id: `cheque-${cheque.id}`,
        date: (cheque.clearedDate ?? cheque.createdAt).toISOString(),
        type: 'PAYMENT',
        refNo: cheque.chequeNumber,
        description: `Cheque received${cheque.bankName ? ` · ${cheque.bankName}` : ''}`,
        debit: 0,
        credit: cheque.amount,
        sortAt: (cheque.clearedDate ?? cheque.createdAt).getTime(),
      });
    }

    for (const payment of wholesalePayments) {
      const methodLabel = payment.paymentMethod.replace(/_/g, ' ');
      const description = payment.saleId
        ? `Payment (${methodLabel}) · ${payment.invoiceNumber ?? 'Invoice'}`
        : `Payment on account (${methodLabel})`;

      rawEntries.push({
        id: `pay-${payment.id}`,
        date: payment.paymentDate.toISOString(),
        type: 'PAYMENT',
        refNo: payment.referenceNo || `PAY-${payment.id.slice(0, 8)}`,
        description,
        debit: 0,
        credit: payment.amount,
        sortAt: payment.paymentDate.getTime(),
        saleId: payment.saleId ?? undefined,
        paymentId: payment.id,
      });
    }

    rawEntries.sort((a, b) => a.sortAt - b.sortAt);

    let runningBalance = 0;
    const entries = rawEntries.map(({ sortAt: _sortAt, ...entry }) => {
      runningBalance += entry.debit - entry.credit;
      return { ...entry, balance: runningBalance };
    });

    const totalDebits = rawEntries.reduce((sum, e) => sum + e.debit, 0);
    const totalCredits = rawEntries.reduce((sum, e) => sum + e.credit, 0);

    const openInvoices = await db.sale.findMany({
      where: {
        customerId: id,
        saleType: 'WHOLESALE',
        balanceDue: { gt: 0.009 },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        invoiceNumber: true,
        createdAt: true,
        dueDate: true,
        grandTotal: true,
        paidAmount: true,
        balanceDue: true,
        status: true,
      },
    });

    const totalRemainingOnInvoices = openInvoices.reduce((sum, inv) => sum + inv.balanceDue, 0);

    return NextResponse.json({
      success: true,
      entries,
      openInvoices: openInvoices.map((inv) => ({
        ...inv,
        createdAt: inv.createdAt.toISOString(),
        dueDate: inv.dueDate?.toISOString() ?? null,
        remainingAmount: inv.balanceDue,
      })),
      summary: {
        totalDebits,
        totalCredits,
        balanceOwed: Math.max(0, customer.currentBalance),
        prepaidCredit: customer.currentBalance < 0 ? Math.abs(customer.currentBalance) : 0,
        accountBalance: customer.currentBalance,
        totalRemainingOnInvoices,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load ledger' },
      { status: 500 }
    );
  }
}

function formatCurrencyShort(amount: number) {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    maximumFractionDigits: 0,
  }).format(amount);
}
