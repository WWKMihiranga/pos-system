import React from 'react';
import { db } from '@/lib/db';
import { PromoCodesClientPage } from './PromoCodesClientPage';

export const revalidate = 0;

export default async function PromoCodesPage() {
  const promoCodes = await db.promoCode.findMany({
    orderBy: { createdAt: 'desc' },
  });

  return (
    <PromoCodesClientPage
      initialPromoCodes={promoCodes.map((promo) => ({
        id: promo.id,
        code: promo.code,
        description: promo.description,
        discountType: promo.discountType,
        discountValue: promo.discountValue,
        isActive: promo.isActive,
        validFrom: promo.validFrom?.toISOString() ?? null,
        validUntil: promo.validUntil?.toISOString() ?? null,
        maxUses: promo.maxUses,
        usedCount: promo.usedCount,
        minOrderAmount: promo.minOrderAmount,
        createdAt: promo.createdAt.toISOString(),
      }))}
    />
  );
}
