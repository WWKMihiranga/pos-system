import React, { Suspense } from 'react';
import { db } from '@/lib/db';
import { InventoryClientPage } from './InventoryClientPage';

export const revalidate = 0;

export default async function InventoryOverviewPage() {
  const variants = await db.productVariant.findMany({
    include: {
      product: {
        include: {
          category: true,
          brand: true,
        },
      },
    },
    orderBy: { stockQuantity: 'asc' },
  });

  return (
    <Suspense fallback={<div className="p-6 text-sm text-text-secondary">Loading inventory…</div>}>
      <InventoryClientPage initialVariants={variants as any} />
    </Suspense>
  );
}
