import React from 'react';
import { db } from '@/lib/db';
import { ProductionClientPage } from './ProductionClientPage';

export const revalidate = 0;

export default async function ProductionLinesPage() {
  const productionLines = await db.productionLine.findMany({
    include: {
      targetVariant: {
        include: {
          product: true,
        },
      },
      items: {
        include: {
          material: true,
        },
      },
      outputs: {
        include: {
          variant: {
            include: {
              product: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const materials = await db.material.findMany({
    orderBy: { name: 'asc' },
  });

  const allVariants = await db.productVariant.findMany({
    include: {
      product: true,
    },
    orderBy: { sku: 'asc' },
  });

  // Filter in app code — purchased/resold products are not production outputs
  const variants = allVariants.filter(
    (v) => ((v.product as { sourceType?: string }).sourceType ?? 'MANUFACTURED') === 'MANUFACTURED'
  );

  return (
    <ProductionClientPage
      initialProductionLines={productionLines as any}
      materials={materials as any}
      variants={variants as any}
    />
  );
}
