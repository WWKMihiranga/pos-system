import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { uniqueSlug } from '@/lib/slugify';
import { variantCatalogPrice, variantWholesalePrice } from '@/lib/variant-catalog-price';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const {
      name,
      categoryId,
      brandId,
      basePrice,
      wholesaleBasePrice,
      description,
      sourceType,
      imageUrl,
      defaultVariantId,
    } = body;

    const existing = await db.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    const data: Record<string, unknown> = {};

    if (name !== undefined) {
      if (!name?.trim()) {
        return NextResponse.json({ success: false, error: 'Product name is required' }, { status: 400 });
      }
      const trimmedName = name.trim();
      data.name = trimmedName;
      if (trimmedName !== existing.name) {
        data.slug = await uniqueSlug(trimmedName, async (candidate) => {
          const match = await db.product.findUnique({ where: { slug: candidate } });
          return Boolean(match && match.id !== id);
        });
      }
    }

    if (categoryId !== undefined) {
      const category = await db.category.findUnique({ where: { id: categoryId } });
      if (!category) {
        return NextResponse.json({ success: false, error: 'Invalid category' }, { status: 400 });
      }
      data.categoryId = categoryId;
    }

    if (brandId !== undefined) {
      const brand = await db.brand.findUnique({ where: { id: brandId } });
      if (!brand) {
        return NextResponse.json({ success: false, error: 'Invalid brand' }, { status: 400 });
      }
      data.brandId = brandId;
    }

    if (basePrice !== undefined) {
      data.basePrice = parseFloat(basePrice) || 0;
    }

    if (wholesaleBasePrice !== undefined) {
      data.wholesaleBasePrice = parseFloat(wholesaleBasePrice) || 0;
    }

    if (description !== undefined) {
      data.description = description?.trim() || null;
    }

    if (sourceType !== undefined) {
      data.sourceType = sourceType === 'PURCHASED' ? 'PURCHASED' : 'MANUFACTURED';
    }

    if (imageUrl !== undefined) {
      data.imageUrl =
        typeof imageUrl === 'string' && imageUrl.trim() ? imageUrl.trim() : null;
    }

    if (defaultVariantId !== undefined) {
      if (defaultVariantId === null || defaultVariantId === '') {
        data.defaultVariantId = null;
      } else {
        const variant = await db.productVariant.findFirst({
          where: { id: String(defaultVariantId), productId: id },
        });
        if (!variant) {
          return NextResponse.json(
            { success: false, error: 'Default variant must belong to this product' },
            { status: 400 }
          );
        }
        data.defaultVariantId = variant.id;
        data.basePrice = variantCatalogPrice(variant);
        data.wholesaleBasePrice = variantWholesalePrice(variant);
      }
    }

    const product = await db.product.update({
      where: { id },
      data,
      include: {
        brand: true,
        category: true,
        variants: { orderBy: { sku: 'asc' } },
      },
    });

    return NextResponse.json({ success: true, product });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update product' },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;

    const product = await db.product.findUnique({
      where: { id },
      include: { variants: { select: { id: true } } },
    });
    if (!product) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    const variantIds = product.variants.map((v) => v.id);
    if (variantIds.length > 0) {
      const [saleItems, purchaseItems, transfers, productionOutputs] = await Promise.all([
        db.saleItem.count({ where: { variantId: { in: variantIds } } }),
        db.purchaseOrderItem.count({ where: { variantId: { in: variantIds } } }),
        db.stockTransfer.count({ where: { variantId: { in: variantIds } } }),
        db.productionLineOutput.count({ where: { variantId: { in: variantIds } } }),
      ]);

      if (saleItems > 0 || purchaseItems > 0 || transfers > 0 || productionOutputs > 0) {
        const parts: string[] = [];
        if (saleItems > 0) parts.push(`${saleItems} sale line(s)`);
        if (purchaseItems > 0) parts.push(`${purchaseItems} purchase line(s)`);
        if (transfers > 0) parts.push(`${transfers} stock transfer(s)`);
        if (productionOutputs > 0) parts.push(`${productionOutputs} production output(s)`);
        return NextResponse.json(
          {
            success: false,
            error: `Cannot delete — this product is referenced on ${parts.join(', ')}.`,
          },
          { status: 400 }
        );
      }
    }

    await db.product.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to delete product' },
      { status: 500 }
    );
  }
}
