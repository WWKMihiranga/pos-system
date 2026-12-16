import React from 'react';
import { db } from '@/lib/db';
import { RetailPosTerminal } from '@/components/pos/RetailPosTerminal';
import { categoriesForPosProducts } from '@/lib/pos-catalog';

export const revalidate = 0;

export default async function RetailPosPage() {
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

  const customers = await db.customer.findMany({
    select: {
      id: true,
      name: true,
      phone: true,
    },
    orderBy: { name: 'asc' },
  });

  const mappedProducts = products.map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({
      ...v,
      stockQuantity: v.retailStock,
    })),
  }));

  const posCategories = categoriesForPosProducts(allCategories, products);

  return (
    <RetailPosTerminal
      initialProducts={mappedProducts as any}
      customers={customers}
      categories={posCategories}
    />
  );
}
