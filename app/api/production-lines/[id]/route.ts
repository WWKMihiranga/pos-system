import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  issueProductionLineMaterialsInTx,
  restoreProductionLineMaterialsInTx,
} from '@/lib/production-line-stock';

const ACTIVE_STATUSES = ['PLANNED', 'IN_PRODUCTION'];

const LINE_INCLUDE = {
  targetVariant: { include: { product: true } },
  items: { include: { material: true } },
  outputs: { include: { variant: { include: { product: true } } } },
} as const;

function assertPlannedOnly(status: string, action: string) {
  if (status !== 'PLANNED') {
    return `${action} is only allowed while the line is Planned (not in production, completed, or cancelled).`;
  }
  return null;
}

async function buildLineItemsFromBody(items: unknown[]) {
  const materialIds = items.map((i: any) => i.materialId);
  const dbMaterials = await db.material.findMany({
    where: { id: { in: materialIds } },
  });

  return items.map((item: any) => {
    const mat = dbMaterials.find((m) => m.id === item.materialId);
    const unitCost = mat ? mat.unitCost : 0;
    const qty = Math.max(0, parseFloat(item.quantityRequired) || 0);

    return {
      materialId: item.materialId,
      quantityRequired: qty,
      unitCost,
      totalCost: 0,
    };
  });
}

async function validateOutputVariants(outputs: { variantId: string }[]) {
  const outputVariantIds = outputs.map((o) => o.variantId).filter(Boolean);
  const outputVariants = await db.productVariant.findMany({
    where: { id: { in: outputVariantIds } },
    include: { product: true },
  });

  const purchased = outputVariants.filter(
    (v) => (v.product as { sourceType?: string }).sourceType === 'PURCHASED'
  );
  if (purchased.length > 0) {
    return {
      ok: false as const,
      error:
        'Only manufactured products can be production outputs. Purchased products receive stock via Product Inventory.',
    };
  }

  if (outputVariants.length !== outputVariantIds.length) {
    return { ok: false as const, error: 'One or more output variants were not found' };
  }

  return { ok: true as const };
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, targetProductId, targetVariantId, laborOverheadCost, notes, items, outputs } =
      body;

    const existing = await db.productionLine.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Production line not found' }, { status: 404 });
    }

    const plannedError = assertPlannedOnly(existing.status, 'Edit');
    if (plannedError) {
      return NextResponse.json({ success: false, error: plannedError }, { status: 400 });
    }

    if (!name?.trim() || !items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Production line name and bill of materials are required' },
        { status: 400 }
      );
    }

    if (!outputs || !Array.isArray(outputs) || outputs.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Select at least one output product variant' },
        { status: 400 }
      );
    }

    for (const item of items) {
      const qty = parseFloat(item.quantityRequired) || 0;
      if (qty <= 0) {
        return NextResponse.json(
          { success: false, error: 'Each material line needs a quantity greater than 0 for this run' },
          { status: 400 }
        );
      }
    }

    const outputCheck = await validateOutputVariants(outputs);
    if (!outputCheck.ok) {
      return NextResponse.json({ success: false, error: outputCheck.error }, { status: 400 });
    }

    const computedItems = await buildLineItemsFromBody(items);
    const computedOutputs = outputs.map((out: any) => ({
      variantId: out.variantId,
      plannedQuantity: 0,
      completedQuantity: 0,
    }));
    const mainTargetVariantId = targetVariantId || computedOutputs[0].variantId;
    const overhead = parseFloat(laborOverheadCost) || 0;

    const productionLine = await db.$transaction(async (tx) => {
      await tx.productionLineItem.deleteMany({ where: { productionLineId: id } });
      await tx.productionLineOutput.deleteMany({ where: { productionLineId: id } });

      return tx.productionLine.update({
        where: { id },
        data: {
          name: name.trim(),
          targetProductId: targetProductId || null,
          targetVariantId: mainTargetVariantId,
          laborOverheadCost: overhead,
          notes: notes ? String(notes).trim() : null,
          totalMaterialCost: 0,
          totalProductionCost: 0,
          unitMaterialCost: 0,
          unitProductionCost: 0,
          items: { create: computedItems },
          outputs: { create: computedOutputs },
        },
        include: LINE_INCLUDE,
      });
    });

    return NextResponse.json({ success: true, productionLine });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update production line';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.productionLine.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Production line not found' }, { status: 404 });
    }

    const plannedError = assertPlannedOnly(existing.status, 'Delete');
    if (plannedError) {
      return NextResponse.json({ success: false, error: plannedError }, { status: 400 });
    }

    await db.productionLine.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete production line';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { status } = body;

    if (!status || !ACTIVE_STATUSES.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Use this endpoint for PLANNED or IN_PRODUCTION only. Complete via the complete action.',
        },
        { status: 400 }
      );
    }

    const productionLine = await db.productionLine.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!productionLine) {
      return NextResponse.json({ success: false, error: 'Production line not found' }, { status: 404 });
    }

    if (productionLine.status === 'COMPLETED') {
      return NextResponse.json({ success: false, error: 'Completed lines cannot be changed' }, { status: 400 });
    }

    if (productionLine.status === 'CANCELLED') {
      return NextResponse.json({ success: false, error: 'Cancelled lines cannot be reactivated' }, { status: 400 });
    }

    if (status === 'PLANNED' && productionLine.status !== 'IN_PRODUCTION') {
      return NextResponse.json({ success: false, error: 'Invalid status transition' }, { status: 400 });
    }

    if (status === 'IN_PRODUCTION' && productionLine.status !== 'PLANNED') {
      return NextResponse.json({ success: false, error: 'Invalid status transition' }, { status: 400 });
    }

    const updatedLine = await db.$transaction(async (tx) => {
      if (status === 'IN_PRODUCTION' && productionLine.status === 'PLANNED') {
        await issueProductionLineMaterialsInTx(tx, productionLine.items);
      }

      if (status === 'PLANNED' && productionLine.status === 'IN_PRODUCTION') {
        await restoreProductionLineMaterialsInTx(tx, productionLine.items);
      }

      return tx.productionLine.update({
        where: { id },
        data: {
          status,
          startedAt:
            status === 'IN_PRODUCTION' ? productionLine.startedAt ?? new Date() : productionLine.startedAt,
        },
        include: LINE_INCLUDE,
      });
    });

    return NextResponse.json({ success: true, productionLine: updatedLine });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update production line';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { status } = body;

    if (status !== 'CANCELLED') {
      return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
    }

    const productionLine = await db.productionLine.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!productionLine) {
      return NextResponse.json({ success: false, error: 'Production line not found' }, { status: 404 });
    }

    if (productionLine.status === 'COMPLETED') {
      return NextResponse.json({ success: false, error: 'Completed lines cannot be cancelled' }, { status: 400 });
    }

    if (productionLine.status === 'CANCELLED') {
      return NextResponse.json({ success: false, error: 'Line is already cancelled' }, { status: 400 });
    }

    const updatedLine = await db.$transaction(async (tx) => {
      if (productionLine.status === 'IN_PRODUCTION') {
        await restoreProductionLineMaterialsInTx(tx, productionLine.items);
      }

      return tx.productionLine.update({
        where: { id },
        data: { status: 'CANCELLED' },
        include: LINE_INCLUDE,
      });
    });

    return NextResponse.json({ success: true, productionLine: updatedLine });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to cancel production line';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
