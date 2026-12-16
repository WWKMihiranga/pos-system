import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { name, description, logo } = body;

    const existing = await db.brand.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Brand not found' }, { status: 404 });
    }

    if (!name?.trim()) {
      return NextResponse.json({ success: false, error: 'Brand name is required' }, { status: 400 });
    }

    const brand = await db.brand.update({
      where: { id },
      data: {
        name: name.trim(),
        description: description !== undefined ? (description?.trim() || null) : undefined,
        logo: logo !== undefined ? (logo?.trim() || null) : undefined,
      },
    });

    return NextResponse.json({ success: true, brand });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return NextResponse.json(
        { success: false, error: 'A brand with this name already exists' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update brand' },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;

    const brand = await db.brand.findUnique({ where: { id } });
    if (!brand) {
      return NextResponse.json({ success: false, error: 'Brand not found' }, { status: 404 });
    }

    const productCount = await db.product.count({ where: { brandId: id } });
    if (productCount > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete — ${productCount} product(s) use this brand. Reassign or delete them first.`,
        },
        { status: 400 }
      );
    }

    await db.brand.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete brand' },
      { status: 500 }
    );
  }
}
