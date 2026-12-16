import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { db } from '@/lib/db';
import { getAuthSecret } from '@/lib/auth-secret';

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

    return NextResponse.json({ success: true, customer });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch customer' },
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

    const existing = await db.customer.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 });
    }

    const data: Record<string, unknown> = {};

    if (body.businessName !== undefined || body.name !== undefined) {
      const name = (body.businessName || body.name || existing.name).trim();
      data.name = name;
      data.businessName = name;
    }
    if (body.contactPerson !== undefined) data.contactPerson = body.contactPerson?.trim() || null;
    if (body.phone !== undefined) data.phone = body.phone?.trim() || null;
    if (body.email !== undefined) data.email = body.email?.trim() || null;
    if (body.address !== undefined) data.address = body.address?.trim() || null;
    if (body.taxId !== undefined) data.taxId = body.taxId?.trim() || null;
    if (body.notes !== undefined) data.notes = body.notes?.trim() || null;
    if (body.creditLimit !== undefined) {
      data.creditLimit = Math.max(0, parseFloat(body.creditLimit) || 0);
    }
    if (body.wholesaleDiscountPercent !== undefined) {
      const discount = parseFloat(body.wholesaleDiscountPercent);
      if (Number.isNaN(discount) || discount < 0 || discount > 100) {
        return NextResponse.json(
          { success: false, error: 'Discount must be between 0 and 100' },
          { status: 400 }
        );
      }
      data.wholesaleDiscountPercent = discount;
    }

    const customer = await db.customer.update({
      where: { id },
      data,
    });

    return NextResponse.json({ success: true, customer });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update customer' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const token = await getToken({
      req: request,
      secret: getAuthSecret(),
    });

    if (token?.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { success: false, error: 'Only administrators can delete dealer accounts' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const existing = await db.customer.findUnique({ where: { id } });

    if (!existing) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 });
    }

    if (existing.customerType !== 'WHOLESALE') {
      return NextResponse.json(
        { success: false, error: 'Only wholesale dealer accounts can be deleted here' },
        { status: 400 }
      );
    }

    const [saleCount, paymentCount, chequeCount] = await Promise.all([
      db.sale.count({ where: { customerId: id } }),
      db.wholesalePayment.count({ where: { customerId: id } }),
      db.cheque.count({ where: { customerId: id } }),
    ]);

    if (saleCount > 0 || paymentCount > 0 || chequeCount > 0) {
      const parts: string[] = [];
      if (saleCount > 0) parts.push(`${saleCount} invoice(s)`);
      if (paymentCount > 0) parts.push(`${paymentCount} payment(s)`);
      if (chequeCount > 0) parts.push(`${chequeCount} cheque record(s)`);
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete — this dealer has ${parts.join(', ')} on file.`,
        },
        { status: 400 }
      );
    }

    await db.customer.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete customer';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
