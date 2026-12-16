import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { normalizePromoCode } from '@/lib/promo-codes';

function parseDiscount(body: Record<string, unknown>) {
  const discountType = body.discountType === 'FLAT' ? 'FLAT' : 'PERCENT';
  const discountValue = parseFloat(String(body.discountValue));

  if (Number.isNaN(discountValue) || discountValue <= 0) {
    return { error: 'Discount value must be greater than 0' };
  }

  if (discountType === 'PERCENT' && discountValue > 100) {
    return { error: 'Percentage discount cannot exceed 100' };
  }

  return { discountType, discountValue };
}

export async function GET() {
  try {
    const promoCodes = await db.promoCode.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, promoCodes });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch promo codes' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const code = normalizePromoCode(String(body.code || ''));

    if (!code) {
      return NextResponse.json({ success: false, error: 'Promo code is required' }, { status: 400 });
    }

    const parsedDiscount = parseDiscount(body);
    if ('error' in parsedDiscount) {
      return NextResponse.json({ success: false, error: parsedDiscount.error }, { status: 400 });
    }

    const existing = await db.promoCode.findUnique({ where: { code } });
    if (existing) {
      return NextResponse.json({ success: false, error: 'Promo code already exists' }, { status: 409 });
    }

    const maxUses =
      body.maxUses === null || body.maxUses === undefined || body.maxUses === ''
        ? null
        : Math.max(1, parseInt(String(body.maxUses), 10));

    const minOrderAmount = Math.max(0, parseFloat(String(body.minOrderAmount)) || 0);

    const promoCode = await db.promoCode.create({
      data: {
        code,
        description: body.description?.trim() || null,
        discountType: parsedDiscount.discountType,
        discountValue: parsedDiscount.discountValue,
        isActive: body.isActive !== false,
        validFrom: body.validFrom ? new Date(body.validFrom) : null,
        validUntil: body.validUntil ? new Date(body.validUntil) : null,
        maxUses: Number.isNaN(maxUses as number) ? null : maxUses,
        minOrderAmount,
      },
    });

    return NextResponse.json({ success: true, promoCode }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create promo code' },
      { status: 500 }
    );
  }
}
