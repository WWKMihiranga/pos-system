import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { uniqueSlug } from '@/lib/slugify';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { name, description, icon } = body;

    const existing = await db.category.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Category not found' }, { status: 404 });
    }

    if (!name?.trim()) {
      return NextResponse.json({ success: false, error: 'Category name is required' }, { status: 400 });
    }

    const trimmedName = name.trim();
    let slug = existing.slug;
    if (trimmedName !== existing.name) {
      slug = await uniqueSlug(trimmedName, async (candidate) => {
        const match = await db.category.findUnique({ where: { slug: candidate } });
        return Boolean(match && match.id !== id);
      });
    }

    const category = await db.category.update({
      where: { id },
      data: {
        name: trimmedName,
        slug,
        description: description !== undefined ? (description?.trim() || null) : undefined,
        icon: icon !== undefined ? (icon?.trim() || null) : undefined,
      },
    });

    return NextResponse.json({ success: true, category });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return NextResponse.json(
        { success: false, error: 'A category with this name already exists' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update category' },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;

    const category = await db.category.findUnique({ where: { id } });
    if (!category) {
      return NextResponse.json({ success: false, error: 'Category not found' }, { status: 404 });
    }

    const productCount = await db.product.count({ where: { categoryId: id } });
    if (productCount > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete — ${productCount} product(s) use this category. Reassign or delete them first.`,
        },
        { status: 400 }
      );
    }

    await db.category.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete category' },
      { status: 500 }
    );
  }
}
