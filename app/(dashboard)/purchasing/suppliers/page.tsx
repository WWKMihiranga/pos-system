import React from 'react';
import { db } from '@/lib/db';
import { buildSupplierLedger } from '@/lib/supplier-ledger';
import { SuppliersClientPage } from './SuppliersClientPage';

export const revalidate = 0;

export default async function SuppliersPage() {
  const suppliers = await db.supplier.findMany({
    include: {
      purchaseOrders: {
        include: { items: true },
      },
      purchasePayments: {
        include: { purchaseOrder: { select: { poNumber: true } } },
      },
      cheques: {
        where: { direction: 'OUTGOING' },
      },
    },
    orderBy: { name: 'asc' },
  });

  const initialSuppliers = suppliers.map((supplier) => {
    const { summary } = buildSupplierLedger({
      purchaseOrders: supplier.purchaseOrders,
      purchasePayments: supplier.purchasePayments,
      outgoingCheques: supplier.cheques,
    });

    return {
      id: supplier.id,
      name: supplier.name,
      contactPerson: supplier.contactPerson,
      email: supplier.email,
      phone: supplier.phone,
      address: supplier.address,
      taxId: supplier.taxId,
      notes: supplier.notes,
      totalOrders: supplier.purchaseOrders.length,
      totalSpend: supplier.purchaseOrders.reduce((sum, po) => sum + po.totalAmount, 0),
      balanceToPay: summary.balanceToPay,
      totalReceived: summary.totalDebits,
      totalPaid: summary.totalCredits,
    };
  });

  return <SuppliersClientPage initialSuppliers={initialSuppliers} />;
}
