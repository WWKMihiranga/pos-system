import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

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

    return NextResponse.json({ success: true, supplier });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch supplier' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const existing = await db.supplier.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Supplier not found' }, { status: 404 });
    }

    if (body.name !== undefined && !String(body.name).trim()) {
      return NextResponse.json({ success: false, error: 'Supplier name is required' }, { status: 400 });
    }

    const supplier = await db.supplier.update({
      where: { id },
      data: {
        name: body.name !== undefined ? String(body.name).trim() : undefined,
        contactPerson:
          body.contactPerson !== undefined ? body.contactPerson?.trim() || null : undefined,
        email: body.email !== undefined ? body.email?.trim() || null : undefined,
        phone: body.phone !== undefined ? body.phone?.trim() || null : undefined,
        address: body.address !== undefined ? body.address?.trim() || null : undefined,
        taxId: body.taxId !== undefined ? body.taxId?.trim() || null : undefined,
        notes: body.notes !== undefined ? body.notes?.trim() || null : undefined,
      },
    });

    return NextResponse.json({ success: true, supplier });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update supplier' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.supplier.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Supplier not found' }, { status: 404 });
    }

    const [poCount, paymentCount, chequeCount] = await Promise.all([
      db.purchaseOrder.count({ where: { supplierId: id } }),
      db.purchasePayment.count({ where: { supplierId: id } }),
      db.cheque.count({ where: { supplierId: id } }),
    ]);

    if (poCount > 0 || paymentCount > 0 || chequeCount > 0) {
      const parts: string[] = [];
      if (poCount > 0) parts.push(`${poCount} purchase order(s)`);
      if (paymentCount > 0) parts.push(`${paymentCount} payment(s)`);
      if (chequeCount > 0) parts.push(`${chequeCount} cheque record(s)`);
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete — this supplier has ${parts.join(', ')} on file.`,
        },
        { status: 400 }
      );
    }

    await db.supplier.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete supplier';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
