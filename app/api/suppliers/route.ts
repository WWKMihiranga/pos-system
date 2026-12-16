import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { buildSupplierLedger } from '@/lib/supplier-ledger';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();

    const where = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { contactPerson: { contains: search, mode: 'insensitive' as const } },
            { phone: { contains: search, mode: 'insensitive' as const } },
            { email: { contains: search, mode: 'insensitive' as const } },
            { address: { contains: search, mode: 'insensitive' as const } },
            { taxId: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : undefined;

    const suppliers = await db.supplier.findMany({
      where,
      include: {
        purchaseOrders: {
          include: { items: true },
        },
        purchasePayments: {
          include: { purchaseOrder: { select: { poNumber: true } } },
        },
        cheques: {
          where: { direction: 'OUTGOING' },
        },
      },
      orderBy: { name: 'asc' },
    });

    const enriched = suppliers.map((supplier) => {
      const { summary } = buildSupplierLedger({
        purchaseOrders: supplier.purchaseOrders,
        purchasePayments: supplier.purchasePayments,
        outgoingCheques: supplier.cheques,
      });

      return {
        id: supplier.id,
        name: supplier.name,
        contactPerson: supplier.contactPerson,
        email: supplier.email,
        phone: supplier.phone,
        address: supplier.address,
        taxId: supplier.taxId,
        notes: supplier.notes,
        totalOrders: supplier.purchaseOrders.length,
        totalSpend: supplier.purchaseOrders.reduce((sum, po) => sum + po.totalAmount, 0),
        balanceToPay: summary.balanceToPay,
        totalReceived: summary.totalDebits,
        totalPaid: summary.totalCredits,
      };
    });

    return NextResponse.json({ success: true, suppliers: enriched });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch suppliers' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, contactPerson, email, phone, address, taxId, notes } = body;

    if (!name?.trim()) {
      return NextResponse.json({ success: false, error: 'Supplier name is required' }, { status: 400 });
    }

    const supplier = await db.supplier.create({
      data: {
        name: name.trim(),
        contactPerson: contactPerson?.trim() || null,
        email: email?.trim() || null,
        phone: phone?.trim() || null,
        address: address?.trim() || null,
        taxId: taxId?.trim() || null,
        notes: notes?.trim() || null,
      },
    });

    return NextResponse.json(
      {
        success: true,
        supplier: {
          ...supplier,
          totalOrders: 0,
          totalSpend: 0,
          balanceToPay: 0,
          totalReceived: 0,
          totalPaid: 0,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create supplier' },
      { status: 500 }
    );
  }
}
