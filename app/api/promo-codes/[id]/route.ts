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

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const existing = await db.promoCode.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Promo code not found' }, { status: 404 });
    }

    const data: Record<string, unknown> = {};

    if (body.code !== undefined) {
      const code = normalizePromoCode(String(body.code));
      if (!code) {
        return NextResponse.json({ success: false, error: 'Promo code is required' }, { status: 400 });
      }

      const duplicate = await db.promoCode.findFirst({
        where: { code, NOT: { id } },
      });
      if (duplicate) {
        return NextResponse.json({ success: false, error: 'Promo code already exists' }, { status: 409 });
      }
      data.code = code;
    }

    if (body.description !== undefined) {
      data.description = body.description?.trim() || null;
    }

    if (body.discountType !== undefined || body.discountValue !== undefined) {
      const parsedDiscount = parseDiscount({
        discountType: body.discountType ?? existing.discountType,
        discountValue: body.discountValue ?? existing.discountValue,
      });
      if ('error' in parsedDiscount) {
        return NextResponse.json({ success: false, error: parsedDiscount.error }, { status: 400 });
      }
      data.discountType = parsedDiscount.discountType;
      data.discountValue = parsedDiscount.discountValue;
    }

    if (body.isActive !== undefined) {
      data.isActive = Boolean(body.isActive);
    }

    if (body.validFrom !== undefined) {
      data.validFrom = body.validFrom ? new Date(body.validFrom) : null;
    }

    if (body.validUntil !== undefined) {
      data.validUntil = body.validUntil ? new Date(body.validUntil) : null;
    }

    if (body.maxUses !== undefined) {
      data.maxUses =
        body.maxUses === null || body.maxUses === ''
          ? null
          : Math.max(1, parseInt(String(body.maxUses), 10));
    }

    if (body.minOrderAmount !== undefined) {
      data.minOrderAmount = Math.max(0, parseFloat(String(body.minOrderAmount)) || 0);
    }

    const promoCode = await db.promoCode.update({
      where: { id },
      data,
    });

    return NextResponse.json({ success: true, promoCode });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update promo code' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.promoCode.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Promo code not found' }, { status: 404 });
    }

    await db.promoCode.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete promo code' },
      { status: 500 }
    );
  }
}
