import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

function cleanTypeCode(value: string) {
  return value.toUpperCase().trim().replace(/\s+/g, '_');
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { code, name, description, defaultUnit } = body;

    const existing = await db.materialType.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Material type not found' }, { status: 404 });
    }

    if (!name?.trim()) {
      return NextResponse.json({ success: false, error: 'Type name is required' }, { status: 400 });
    }

    const nextCode = code ? cleanTypeCode(code) : existing.code;
    if (!nextCode) {
      return NextResponse.json({ success: false, error: 'Type code is required' }, { status: 400 });
    }

    if (nextCode !== existing.code) {
      const conflict = await db.materialType.findUnique({ where: { code: nextCode } });
      if (conflict && conflict.id !== id) {
        return NextResponse.json(
          { success: false, error: `Type code ${nextCode} is already in use` },
          { status: 400 }
        );
      }
      await db.material.updateMany({
        where: { category: existing.code },
        data: { category: nextCode },
      });
    }

    const materialType = await db.materialType.update({
      where: { id },
      data: {
        code: nextCode,
        name: name.trim(),
        description: description ? String(description).trim() : null,
        defaultUnit: defaultUnit || existing.defaultUnit,
      },
    });

    return NextResponse.json({ success: true, materialType });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update material type' },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;

    const materialType = await db.materialType.findUnique({ where: { id } });
    if (!materialType) {
      return NextResponse.json({ success: false, error: 'Material type not found' }, { status: 404 });
    }

    const materialsUsingType = await db.material.count({
      where: { category: materialType.code },
    });
    if (materialsUsingType > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete — ${materialsUsingType} material(s) still use type ${materialType.code}. Reassign or delete them first.`,
        },
        { status: 400 }
      );
    }

    await db.materialType.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete material type' },
      { status: 500 }
    );
  }
}
