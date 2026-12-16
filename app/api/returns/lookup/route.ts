import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { channelMismatchMessage, forbidden, getApiRole, scopedChannel } from '@/lib/api-auth';
import { netSaleUnitPrice } from '@/lib/sale-line-value';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const raw = searchParams.get('invoice')?.trim().toUpperCase();
    if (!raw) {
      return NextResponse.json(
        { success: false, error: 'Invoice number is required' },
        { status: 400 }
      );
    }

    const sale = await db.sale.findUnique({
      where: { invoiceNumber: raw },
      include: {
        customer: true,
        items: {
          include: {
            variant: {
              include: { product: true },
            },
            returnItems: true,
          },
        },
      },
    });

    if (!sale) {
      return NextResponse.json(
        { success: false, error: `Invoice '${raw}' was not found in the sales ledger` },
        { status: 404 }
      );
    }

    if (sale.status === 'CANCELLED') {
      return NextResponse.json(
        { success: false, error: 'This invoice was cancelled and cannot be returned' },
        { status: 400 }
      );
    }

    const role = await getApiRole(request);
    const scoped = role ? scopedChannel(role) : null;
    if (!role) return forbidden();
    if (scoped && sale.saleType !== scoped) {
      return forbidden(channelMismatchMessage(scoped));
    }

    const customerName =
      sale.saleType === 'WHOLESALE'
        ? sale.customer?.businessName || sale.customer?.name || 'Wholesale dealer'
        : sale.customer?.name || 'Walk-in Retail Customer';

    const items = sale.items
      .map((item) => {
        const returnedQty = item.returnItems.reduce((sum, ri) => sum + ri.quantity, 0);
        const returnableQty = item.quantity - returnedQty;
        if (returnableQty <= 0) return null;

        const variant = item.variant;
        return {
          id: item.id,
          variantId: item.variantId,
          productName: variant?.product?.name ?? 'Product',
          variantSpec: `${variant?.color ?? '—'} / ${variant?.size ?? '—'}`,
          sku: variant?.sku ?? '—',
          unitPrice: item.unitPrice,
          quantitySold: returnableQty,
          quantity: returnableQty,
          refundPrice: netSaleUnitPrice(sale, item.id),
        };
      })
      .filter(Boolean);

    if (items.length === 0) {
      return NextResponse.json(
        { success: false, error: 'All items on this invoice have already been returned' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      sale: {
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        date: sale.createdAt.toISOString(),
        customerName,
        saleType: sale.saleType,
        paymentMethod: sale.paymentMethod,
        items,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to lookup invoice';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
