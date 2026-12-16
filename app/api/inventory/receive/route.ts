import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { StockLocation } from '@/types';

const VALID_LOCATIONS: StockLocation[] = ['CENTRAL', 'RETAIL', 'WHOLESALE'];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { variantId, location, quantity, notes } = body;

    if (!variantId || !location || quantity == null) {
      return NextResponse.json(
        { success: false, error: 'Variant, location, and quantity are required' },
        { status: 400 }
      );
    }

    if (!VALID_LOCATIONS.includes(location)) {
      return NextResponse.json({ success: false, error: 'Invalid stock location' }, { status: 400 });
    }

    const qty = parseInt(quantity, 10);
    if (Number.isNaN(qty) || qty <= 0) {
      return NextResponse.json(
        { success: false, error: 'Quantity must be greater than 0' },
        { status: 400 }
      );
    }

    const variant = await db.productVariant.findUnique({
      where: { id: variantId },
      include: {
        product: {
          include: {
            brand: true,
            category: true,
          },
        },
      },
    });

    if (!variant) {
      return NextResponse.json({ success: false, error: 'Product variant not found' }, { status: 404 });
    }

    const poolUpdate =
      location === 'CENTRAL'
        ? { centralStock: { increment: qty } }
        : location === 'RETAIL'
        ? { retailStock: { increment: qty } }
        : { wholesaleStock: { increment: qty } };

    const updatedVariant = await db.productVariant.update({
      where: { id: variantId },
      data: {
        ...poolUpdate,
        stockQuantity: { increment: qty },
      },
      include: {
        product: {
          include: {
            brand: true,
            category: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      variant: updatedVariant,
      notes: notes?.trim() || null,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to receive stock' },
      { status: 500 }
    );
  }
}
