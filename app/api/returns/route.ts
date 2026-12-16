import { NextResponse } from 'next/server';
import { deductPosTrayCashInTx } from '@/lib/cash-drawer-server';
import { db } from '@/lib/db';
import { getApiUser } from '@/lib/session-user';
import { nextSequenceNumber, withUniqueRetry, yearPrefix } from '@/lib/doc-numbers';
import { channelMismatchMessage, forbidden, getApiRole, scopedChannel } from '@/lib/api-auth';
import type { PosTrayType } from '@/lib/cash-drawer-types';
import { netSaleUnitPrice } from '@/lib/sale-line-value';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim();

    const where = search
      ? {
          OR: [
            { returnNumber: { contains: search, mode: 'insensitive' as const } },
            { reason: { contains: search, mode: 'insensitive' as const } },
            { sale: { invoiceNumber: { contains: search, mode: 'insensitive' as const } } },
            { sale: { customer: { name: { contains: search, mode: 'insensitive' as const } } } },
            { sale: { customer: { businessName: { contains: search, mode: 'insensitive' as const } } } },
            {
              items: {
                some: {
                  saleItem: {
                    variant: {
                      product: {
                        name: { contains: search, mode: 'insensitive' as const },
                      },
                    },
                  },
                },
              },
            },
          ],
        }
      : undefined;

    // Single-channel roles only see returns of their own channel (the returns screen filters the same way).
    const role = await getApiRole(request);
    const scoped = role ? scopedChannel(role) : null;
    const returns = await db.saleReturn.findMany({
      where: scoped ? { ...(where ?? {}), sale: { saleType: scoped } } : where,
      include: {
        sale: {
          include: {
            customer: true,
          },
        },
        user: true,
        items: {
          include: {
            saleItem: {
              include: {
                variant: {
                  include: {
                    product: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, returns });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch returns history';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const user = await getApiUser(request);
    const { invoiceNumber, reason, items, refundMethod: rawRefundMethod } = body;
    const refundMethod =
      typeof rawRefundMethod === 'string' && rawRefundMethod.trim()
        ? rawRefundMethod.trim().toUpperCase()
        : 'CASH';

    if (!invoiceNumber || !items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Invoice number and items to return are required' },
        { status: 400 }
      );
    }

    const invoice = invoiceNumber.trim().toUpperCase();

    const role = await getApiRole(request);
    const scoped = role ? scopedChannel(role) : null;
    if (!role) return forbidden();
    if (scoped) {
      const target = await db.sale.findUnique({ where: { invoiceNumber: invoice }, select: { saleType: true } });
      if (target && target.saleType !== scoped) {
        return forbidden(channelMismatchMessage(scoped));
      }
    }

    const saleReturn = await withUniqueRetry('returnNumber', () => db.$transaction(async (tx) => {
      // Lock the invoice so two returns on it run one after the other and can't
      // return more than was sold.
      await tx.$queryRaw`SELECT "id" FROM "Sale" WHERE "invoiceNumber" = ${invoice} FOR UPDATE`;

      const sale = await tx.sale.findUnique({
        where: { invoiceNumber: invoice },
        include: {
          items: {
            include: { returnItems: true },
          },
        },
      });

      if (!sale) {
        throw new Error(`Invoice '${invoice}' not found`);
      }

      let totalRefundAmount = 0;
      const returnItemsToCreate: {
        saleItemId: string;
        quantity: number;
        refundPrice: number;
      }[] = [];

      for (const returnReqItem of items) {
        const saleItem = sale.items.find(
          (si) => si.id === returnReqItem.saleItemId || si.variantId === returnReqItem.variantId
        );
        if (!saleItem) continue;

        const alreadyReturned = saleItem.returnItems.reduce((sum, ri) => sum + ri.quantity, 0);
        const returnableQty = saleItem.quantity - alreadyReturned;
        if (returnableQty <= 0) continue;

        const requestedQty = parseInt(returnReqItem.quantity, 10) || 1;
        const qtyToReturn = Math.min(returnableQty, requestedQty);
        // Never refund more per unit than the customer paid after invoice discounts.
        const netUnitPrice = netSaleUnitPrice(sale, saleItem.id);
        const requestedPrice = parseFloat(returnReqItem.refundPrice);
        const pricePerUnit =
          Number.isFinite(requestedPrice) && requestedPrice >= 0
            ? Math.min(requestedPrice, netUnitPrice)
            : netUnitPrice;
        const itemRefundTotal = qtyToReturn * pricePerUnit;

        totalRefundAmount += itemRefundTotal;

        returnItemsToCreate.push({
          saleItemId: saleItem.id,
          quantity: qtyToReturn,
          refundPrice: pricePerUnit,
        });

        const poolField = sale.saleType === 'RETAIL' ? 'retailStock' : 'wholesaleStock';
        await tx.productVariant.update({
          where: { id: saleItem.variantId },
          data: {
            stockQuantity: { increment: qtyToReturn },
            [poolField]: { increment: qtyToReturn },
          },
        });
      }

      if (returnItemsToCreate.length === 0) {
        throw new Error('No valid items to return on this invoice');
      }

      if (refundMethod === 'CASH' && totalRefundAmount > 0) {
        const tray: PosTrayType = sale.saleType === 'RETAIL' ? 'RETAIL' : 'WHOLESALE';
        await deductPosTrayCashInTx(
          tx,
          tray,
          totalRefundAmount,
          `${invoice} · ${returnItemsToCreate.length} item(s)`
        );
      }

      const prefix = yearPrefix('RET');
      const existingNumbers = await tx.saleReturn.findMany({
        where: { returnNumber: { startsWith: prefix } },
        select: { returnNumber: true },
      });
      const returnNumber = nextSequenceNumber(prefix, existingNumbers.map((r) => r.returnNumber), 4);

      return tx.saleReturn.create({
        data: {
          returnNumber,
          saleId: sale.id,
          userId: user?.id ?? null,
          refundAmount: totalRefundAmount,
          refundMethod,
          reason: reason ? reason.trim() : 'Customer return & exchange',
          items: {
            create: returnItemsToCreate,
          },
        },
        include: {
          sale: {
            include: {
              customer: true,
            },
          },
          items: {
            include: {
              saleItem: {
                include: {
                  variant: {
                    include: {
                      product: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
    }));

    return NextResponse.json({ success: true, saleReturn }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to process return';
    const status = message.includes('not found') ? 404 : 400;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
