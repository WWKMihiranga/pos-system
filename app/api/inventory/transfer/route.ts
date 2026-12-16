import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { nextSequenceNumber, withUniqueRetry, yearPrefix } from '@/lib/doc-numbers';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();

    const where = search
      ? {
          OR: [
            { transferNumber: { contains: search, mode: 'insensitive' as const } },
            { notes: { contains: search, mode: 'insensitive' as const } },
            { variant: { sku: { contains: search, mode: 'insensitive' as const } } },
            { variant: { product: { name: { contains: search, mode: 'insensitive' as const } } } },
          ],
        }
      : undefined;

    const transfers = await db.stockTransfer.findMany({
      where,
      include: {
        variant: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, transfers });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch stock transfers' },
      { status: 500 }
    );
  }
}

class InsufficientStockError extends Error {}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { variantId, sourceLocation, destinationLocation, quantity, notes, transferredBy } = body;

    if (!variantId || !sourceLocation || !destinationLocation || !quantity) {
      return NextResponse.json(
        { success: false, error: 'Variant, source, destination, and quantity are required' },
        { status: 400 }
      );
    }

    if (sourceLocation === destinationLocation) {
      return NextResponse.json(
        { success: false, error: 'Source and destination locations must be different' },
        { status: 400 }
      );
    }

    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty <= 0) {
      return NextResponse.json(
        { success: false, error: 'Transfer quantity must be greater than 0' },
        { status: 400 }
      );
    }

    const variant = await db.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });

    if (!variant) {
      return NextResponse.json({ success: false, error: 'Product variant not found' }, { status: 404 });
    }

    // Check stock availability in source location
    let availableSourceStock = 0;
    if (sourceLocation === 'CENTRAL') availableSourceStock = variant.centralStock;
    else if (sourceLocation === 'RETAIL') availableSourceStock = variant.retailStock;
    else if (sourceLocation === 'WHOLESALE') availableSourceStock = variant.wholesaleStock;

    if (qty > availableSourceStock) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient stock in ${sourceLocation} inventory. Available: ${availableSourceStock}, requested: ${qty}`,
        },
        { status: 400 }
      );
    }

    // Build update payload for source location (decrement) & destination location (increment)
    const updateData: any = {};

    if (sourceLocation === 'CENTRAL') updateData.centralStock = { decrement: qty };
    else if (sourceLocation === 'RETAIL') updateData.retailStock = { decrement: qty };
    else if (sourceLocation === 'WHOLESALE') updateData.wholesaleStock = { decrement: qty };

    if (destinationLocation === 'CENTRAL') updateData.centralStock = { increment: qty };
    else if (destinationLocation === 'RETAIL') updateData.retailStock = { increment: qty };
    else if (destinationLocation === 'WHOLESALE') updateData.wholesaleStock = { increment: qty };

    const sourceField =
      sourceLocation === 'CENTRAL' ? 'centralStock' : sourceLocation === 'RETAIL' ? 'retailStock' : 'wholesaleStock';

    // Stock move and its record are saved together; the decrement only applies if the source
    // still has enough (another transfer or sale may have used it meanwhile).
    const { transfer, updatedVariant } = await withUniqueRetry('transferNumber', () =>
      db.$transaction(async (tx) => {
        const moved = await tx.productVariant.updateMany({
          where: { id: variantId, [sourceField]: { gte: qty } },
          data: updateData,
        });
        if (moved.count === 0) {
          const fresh = await tx.productVariant.findUnique({ where: { id: variantId } });
          const available = fresh ? (fresh[sourceField as 'centralStock'] as number) : 0;
          throw new InsufficientStockError(
            `Insufficient stock in ${sourceLocation} inventory. Available: ${available}, requested: ${qty}`
          );
        }
        const updatedVariant = await tx.productVariant.findUniqueOrThrow({ where: { id: variantId } });

        const prefix = yearPrefix('TRF');
        const existing = await tx.stockTransfer.findMany({
          where: { transferNumber: { startsWith: prefix } },
          select: { transferNumber: true },
        });
        const transferNumber = nextSequenceNumber(prefix, existing.map((t) => t.transferNumber), 4);

        const transfer = await tx.stockTransfer.create({
          data: {
            transferNumber,
            variantId,
            sourceLocation,
            destinationLocation,
            quantity: qty,
            transferredBy: transferredBy || 'Admin',
            notes: notes ? notes.trim() : null,
          },
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        });
        return { transfer, updatedVariant };
      })
    );

    return NextResponse.json({
      success: true,
      transfer,
      updatedVariant,
    });
  } catch (error: any) {
    if (error instanceof InsufficientStockError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to process stock transfer' },
      { status: 500 }
    );
  }
}
