import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { resolveMaterialSupplierNames } from '@/lib/material-supplier-display';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();
    const category = searchParams.get('category')?.trim();
    const kind = searchParams.get('kind')?.trim().toUpperCase();

    const where: any = {};
    if (search) {
      where.OR = [
        { code: { contains: search, mode: 'insensitive' as const } },
        { name: { contains: search, mode: 'insensitive' as const } },
        { category: { contains: search, mode: 'insensitive' as const } },
        { supplierName: { contains: search, mode: 'insensitive' as const } },
        { notes: { contains: search, mode: 'insensitive' as const } },
      ];
    }
    if (kind === 'FINISHED') {
      where.category = 'FINISHED';
    } else if (category && category !== 'ALL') {
      where.category = category;
    } else if (kind === 'RAW') {
      where.category = { not: 'FINISHED' };
    }

    const [materials, poMaterialItems] = await Promise.all([
      db.material.findMany({
        where: Object.keys(where).length > 0 ? where : undefined,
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
    ]);

    const supplierByMaterialId = resolveMaterialSupplierNames(materials, poMaterialItems);
    const materialsForClient = materials.map((m) => {
      const fromPo = supplierByMaterialId.get(m.id);
      if (!fromPo) return m;
      return { ...m, supplierName: m.supplierName?.trim() ? m.supplierName : fromPo };
    });

    return NextResponse.json({ success: true, materials: materialsForClient });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch materials' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { code, name, category, unit, stockQuantity, reorderPoint, unitCost, supplierName, notes } = body;

    if (!code || !name) {
      return NextResponse.json(
        { success: false, error: 'Material code and name are required' },
        { status: 400 }
      );
    }

    const categoryCode = typeof category === 'string' ? category.trim().toUpperCase() : '';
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
        { success: false, error: 'Invalid material type — add it under Material Types first' },
        { status: 400 }
      );
    }

    const material = await db.material.create({
      data: {
        code: code.toUpperCase().trim(),
        name: name.trim(),
        category: categoryCode,
        unit: unit || 'PCS',
        stockQuantity: parseFloat(stockQuantity) || 0,
        reorderPoint: parseFloat(reorderPoint) || 10,
        unitCost: parseFloat(unitCost) || 0,
        supplierName: supplierName ? supplierName.trim() : null,
        notes: notes ? notes.trim() : null,
      },
    });

    return NextResponse.json({ success: true, material }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create material' },
      { status: 500 }
    );
  }
}
