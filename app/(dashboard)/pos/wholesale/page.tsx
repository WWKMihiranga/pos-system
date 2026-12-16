import React from 'react';
import { db } from '@/lib/db';
import { WholesalePosTerminal } from '@/components/pos/WholesalePosTerminal';
import { categoriesForPosProducts } from '@/lib/pos-catalog';

export const revalidate = 0;

export default async function WholesalePosPage() {
  const products = await db.product.findMany({
    where: { isActive: true },
    include: {
      category: true,
      brand: true,
      variants: {
        include: {
          pricingTiers: true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  const allCategories = await db.category.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, icon: true },
  });

  const wholesaleCustomers = await db.customer.findMany({
    where: { customerType: 'WHOLESALE' },
    orderBy: { name: 'asc' },
  });

  const mappedProducts = products.map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({
      ...v,
      stockQuantity: v.wholesaleStock,
    })),
  }));

  const posCategories = categoriesForPosProducts(allCategories, products);

  return (
    <WholesalePosTerminal
      initialProducts={mappedProducts as any}
      customers={wholesaleCustomers}
      categories={posCategories}
    />
  );
}
