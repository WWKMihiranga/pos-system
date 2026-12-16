import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getDefaultWholesaleDiscountPercent } from '@/lib/store-settings';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();

    const where: any = { customerType: 'WHOLESALE' };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' as const } },
        { businessName: { contains: search, mode: 'insensitive' as const } },
        { contactPerson: { contains: search, mode: 'insensitive' as const } },
        { phone: { contains: search, mode: 'insensitive' as const } },
        { email: { contains: search, mode: 'insensitive' as const } },
      ];
    }

    const customers = await db.customer.findMany({
      where,
      orderBy: { businessName: 'asc' },
    });

    return NextResponse.json({ success: true, customers });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch customers' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (!body.businessName && !body.name) {
      return NextResponse.json(
        { error: 'Business name or customer name is required' },
        { status: 400 }
      );
    }

    const customerType = body.customerType || 'WHOLESALE';
    const defaultDiscount =
      customerType === 'WHOLESALE' ? await getDefaultWholesaleDiscountPercent() : 0;

    let wholesaleDiscountPercent = defaultDiscount;
    if (
      body.wholesaleDiscountPercent !== undefined &&
      body.wholesaleDiscountPercent !== null &&
      body.wholesaleDiscountPercent !== ''
    ) {
      const parsed = parseFloat(body.wholesaleDiscountPercent);
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
        return NextResponse.json(
          { error: 'Discount must be between 0 and 100' },
          { status: 400 }
        );
      }
      wholesaleDiscountPercent = parsed;
    }

    const customer = await db.customer.create({
      data: {
        customerType,
        name: body.businessName || body.name,
        businessName: body.businessName || body.name,
        contactPerson: body.contactPerson || null,
        phone: body.phone || null,
        email: body.email || null,
        address: body.address || null,
        taxId: body.taxId || null,
        creditLimit: parseFloat(body.creditLimit) || 0,
        currentBalance: 0,
        wholesaleDiscountPercent,
        notes: body.notes || null,
      },
    });

    return NextResponse.json({ success: true, customer }, { status: 201 });
  } catch (error: unknown) {
    console.error('Error creating customer:', error);
    const message = error instanceof Error ? error.message : 'Failed to create customer';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
