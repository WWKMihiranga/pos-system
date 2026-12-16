import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { parseVariantCatalogPrice, parseVariantWholesalePrice } from '@/lib/variant-catalog-price';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id: productId } = await context.params;
    const body = await request.json();
    const { sku, color, size, wholesalePrice, barcode, reorderPoint, imageUrl: rawImageUrl } = body;

    if (!sku?.trim()) {
      return NextResponse.json({ success: false, error: 'SKU is required' }, { status: 400 });
    }
    if (!color?.trim() || !size?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Color and size are required' },
        { status: 400 }
      );
    }

    const product = await db.product.findUnique({
      where: { id: productId },
      include: { variants: { take: 1, orderBy: { createdAt: 'asc' } } },
    });

    if (!product) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    const fallbackVariant = product.variants[0];
    const parsedRetail =
      parseVariantCatalogPrice(body as Record<string, unknown>) ||
      parseFloat(String(fallbackVariant?.retailPrice)) ||
      product.basePrice ||
      0;
    const isManufactured = product.sourceType !== 'PURCHASED';
    const parsedWholesale = isManufactured
      ? parseVariantWholesalePrice(wholesalePrice, parsedRetail)
      : parsedRetail;
    const parsedCost = 0;

    const normalizedSku = sku.trim().toUpperCase();
    const generatedBarcode =
      barcode?.trim() ||
      `${normalizedSku.replace(/[^A-Z0-9]/g, '')}${Date.now().toString().slice(-8)}`;

    const variantImageUrl =
      typeof rawImageUrl === 'string' && rawImageUrl.trim() ? rawImageUrl.trim() : null;

    const variant = await db.productVariant.create({
      data: {
        productId,
        sku: normalizedSku,
        barcode: generatedBarcode,
        color: color.trim(),
        size: size.trim(),
        retailPrice: parsedRetail,
        wholesalePrice: parsedWholesale,
        costPrice: parsedCost,
        imageUrl: variantImageUrl,
        stockQuantity: 0,
        centralStock: 0,
        retailStock: 0,
        wholesaleStock: 0,
        reorderPoint: parseInt(reorderPoint, 10) || fallbackVariant?.reorderPoint || 5,
      },
    });

    return NextResponse.json({ success: true, variant }, { status: 201 });
  } catch (error: any) {
    if (error.code === 'P2002') {
      const field = error.meta?.target?.[0];
      const message =
        field === 'sku'
          ? 'A variant with this SKU already exists'
          : field === 'barcode'
            ? 'A variant with this barcode already exists'
            : 'Duplicate SKU or barcode';
      return NextResponse.json({ success: false, error: message }, { status: 409 });
    }

    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create variant' },
      { status: 500 }
    );
  }
}
