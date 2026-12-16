import { db } from '@/lib/db';

type MaterialLineItem = {
  id: string;
  materialId: string;
  quantityRequired: number;
  unitCost: number;
};

type StockTx = Pick<typeof db, 'material' | 'productionLineItem'>;

/** Deduct BOM quantities for the whole run (not per finished unit). */
export async function issueProductionLineMaterialsInTx(
  tx: StockTx,
  items: MaterialLineItem[]
) {
  for (const item of items) {
    const qty = Math.max(0, item.quantityRequired);
    if (qty <= 0) continue;

    const material = await tx.material.findUnique({ where: { id: item.materialId } });
    if (!material) {
      throw new Error('A material on this production line no longer exists');
    }
    if (material.stockQuantity < qty - 1e-6) {
      throw new Error(
        `Insufficient ${material.name} stock. Need ${qty} ${material.unit}, have ${material.stockQuantity}`
      );
    }

    // Only deduct if the stock is still there (another run may have used it meanwhile).
    const issued = await tx.material.updateMany({
      where: { id: item.materialId, stockQuantity: { gte: qty - 1e-6 } },
      data: { stockQuantity: { decrement: qty } },
    });
    if (issued.count !== 1) {
      const fresh = await tx.material.findUnique({ where: { id: item.materialId } });
      throw new Error(
        `Insufficient ${material.name} stock. Need ${qty} ${material.unit}, have ${fresh?.stockQuantity ?? 0}`
      );
    }

    await tx.productionLineItem.update({
      where: { id: item.id },
      data: { totalCost: qty * item.unitCost },
    });
  }
}

/** Return BOM stock when a run is cancelled or moved back to planned. */
export async function restoreProductionLineMaterialsInTx(
  tx: StockTx,
  items: MaterialLineItem[]
) {
  for (const item of items) {
    const qty = Math.max(0, item.quantityRequired);
    if (qty <= 0) continue;

    await tx.material.update({
      where: { id: item.materialId },
      data: { stockQuantity: { increment: qty } },
    });

    await tx.productionLineItem.update({
      where: { id: item.id },
      data: { totalCost: 0 },
    });
  }
}

export function sumProductionLineMaterialCost(items: { totalCost: number }[]): number {
  return items.reduce((sum, item) => sum + (item.totalCost || 0), 0);
}
