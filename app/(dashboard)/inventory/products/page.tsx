import React from 'react';
import { db } from '@/lib/db';
import { ProductClientPage } from './ProductClientPage';

export const revalidate = 0;

export default async function ProductsPage() {
  const [products, categories, brands] = await Promise.all([
    db.product.findMany({
      include: {
        brand: true,
        category: true,
        variants: {
          orderBy: { sku: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    }),
    db.category.findMany({ orderBy: { name: 'asc' } }),
    db.brand.findMany({ orderBy: { name: 'asc' } }),
  ]);

  return (
    <ProductClientPage
      initialProducts={products as any}
      categories={categories as any}
      brands={brands as any}
    />
  );
}
