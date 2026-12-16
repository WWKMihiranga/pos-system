import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { nextSequenceNumber, withUniqueRetry, yearPrefix } from '@/lib/doc-numbers';

export async function GET() {
  try {
    const productionLines = await db.productionLine.findMany({
      include: {
        targetVariant: {
          include: {
            product: true,
          },
        },
        items: {
          include: {
            material: true,
          },
        },
        outputs: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, productionLines });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch production lines' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      name,
      targetProductId,
      targetVariantId,
      laborOverheadCost,
      notes,
      items,
      outputs,
    } = body;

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

    const computedOutputs = outputs.map((out: any) => ({
      variantId: out.variantId,
      plannedQuantity: 0,
      completedQuantity: 0,
    }));

    const outputVariantIds = computedOutputs.map((o) => o.variantId).filter(Boolean);
    const outputVariants = await db.productVariant.findMany({
      where: { id: { in: outputVariantIds } },
      include: { product: true },
    });

    const purchased = outputVariants.filter(
      (v) => (v.product as { sourceType?: string }).sourceType === 'PURCHASED'
    );
    if (purchased.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'Only manufactured products can be production outputs. Purchased products receive stock via Product Inventory.',
        },
        { status: 400 }
      );
    }

    const materialIds = items.map((i: any) => i.materialId);
    const dbMaterials = await db.material.findMany({
      where: { id: { in: materialIds } },
    });

    const computedItems = items.map((item: any) => {
      const mat = dbMaterials.find((m) => m.id === item.materialId);
      const unitCost = mat ? mat.unitCost : 0;
      const qtyPerUnit = parseFloat(item.quantityRequired) || 0;

      return {
        materialId: item.materialId,
        quantityRequired: qtyPerUnit,
        unitCost,
        totalCost: 0,
      };
    });

    const overhead = parseFloat(laborOverheadCost) || 0;
    const mainTargetVariantId = targetVariantId || computedOutputs[0].variantId;

    const productionLine = await withUniqueRetry('lineCode', async () => {
      const prefix = yearPrefix('PL');
      const existingNumbers = await db.productionLine.findMany({
        where: { lineCode: { startsWith: prefix } },
        select: { lineCode: true },
      });
      const lineCode = nextSequenceNumber(prefix, existingNumbers.map((r) => r.lineCode), 3);
      return db.productionLine.create({
      data: {
        lineCode,
        name: name.trim(),
        targetProductId: targetProductId || null,
        targetVariantId: mainTargetVariantId,
        plannedQuantity: 0,
        completedQuantity: 0,
        status: 'PLANNED',
        laborOverheadCost: overhead,
        totalMaterialCost: 0,
        totalProductionCost: 0,
        unitMaterialCost: 0,
        unitProductionCost: 0,
        notes: notes ? notes.trim() : null,
        items: { create: computedItems },
        outputs: { create: computedOutputs },
      },
      include: {
        targetVariant: { include: { product: true } },
        items: { include: { material: true } },
        outputs: { include: { variant: { include: { product: true } } } },
      },
    });
    });

    return NextResponse.json({ success: true, productionLine }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create production line' },
      { status: 500 }
    );
  }
}
