import { db } from '@/lib/db';

export type LowStockScope = 'ALL' | 'RETAIL' | 'WHOLESALE';

/** Count variant pool lines (and optionally materials) at or below reorder point. */
export async function countLowStockAlerts(scope: LowStockScope = 'ALL'): Promise<number> {
  const variants = await db.productVariant.findMany({
    select: {
      reorderPoint: true,
      centralStock: true,
      retailStock: true,
      wholesaleStock: true,
    },
  });

  let count = 0;

  for (const v of variants) {
    const pools: Array<{ qty: number; include: boolean }> = [
      { qty: v.centralStock, include: scope === 'ALL' },
      { qty: v.retailStock, include: scope === 'ALL' || scope === 'RETAIL' },
      { qty: v.wholesaleStock, include: scope === 'ALL' || scope === 'WHOLESALE' },
    ];

    for (const p of pools) {
      if (!p.include) continue;
      if (p.qty > 0 && p.qty <= v.reorderPoint) {
        count += 1;
      }
    }
  }

  if (scope === 'ALL') {
    const materials = await db.material.findMany({
      select: { stockQuantity: true, reorderPoint: true },
    });
    for (const m of materials) {
      if (m.stockQuantity <= m.reorderPoint) {
        count += 1;
      }
    }
  }

  return count;
}
