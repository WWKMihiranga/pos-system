import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { deductMainCashInTx } from '@/lib/cash-drawer-server';
import {
  issueProductionLineMaterialsInTx,
  sumProductionLineMaterialCost,
} from '@/lib/production-line-stock';

interface CompleteOutputPayload {
  outputId?: string;
  variantId?: string;
  completedQuantity: number;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { outputs: outputQuantities } = body as { outputs?: CompleteOutputPayload[] };

    const productionLine = await db.productionLine.findUnique({
      where: { id },
      include: {
        items: { include: { material: true } },
        outputs: { include: { variant: { include: { product: true } } } },
      },
    });

    if (!productionLine) {
      return NextResponse.json({ success: false, error: 'Production line not found' }, { status: 404 });
    }

    if (productionLine.status === 'COMPLETED') {
      return NextResponse.json({ success: false, error: 'Production line is already completed' }, { status: 400 });
    }

    if (productionLine.status === 'CANCELLED') {
      return NextResponse.json({ success: false, error: 'Cancelled lines cannot be completed' }, { status: 400 });
    }

    if (!outputQuantities || !Array.isArray(outputQuantities) || outputQuantities.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Actual output quantities are required to complete the run' },
        { status: 400 }
      );
    }

    const outputsById = new Map(productionLine.outputs.map((out) => [out.id, out]));
    const normalized: { variantId: string; qty: number; outputId?: string }[] = [];

    for (const row of outputQuantities) {
      const qty = parseInt(String(row.completedQuantity), 10);
      if (Number.isNaN(qty) || qty < 0) {
        return NextResponse.json(
          { success: false, error: 'Each output must have a valid completed quantity' },
          { status: 400 }
        );
      }

      if (row.outputId) {
        const existing = outputsById.get(row.outputId);
        if (!existing) {
          return NextResponse.json({ success: false, error: 'Unknown output on this production line' }, { status: 400 });
        }
        normalized.push({ variantId: existing.variantId, qty, outputId: row.outputId });
        continue;
      }

      if (row.variantId) {
        normalized.push({ variantId: row.variantId, qty });
        continue;
      }

      return NextResponse.json(
        { success: false, error: 'Each output row must reference an output or variant' },
        { status: 400 }
      );
    }

    const qtyByVariantId = new Map<string, number>();
    const qtyByOutputId = new Map<string, number>();

    for (const row of normalized) {
      if (row.outputId) {
        qtyByOutputId.set(row.outputId, row.qty);
      }
      qtyByVariantId.set(row.variantId, (qtyByVariantId.get(row.variantId) ?? 0) + row.qty);
    }

    const totalCompleted = [...qtyByVariantId.values()].reduce((sum, qty) => sum + qty, 0);
    if (totalCompleted <= 0) {
      return NextResponse.json(
        { success: false, error: 'Enter at least one finished unit to complete the run' },
        { status: 400 }
      );
    }

    const variantIds = [...qtyByVariantId.keys()];
    const outputVariants = await db.productVariant.findMany({
      where: { id: { in: variantIds } },
      include: { product: true },
    });

    if (outputVariants.length !== variantIds.length) {
      return NextResponse.json({ success: false, error: 'One or more output variants were not found' }, { status: 400 });
    }

    const purchased = outputVariants.filter(
      (v) => (v.product as { sourceType?: string }).sourceType === 'PURCHASED'
    );
    if (purchased.length > 0) {
      return NextResponse.json(
        { success: false, error: 'Only manufactured product variants can be production outputs' },
        { status: 400 }
      );
    }

    if (productionLine.status === 'PLANNED') {
      for (const item of productionLine.items) {
        const material = item.material;
        const qty = item.quantityRequired;
        if (material && material.stockQuantity < qty - 1e-6) {
          return NextResponse.json(
            {
              success: false,
              error: `Insufficient ${material.name} stock. Need ${qty} ${material.unit} for this run, have ${material.stockQuantity}. Set status to In production first or add material stock.`,
            },
            { status: 400 }
          );
        }
      }
    }

    const existingVariantIds = new Set(productionLine.outputs.map((out) => out.variantId));

    await db.$transaction(async (tx) => {
      if (productionLine.status === 'PLANNED') {
        await issueProductionLineMaterialsInTx(tx, productionLine.items);
      }

      const runItems = await tx.productionLineItem.findMany({
        where: { productionLineId: id },
      });
      const runUnitCost =
        (sumProductionLineMaterialCost(runItems) + productionLine.laborOverheadCost) / totalCompleted;

      for (const [variantId, outQty] of qtyByVariantId) {
        if (outQty <= 0) continue;

        // Weighted-average cost so sales and stock valuation carry the real production cost.
        const current = await tx.productVariant.findUniqueOrThrow({ where: { id: variantId } });
        const onHand = Math.max(0, current.stockQuantity);
        const averagedCost =
          (onHand * current.costPrice + outQty * runUnitCost) / (onHand + outQty);

        await tx.productVariant.update({
          where: { id: variantId },
          data: {
            centralStock: { increment: outQty },
            stockQuantity: { increment: outQty },
            costPrice: averagedCost,
          },
        });
      }

      for (const out of productionLine.outputs) {
        const outQty = qtyByOutputId.get(out.id) ?? 0;
        await tx.productionLineOutput.update({
          where: { id: out.id },
          data: { completedQuantity: outQty },
        });
      }

      for (const [variantId, outQty] of qtyByVariantId) {
        if (outQty <= 0 || existingVariantIds.has(variantId)) continue;

        await tx.productionLineOutput.create({
          data: {
            productionLineId: id,
            variantId,
            plannedQuantity: 0,
            completedQuantity: outQty,
          },
        });
      }

      const totalMaterialCost = sumProductionLineMaterialCost(runItems);
      const laborCost = productionLine.laborOverheadCost;
      const totalProductionCost = totalMaterialCost + laborCost;

      if (laborCost > 0) {
        await deductMainCashInTx(
          tx,
          laborCost,
          `Production labor · ${productionLine.lineCode} ${productionLine.name}`
        );
      }

      await tx.productionLine.update({
        where: { id },
        data: {
          status: 'COMPLETED',
          plannedQuantity: totalCompleted,
          completedQuantity: totalCompleted,
          totalMaterialCost,
          totalProductionCost,
          unitMaterialCost: totalCompleted > 0 ? totalMaterialCost / totalCompleted : 0,
          unitProductionCost: totalCompleted > 0 ? totalProductionCost / totalCompleted : 0,
          completedAt: new Date(),
          startedAt: productionLine.startedAt ?? new Date(),
        },
      });
    });

    const updatedLine = await db.productionLine.findUnique({
      where: { id },
      include: {
        targetVariant: { include: { product: true } },
        items: { include: { material: true } },
        outputs: { include: { variant: { include: { product: true } } } },
      },
    });

    return NextResponse.json({ success: true, productionLine: updatedLine });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to complete production line' },
      { status: 500 }
    );
  }
}
