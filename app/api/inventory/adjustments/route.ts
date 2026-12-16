import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getApiUser } from '@/lib/session-user';
import { StockAdjustmentType, StockLocation } from '@/types';

const VALID_LOCATIONS: StockLocation[] = ['CENTRAL', 'RETAIL', 'WHOLESALE'];
const VALID_TYPES: StockAdjustmentType[] = ['IN', 'OUT', 'CORRECTION', 'DAMAGE', 'RETURN'];

function getPoolStock(
  variant: { centralStock: number; retailStock: number; wholesaleStock: number },
  location: StockLocation
) {
  if (location === 'CENTRAL') return variant.centralStock;
  if (location === 'RETAIL') return variant.retailStock;
  return variant.wholesaleStock;
}

function getSignedQuantity(type: StockAdjustmentType, quantity: number) {
  const abs = Math.abs(quantity);
  if (type === 'IN' || type === 'RETURN') return abs;
  if (type === 'OUT' || type === 'DAMAGE') return -abs;
  return quantity;
}

function buildPoolUpdate(location: StockLocation, signedQty: number) {
  const poolUpdate =
    location === 'CENTRAL'
      ? { centralStock: { increment: signedQty } }
      : location === 'RETAIL'
      ? { retailStock: { increment: signedQty } }
      : { wholesaleStock: { increment: signedQty } };

  return {
    ...poolUpdate,
    stockQuantity: { increment: signedQty },
  };
}

class InsufficientStockError extends Error {}

export async function GET() {
  try {
    const adjustments = await db.stockAdjustment.findMany({
      include: {
        variant: {
          include: {
            product: true,
          },
        },
        user: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return NextResponse.json({ success: true, adjustments });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch stock adjustments' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { variantId, location, type, quantity, reason } = body;

    if (!variantId || !location || !type || quantity == null || !reason?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Variant, inventory, type, quantity, and reason are required' },
        { status: 400 }
      );
    }

    if (!VALID_LOCATIONS.includes(location)) {
      return NextResponse.json({ success: false, error: 'Invalid inventory location' }, { status: 400 });
    }

    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json({ success: false, error: 'Invalid adjustment type' }, { status: 400 });
    }

    const rawQty = parseInt(String(quantity), 10);
    if (Number.isNaN(rawQty) || rawQty === 0) {
      return NextResponse.json(
        { success: false, error: 'Quantity must be a non-zero number' },
        { status: 400 }
      );
    }

    if ((type === 'IN' || type === 'OUT' || type === 'DAMAGE' || type === 'RETURN') && rawQty < 0) {
      return NextResponse.json(
        { success: false, error: 'Enter a positive quantity for this adjustment type' },
        { status: 400 }
      );
    }

    const signedQty = getSignedQuantity(type as StockAdjustmentType, rawQty);
    if (signedQty === 0) {
      return NextResponse.json({ success: false, error: 'Adjustment quantity cannot be zero' }, { status: 400 });
    }

    const variant = await db.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });

    if (!variant) {
      return NextResponse.json({ success: false, error: 'Product variant not found' }, { status: 404 });
    }

    const availableStock = getPoolStock(variant, location as StockLocation);
    if (signedQty < 0 && Math.abs(signedQty) > availableStock) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient stock in ${location} inventory. Available: ${availableStock}, requested: ${Math.abs(signedQty)}`,
        },
        { status: 400 }
      );
    }

    // Who made it comes from the session, not the request body.
    const user = await getApiUser(request);
    const poolField =
      location === 'CENTRAL' ? 'centralStock' : location === 'RETAIL' ? 'retailStock' : 'wholesaleStock';

    const adjustment = await db.$transaction(async (tx) => {
      // A removal only applies if the pool still has enough (a sale may have used it meanwhile).
      const moved = await tx.productVariant.updateMany({
        where: signedQty < 0 ? { id: variantId, [poolField]: { gte: Math.abs(signedQty) } } : { id: variantId },
        data: buildPoolUpdate(location as StockLocation, signedQty),
      });
      if (moved.count !== 1) {
        const fresh = await tx.productVariant.findUnique({ where: { id: variantId } });
        throw new InsufficientStockError(
          `Insufficient stock in ${location} inventory. Available: ${fresh ? getPoolStock(fresh, location as StockLocation) : 0}, requested: ${Math.abs(signedQty)}`
        );
      }
      return tx.stockAdjustment.create({
        data: {
          variantId,
          location,
          type,
          quantity: signedQty,
          reason: reason.trim(),
          userId: user?.id ?? null,
        },
        include: {
          variant: {
            include: {
              product: true,
            },
          },
          user: true,
        },
      });
    });

    const updatedVariant = await db.productVariant.findUnique({
      where: { id: variantId },
    });

    return NextResponse.json({
      success: true,
      adjustment,
      updatedVariant,
    });
  } catch (error: any) {
    if (error instanceof InsufficientStockError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to save stock adjustment' },
      { status: 500 }
    );
  }
}
