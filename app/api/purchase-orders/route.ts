import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { nextSequenceNumber, withUniqueRetry, yearPrefix } from '@/lib/doc-numbers';
import { normalizePurchaseQty } from '@/lib/purchase-qty';

const PO_ITEM_INCLUDE = {
  variant: {
    include: {
      product: true,
    },
  },
  material: true,
  materialType: true,
} as const;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();

    const where = search
      ? {
          OR: [
            { poNumber: { contains: search, mode: 'insensitive' as const } },
            { notes: { contains: search, mode: 'insensitive' as const } },
            { supplier: { name: { contains: search, mode: 'insensitive' as const } } },
          ],
        }
      : undefined;

    const orders = await db.purchaseOrder.findMany({
      where,
      include: {
        supplier: true,
        items: {
          include: PO_ITEM_INCLUDE,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, orders });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch purchase orders' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { supplierId, expectedDate, notes, items } = body;

    if (!supplierId) {
      return NextResponse.json({ success: false, error: 'Supplier is required' }, { status: 400 });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'At least one line item is required' },
        { status: 400 }
      );
    }

    const supplier = await db.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) {
      return NextResponse.json({ success: false, error: 'Supplier not found' }, { status: 404 });
    }

    const lineItems: Prisma.PurchaseOrderItemUncheckedCreateWithoutPurchaseOrderInput[] = [];
    let totalAmount = 0;

    for (const item of items) {
      const itemType = item.itemType === 'MATERIAL' ? 'MATERIAL' : 'PRODUCT';
      let orderedQty = parseFloat(item.orderedQty);
      const unitCost = parseFloat(item.unitCost);
      orderedQty = normalizePurchaseQty(orderedQty, itemType);

      if (orderedQty <= 0) {
        return NextResponse.json(
          { success: false, error: 'Each line item needs a quantity of at least 1' },
          { status: 400 }
        );
      }

      if (Number.isNaN(unitCost) || unitCost < 0) {
        return NextResponse.json(
          { success: false, error: 'Each line item needs a valid unit cost' },
          { status: 400 }
        );
      }

      const totalCost = orderedQty * unitCost;
      totalAmount += totalCost;

      if (itemType === 'MATERIAL') {
        const materialTypeId = item.materialTypeId ? String(item.materialTypeId) : '';
        const materialId = item.materialId ? String(item.materialId) : '';

        if (materialTypeId) {
          const materialType = await db.materialType.findUnique({ where: { id: materialTypeId } });
          if (!materialType) {
            return NextResponse.json(
              { success: false, error: `Material type not found: ${materialTypeId}` },
              { status: 404 }
            );
          }

          lineItems.push({
            itemType: 'MATERIAL',
            materialTypeId: materialType.id,
            orderedQty,
            receivedQty: 0,
            unitCost,
            totalCost,
          });
        } else if (materialId) {
          const material = await db.material.findUnique({ where: { id: materialId } });
          if (!material) {
            return NextResponse.json(
              { success: false, error: `Material not found: ${materialId}` },
              { status: 404 }
            );
          }

          lineItems.push({
            itemType: 'MATERIAL',
            materialId: material.id,
            orderedQty,
            receivedQty: 0,
            unitCost,
            totalCost,
          });
        } else {
          return NextResponse.json(
            { success: false, error: 'Material lines require a material type' },
            { status: 400 }
          );
        }
      } else {
        const variant = await db.productVariant.findUnique({
          where: { id: item.variantId },
          include: { product: true },
        });

        if (!variant) {
          return NextResponse.json(
            { success: false, error: `Product variant not found: ${item.variantId}` },
            { status: 404 }
          );
        }

        lineItems.push({
          itemType: 'PRODUCT',
          variantId: variant.id,
          orderedQty,
          receivedQty: 0,
          unitCost,
          totalCost,
        });
      }
    }

    const order = await withUniqueRetry('poNumber', async () => {
      const prefix = yearPrefix('PO');
      const existingNumbers = await db.purchaseOrder.findMany({
        where: { poNumber: { startsWith: prefix } },
        select: { poNumber: true },
      });
      const poNumber = nextSequenceNumber(prefix, existingNumbers.map((r) => r.poNumber), 4);
      return db.purchaseOrder.create({
      data: {
        poNumber,
        supplierId,
        status: 'ORDERED',
        totalAmount,
        notes: notes?.trim() || null,
        expectedDate: expectedDate ? new Date(expectedDate) : null,
        items: {
          create: lineItems,
        },
      },
      include: {
        supplier: true,
        items: {
          include: PO_ITEM_INCLUDE,
        },
      },
    });
    });

    return NextResponse.json({ success: true, order }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create purchase order' },
      { status: 500 }
    );
  }
}
