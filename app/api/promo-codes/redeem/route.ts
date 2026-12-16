import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { normalizePromoCode, validatePromoCode } from '@/lib/promo-codes';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const code = normalizePromoCode(String(body.code || ''));
    const subtotal = Math.max(0, parseFloat(String(body.subtotal)) || 0);

    if (!code) {
      return NextResponse.json({ success: false, error: 'Promo code is required' }, { status: 400 });
    }

    const promo = await db.promoCode.findUnique({ where: { code } });
    const validation = validatePromoCode(promo, subtotal);

    if (!validation.valid) {
      return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
    }

    const updated = await db.promoCode.update({
      where: { id: promo!.id },
      data: { usedCount: { increment: 1 } },
    });

    const shouldDeactivate =
      updated.maxUses !== null && updated.usedCount >= updated.maxUses;

    if (shouldDeactivate) {
      await db.promoCode.update({
        where: { id: updated.id },
        data: { isActive: false },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to redeem promo code' },
      { status: 500 }
    );
  }
}
