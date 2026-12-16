import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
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

type LineItemInput = {
  itemType?: string;
  variantId?: string;
  materialTypeId?: string;
  materialId?: string;
  orderedQty: unknown;
  unitCost: unknown;
};

async function buildLineItemsFromRequest(items: LineItemInput[]) {
  const lineItems = [];
  let totalAmount = 0;

  for (const item of items) {
    const itemType = item.itemType === 'MATERIAL' ? 'MATERIAL' : 'PRODUCT';
    const orderedQty = normalizePurchaseQty(parseFloat(String(item.orderedQty)), itemType);
    const unitCost = parseFloat(String(item.unitCost));

    if (Number.isNaN(orderedQty) || orderedQty <= 0) {
      return { error: 'Each line item needs a quantity of at least 1' as const };
    }

    if (Number.isNaN(unitCost) || unitCost < 0) {
      return { error: 'Each line item needs a valid unit cost' as const };
    }

    const totalCost = orderedQty * unitCost;
    totalAmount += totalCost;

    if (itemType === 'MATERIAL') {
      const materialTypeId = item.materialTypeId ? String(item.materialTypeId) : '';
      const materialId = item.materialId ? String(item.materialId) : '';

      if (materialTypeId) {
        const materialType = await db.materialType.findUnique({ where: { id: materialTypeId } });
        if (!materialType) {
          return { error: `Material type not found: ${materialTypeId}` as const };
        }

        lineItems.push({
          itemType: 'MATERIAL' as const,
          materialTypeId: materialType.id,
          orderedQty,
          receivedQty: 0,
          unitCost,
          totalCost,
        });
      } else if (materialId) {
        const material = await db.material.findUnique({ where: { id: materialId } });
        if (!material) {
          return { error: `Material not found: ${materialId}` as const };
        }

        lineItems.push({
          itemType: 'MATERIAL' as const,
          materialId: material.id,
          orderedQty,
          receivedQty: 0,
          unitCost,
          totalCost,
        });
      } else {
        return { error: 'Material lines require a material type' as const };
      }
    } else {
      const variant = await db.productVariant.findUnique({
        where: { id: item.variantId },
        include: { product: true },
      });

      if (!variant) {
        return { error: `Product variant not found: ${item.variantId}` as const };
      }

      lineItems.push({
        itemType: 'PRODUCT' as const,
        variantId: variant.id,
        orderedQty,
        receivedQty: 0,
        unitCost,
        totalCost,
      });
    }
  }

  return { lineItems, totalAmount };
}

function poIsEditable(order: {
  status: string;
  items: { receivedQty: number }[];
  payments: { id: string }[];
}) {
  if (order.status === 'RECEIVED') {
    return { ok: false as const, error: 'Received purchase orders cannot be changed' };
  }
  if (order.items.some((i) => i.receivedQty > 0)) {
    return { ok: false as const, error: 'Cannot edit or delete a PO after stock has been received' };
  }
  if (order.payments.length > 0) {
    return { ok: false as const, error: 'Cannot edit or delete a PO that has supplier payments recorded' };
  }
  return { ok: true as const };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { supplierId, expectedDate, notes, items } = body;

    const existing = await db.purchaseOrder.findUnique({
      where: { id },
      include: { items: true, payments: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: 'Purchase order not found' }, { status: 404 });
    }

    const editable = poIsEditable(existing);
    if (!editable.ok) {
      return NextResponse.json({ success: false, error: editable.error }, { status: 400 });
    }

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

    const built = await buildLineItemsFromRequest(items);
    if ('error' in built) {
      return NextResponse.json({ success: false, error: built.error }, { status: 400 });
    }

    const order = await db.$transaction(async (tx) => {
      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
      return tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierId,
          totalAmount: built.totalAmount,
          notes: notes?.trim() || null,
          expectedDate: expectedDate ? new Date(expectedDate) : null,
          items: {
            create: built.lineItems,
          },
        },
        include: {
          supplier: true,
          items: { include: PO_ITEM_INCLUDE },
        },
      });
    });

    return NextResponse.json({ success: true, order });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update purchase order';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.purchaseOrder.findUnique({
      where: { id },
      include: { items: true, payments: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: 'Purchase order not found' }, { status: 404 });
    }

    const editable = poIsEditable(existing);
    if (!editable.ok) {
      return NextResponse.json({ success: false, error: editable.error }, { status: 400 });
    }

    await db.purchaseOrder.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete purchase order';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
