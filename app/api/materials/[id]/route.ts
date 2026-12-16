import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const { name, category, unit, stockQuantity, reorderPoint, unitCost, supplierName, notes } = body;

    const dataToUpdate: any = {};
    if (name !== undefined) dataToUpdate.name = name.trim();
    if (category !== undefined) {
      const categoryCode = String(category).trim().toUpperCase();
      if (!categoryCode) {
        return NextResponse.json(
          { success: false, error: 'Material type is required' },
          { status: 400 }
        );
      }
      const materialType = await db.materialType.findUnique({
        where: { code: categoryCode },
      });
      if (!materialType) {
        return NextResponse.json(
          { success: false, error: 'Invalid material type' },
          { status: 400 }
        );
      }
      dataToUpdate.category = categoryCode;
    }
    if (unit !== undefined) dataToUpdate.unit = unit;
    if (stockQuantity !== undefined) dataToUpdate.stockQuantity = parseFloat(stockQuantity);
    if (reorderPoint !== undefined) dataToUpdate.reorderPoint = parseFloat(reorderPoint);
    if (unitCost !== undefined) dataToUpdate.unitCost = parseFloat(unitCost);
    if (supplierName !== undefined) {
      dataToUpdate.supplierName =
        typeof supplierName === 'string' && supplierName.trim() ? supplierName.trim() : null;
    }
    if (notes !== undefined) dataToUpdate.notes = notes;

    const material = await db.material.update({
      where: { id },
      data: dataToUpdate,
    });

    return NextResponse.json({ success: true, material });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update material' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const material = await db.material.findUnique({ where: { id } });
    if (!material) {
      return NextResponse.json({ success: false, error: 'Material not found' }, { status: 404 });
    }

    const [productionUses, purchaseUses, recipeUses] = await Promise.all([
      db.productionLineItem.count({ where: { materialId: id } }),
      db.purchaseOrderItem.count({ where: { materialId: id } }),
      db.materialRecipeItem.count({ where: { materialId: id } }),
    ]);

    if (productionUses > 0 || purchaseUses > 0 || recipeUses > 0) {
      const parts: string[] = [];
      if (productionUses > 0) parts.push(`${productionUses} production line(s)`);
      if (purchaseUses > 0) parts.push(`${purchaseUses} purchase order line(s)`);
      if (recipeUses > 0) parts.push(`${recipeUses} recipe(s)`);
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete — this material is referenced on ${parts.join(' and ')}.`,
        },
        { status: 400 }
      );
    }

    await db.material.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete material' },
      { status: 500 }
    );
  }
}
