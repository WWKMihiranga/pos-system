import React from 'react';
import { db } from '@/lib/db';
import { TransferClientPage } from './TransferClientPage';

export const revalidate = 0;

export default async function TransfersPage() {
  const variants = await db.productVariant.findMany({
    include: {
      product: true,
    },
    orderBy: { sku: 'asc' },
  });

  const transfers = await db.stockTransfer.findMany({
    include: {
      variant: {
        include: {
          product: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return (
    <TransferClientPage
      initialVariants={variants as any}
      initialTransfers={transfers as any}
    />
  );
}
