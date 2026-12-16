import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { uniqueSlug } from '@/lib/slugify';
import { parseVariantCatalogPrice, parseVariantWholesalePrice } from '@/lib/variant-catalog-price';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();
    const categoryId = searchParams.get('categoryId')?.trim();

    const where: any = {};
    if (categoryId && categoryId !== 'ALL') {
      where.categoryId = categoryId;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' as const } },
        { description: { contains: search, mode: 'insensitive' as const } },
        { brand: { name: { contains: search, mode: 'insensitive' as const } } },
        { category: { name: { contains: search, mode: 'insensitive' as const } } },
        { variants: { some: { sku: { contains: search, mode: 'insensitive' as const } } } },
        { variants: { some: { barcode: { contains: search, mode: 'insensitive' as const } } } },
      ];
    }

    const products = await db.product.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      include: {
        brand: true,
        category: true,
        variants: {
          orderBy: { sku: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ success: true, products });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch products' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      name,
      categoryId,
      brandId,
      description,
      sourceType,
      variant,
    } = body;

    if (!name?.trim()) {
      return NextResponse.json({ success: false, error: 'Product name is required' }, { status: 400 });
    }
    if (!categoryId) {
      return NextResponse.json({ success: false, error: 'Category is required' }, { status: 400 });
    }
    if (!brandId) {
      return NextResponse.json({ success: false, error: 'Brand is required' }, { status: 400 });
    }
    if (!variant?.sku?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Initial variant SKU is required' },
        { status: 400 }
      );
    }
    if (!variant?.color?.trim() || !variant?.size?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Initial variant color and size are required' },
        { status: 400 }
      );
    }

    const category = await db.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      return NextResponse.json({ success: false, error: 'Invalid category' }, { status: 400 });
    }

    const brand = await db.brand.findUnique({ where: { id: brandId } });
    if (!brand) {
      return NextResponse.json({ success: false, error: 'Invalid brand' }, { status: 400 });
    }

    const slug = await uniqueSlug(name, async (candidate) => {
      const existing = await db.product.findUnique({ where: { slug: candidate } });
      return Boolean(existing);
    });

    const retailPrice = parseVariantCatalogPrice(variant as Record<string, unknown>);
    const productSourceType = sourceType === 'PURCHASED' ? 'PURCHASED' : 'MANUFACTURED';
    const wholesalePrice =
      productSourceType === 'MANUFACTURED'
        ? parseVariantWholesalePrice(variant.wholesalePrice, retailPrice)
        : retailPrice;
    const costPrice = 0;
    const sku = variant.sku.trim().toUpperCase();
    const barcode =
      variant.barcode?.trim() ||
      `${sku.replace(/[^A-Z0-9]/g, '')}${Date.now().toString().slice(-8)}`;

    const variantImageUrl =
      typeof variant.imageUrl === 'string' && variant.imageUrl.trim()
        ? variant.imageUrl.trim()
        : null;

    const created = await db.product.create({
      data: {
        name: name.trim(),
        slug,
        description: description?.trim() || null,
        categoryId,
        brandId,
        basePrice: retailPrice,
        wholesaleBasePrice: productSourceType === 'MANUFACTURED' ? wholesalePrice : 0,
        imageUrl: null,
        sourceType: productSourceType,
        variants: {
          create: {
            sku,
            barcode,
            color: variant.color.trim(),
            size: variant.size.trim(),
            retailPrice,
            wholesalePrice,
            costPrice,
            imageUrl: variantImageUrl,
            stockQuantity: 0,
            centralStock: 0,
            retailStock: 0,
            wholesaleStock: 0,
            reorderPoint: parseInt(variant.reorderPoint, 10) || 5,
          },
        },
      },
      include: {
        brand: true,
        category: true,
        variants: {
          orderBy: { sku: 'asc' },
        },
      },
    });

    const firstVariantId = created.variants[0]?.id;
    const product = firstVariantId
      ? await db.product.update({
          where: { id: created.id },
          data: { defaultVariantId: firstVariantId },
          include: {
            brand: true,
            category: true,
            variants: { orderBy: { sku: 'asc' } },
          },
        })
      : created;

    return NextResponse.json({ success: true, product }, { status: 201 });
  } catch (error: any) {
    if (error.code === 'P2002') {
      const field = error.meta?.target?.[0];
      const message =
        field === 'sku'
          ? 'A variant with this SKU already exists'
          : field === 'barcode'
          ? 'A variant with this barcode already exists'
          : field === 'slug'
          ? 'A product with this slug already exists'
          : 'Duplicate value — SKU or barcode may already exist';
      return NextResponse.json({ success: false, error: message }, { status: 409 });
    }

    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create product' },
      { status: 500 }
    );
  }
}
