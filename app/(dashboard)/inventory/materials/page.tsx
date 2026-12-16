import React from 'react';
import { db } from '@/lib/db';
import { materialRecipeInclude } from '@/lib/material-recipe-query';
import { resolveMaterialSupplierNames } from '@/lib/material-supplier-display';
import { MaterialClientPage } from './MaterialClientPage';

export const revalidate = 0;

export default async function MaterialsPage() {
  const [materials, materialTypes, poMaterialItems, recipes] = await Promise.all([
    db.material.findMany({
      orderBy: { code: 'asc' },
    }),
    db.materialType.findMany({
      orderBy: { code: 'asc' },
    }),
    db.purchaseOrderItem.findMany({
      where: { itemType: 'MATERIAL' },
      include: {
        purchaseOrder: {
          select: {
            createdAt: true,
            receivedDate: true,
            supplier: { select: { name: true } },
          },
        },
        materialType: { select: { code: true } },
      },
    }),
    db.materialRecipe.findMany({
      include: materialRecipeInclude,
      orderBy: { code: 'asc' },
    }),
  ]);

  const supplierByMaterialId = resolveMaterialSupplierNames(materials, poMaterialItems);
  const materialsForClient = materials.map((m) => {
    const fromPo = supplierByMaterialId.get(m.id);
    if (!fromPo) return m;
    return { ...m, supplierName: m.supplierName?.trim() ? m.supplierName : fromPo };
  });

  return (
    <MaterialClientPage
      initialMaterials={materialsForClient as any}
      initialMaterialTypes={materialTypes as any}
      initialRecipes={recipes as any}
    />
  );
}
