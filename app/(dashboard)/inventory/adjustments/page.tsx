import React from 'react';
import { db } from '@/lib/db';
import { AdjustmentsClientPage } from './AdjustmentsClientPage';

export const revalidate = 0;

export default async function StockAdjustmentsPage() {
  const [variants, adjustments] = await Promise.all([
    db.productVariant.findMany({
      include: {
        product: true,
      },
      orderBy: { sku: 'asc' },
    }),
    db.stockAdjustment.findMany({
      include: {
        variant: {
          include: {
            product: true,
          },
        },
        user: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  ]);

  return (
    <AdjustmentsClientPage
      initialVariants={variants as any}
      initialAdjustments={adjustments as any}
    />
  );
}
