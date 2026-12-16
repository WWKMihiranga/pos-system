import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  calculatePromoDiscount,
  formatPromoLabel,
  normalizePromoCode,
  validatePromoCode,
} from '@/lib/promo-codes';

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

    const discountAmount = calculatePromoDiscount(promo!, subtotal);

    return NextResponse.json({
      success: true,
      promo: {
        id: promo!.id,
        code: promo!.code,
        type: promo!.discountType as 'PERCENT' | 'FLAT',
        value: promo!.discountValue,
        label: formatPromoLabel(promo!),
        discountAmount,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to validate promo code' },
      { status: 500 }
    );
  }
}
