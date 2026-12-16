import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseVariantCatalogPrice, parseVariantWholesalePrice } from '@/lib/variant-catalog-price';

type RouteContext = { params: Promise<{ id: string; variantId: string }> };

function normalizeImageUrl(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'string' && value.trim()) return value.trim();
  return null;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id: productId, variantId } = await context.params;
    const body = await request.json();
    const { sku, color, size, wholesalePrice, reorderPoint, imageUrl } = body;

    const variant = await db.productVariant.findFirst({
      where: { id: variantId, productId },
      include: { product: true },
    });

    if (!variant) {
      return NextResponse.json({ success: false, error: 'Variant not found' }, { status: 404 });
    }

    const isManufactured = variant.product.sourceType !== 'PURCHASED';
    const data: Record<string, unknown> = {};

    if (sku !== undefined) {
      if (!sku?.trim()) {
        return NextResponse.json({ success: false, error: 'SKU is required' }, { status: 400 });
      }
      data.sku = sku.trim().toUpperCase();
    }

    if (color !== undefined) {
      if (!color?.trim()) {
        return NextResponse.json({ success: false, error: 'Color is required' }, { status: 400 });
      }
      data.color = color.trim();
    }

    if (size !== undefined) {
      if (!size?.trim()) {
        return NextResponse.json({ success: false, error: 'Size is required' }, { status: 400 });
      }
      data.size = size.trim();
    }

    if (
      body.price !== undefined ||
      body.retailPrice !== undefined ||
      body.costPrice !== undefined
    ) {
      const price = parseVariantCatalogPrice(body as Record<string, unknown>);
      data.retailPrice = price;
      if (wholesalePrice === undefined && (!isManufactured || variant.wholesalePrice <= 0)) {
        data.wholesalePrice = price;
      }
    }
    if (wholesalePrice !== undefined) {
      const fallbackRetail = (data.retailPrice as number | undefined) ?? variant.retailPrice;
      data.wholesalePrice = isManufactured
        ? parseVariantWholesalePrice(wholesalePrice, fallbackRetail)
        : fallbackRetail;
    }
    if (reorderPoint !== undefined) data.reorderPoint = parseInt(reorderPoint, 10) || 5;

    const normalizedImage = normalizeImageUrl(imageUrl);
    if (normalizedImage !== undefined) {
      data.imageUrl = normalizedImage;
    }

    const updated = await db.productVariant.update({
      where: { id: variantId },
      data,
    });

    if (
      variant.product.defaultVariantId === variantId &&
      (data.retailPrice !== undefined || data.wholesalePrice !== undefined)
    ) {
      await db.product.update({
        where: { id: productId },
        data: {
          basePrice: updated.retailPrice,
          wholesaleBasePrice: updated.wholesalePrice,
        },
      });
    }

    return NextResponse.json({ success: true, variant: updated });
  } catch (error: unknown) {
    const err = error as { code?: string; meta?: { target?: string[] }; message?: string };
    if (err.code === 'P2002') {
      const field = err.meta?.target?.[0];
      const message =
        field === 'sku'
          ? 'A variant with this SKU already exists'
          : field === 'barcode'
            ? 'A variant with this barcode already exists'
            : 'Duplicate SKU or barcode';
      return NextResponse.json({ success: false, error: message }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : 'Failed to update variant';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
