import React from 'react';
import { db } from '@/lib/db';
import { PurchaseOrdersClientPage } from './PurchaseOrdersClientPage';

export const revalidate = 0;

export default async function PurchaseOrdersPage() {
  const [orders, suppliers, variants, materialTypes, registerCheques] = await Promise.all([
    db.purchaseOrder.findMany({
      include: {
        supplier: true,
        items: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
            material: true,
            materialType: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    db.supplier.findMany({
      include: {
        purchaseOrders: {
          select: { id: true, totalAmount: true },
        },
      },
      orderBy: { name: 'asc' },
    }),
    db.productVariant.findMany({
      include: {
        product: true,
      },
      orderBy: { sku: 'asc' },
    }),
    db.materialType.findMany({
      orderBy: { name: 'asc' },
    }),
    db.cheque.findMany({
      where: {
        direction: 'INCOMING',
        status: { in: ['IN_HAND'] },
      },
      include: {
        bankAccount: true,
        customer: true,
      },
      orderBy: { chequeDate: 'asc' },
    }),
  ]);

  const supplierItems = suppliers.map((supplier) => ({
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
  }));

  const initialOrders = orders.map((order) => ({
    id: order.id,
    poNumber: order.poNumber,
    status: order.status,
    totalAmount: order.totalAmount,
    expectedDate: order.expectedDate?.toISOString() ?? null,
    receivedDate: order.receivedDate?.toISOString() ?? null,
    notes: order.notes,
    supplier: { id: order.supplier.id, name: order.supplier.name },
    items: order.items.map((item) => ({
      id: item.id,
      itemType: item.itemType,
      variantId: item.variantId,
      materialTypeId: item.materialTypeId,
      materialId: item.materialId,
      orderedQty: item.orderedQty,
      receivedQty: item.receivedQty,
      unitCost: item.unitCost,
      totalCost: item.totalCost,
      variant: item.variant
        ? {
            sku: item.variant.sku,
            color: item.variant.color,
            size: item.variant.size,
            product: { name: item.variant.product.name },
          }
        : null,
      material: item.material
        ? {
            code: item.material.code,
            name: item.material.name,
            unit: item.material.unit,
          }
        : null,
      materialType: item.materialType
        ? {
            code: item.materialType.code,
            name: item.materialType.name,
            defaultUnit: item.materialType.defaultUnit,
          }
        : null,
    })),
  }));

  const variantOptions = variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    color: variant.color,
    size: variant.size,
    costPrice: variant.costPrice,
    product: { name: variant.product.name },
  }));

  const materialTypeOptions = materialTypes.map((type) => ({
    id: type.id,
    code: type.code,
    name: type.name,
  }));

  return (
    <PurchaseOrdersClientPage
      initialOrders={initialOrders}
      suppliers={supplierItems}
      variants={variantOptions}
      materialTypes={materialTypeOptions}
      registerCheques={registerCheques.map((c) => ({
        id: c.id,
        chequeNumber: c.chequeNumber,
        bankName: c.bankName,
        amount: c.amount,
        chequeDate: c.chequeDate.toISOString(),
        status: c.status,
        customerLabel:
          c.customer?.businessName || c.customer?.name || null,
        bankAccountLabel: c.bankAccount?.label || null,
      }))}
    />
  );
}
