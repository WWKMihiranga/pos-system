import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { buildSupplierLedger } from '@/lib/supplier-ledger';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const supplier = await db.supplier.findUnique({ where: { id } });
    if (!supplier) {
      return NextResponse.json({ success: false, error: 'Supplier not found' }, { status: 404 });
    }

    const [purchaseOrders, purchasePayments, outgoingCheques] = await Promise.all([
      db.purchaseOrder.findMany({
        where: { supplierId: id },
        include: { items: true },
        orderBy: { createdAt: 'asc' },
      }),
      db.purchasePayment.findMany({
        where: { supplierId: id },
        include: { purchaseOrder: { select: { poNumber: true } } }, // null when paid on account
        orderBy: { createdAt: 'asc' },
      }),
      db.cheque.findMany({
        where: { supplierId: id, direction: 'OUTGOING' },
        orderBy: { chequeDate: 'asc' },
      }),
    ]);

    const { entries, summary } = buildSupplierLedger({
      purchaseOrders,
      purchasePayments,
      outgoingCheques,
    });

    return NextResponse.json({
      success: true,
      entries,
      summary,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to load supplier ledger' },
      { status: 500 }
    );
  }
}
