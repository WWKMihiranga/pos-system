import type { Prisma } from '@prisma/client';
import { weightedAverageCost } from '@/lib/weighted-cost';

type DbClient = Prisma.TransactionClient | Pick<typeof import('@/lib/db').db, 'material' | 'materialType'>;

/** One stock bucket per material type (code = type code). Used when POs order by type, not SKU. */
export async function ensureMaterialForType(db: DbClient, materialTypeId: string) {
  const type = await db.materialType.findUnique({ where: { id: materialTypeId } });
  if (!type) {
    throw new Error(`Material type not found: ${materialTypeId}`);
  }

  let material = await db.material.findUnique({ where: { code: type.code } });
  if (!material) {
    material = await db.material.findFirst({ where: { category: type.code } });
  }
  if (!material) {
    material = await db.material.create({
      data: {
        code: type.code,
        name: type.name,
        category: type.code,
        unit: type.defaultUnit,
      },
    });
  }

  return material;
}

export async function receiveStockForMaterialType(
  db: DbClient,
  materialTypeId: string,
  receiveQty: number,
  unitCost: number,
  supplierName?: string | null
) {
  const material = await ensureMaterialForType(db, materialTypeId);
  const supplier =
    typeof supplierName === 'string' && supplierName.trim() ? supplierName.trim() : undefined;
  await db.material.update({
    where: { id: material.id },
    data: {
      stockQuantity: { increment: receiveQty },
      unitCost: weightedAverageCost(material.stockQuantity, material.unitCost, receiveQty, unitCost),
      ...(supplier ? { supplierName: supplier } : {}),
    },
  });
  return material;
}
