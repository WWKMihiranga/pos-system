import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { forbidden, getApiRole, scopedChannel } from '@/lib/api-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const sale = await db.sale.findUnique({
      where: { id },
      include: {
        customer: true,
        user: true,
        items: {
          include: {
            variant: {
              include: { product: true },
            },
          },
        },
      },
    });

    if (!sale) {
      return NextResponse.json({ success: false, error: 'Sale not found' }, { status: 404 });
    }

    const role = await getApiRole(request);
    const scoped = role ? scopedChannel(role) : null;
    if (!role || (scoped && sale.saleType !== scoped)) {
      return forbidden();
    }

    return NextResponse.json({
      success: true,
      sale: {
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        saleType: sale.saleType,
        status: sale.status,
        createdAt: sale.createdAt.toISOString(),
        dueDate: sale.dueDate?.toISOString() ?? null,
        subtotal: sale.subtotal,
        discountAmount: sale.discountAmount,
        taxAmount: sale.taxAmount,
        grandTotal: sale.grandTotal,
        paidAmount: sale.paidAmount,
        balanceDue: sale.balanceDue,
        paymentMethod: sale.paymentMethod,
        notes: sale.notes,
        user: sale.user ? { name: sale.user.name, role: sale.user.role } : null,
        customer: sale.customer
          ? {
              name: sale.customer.name,
              businessName: sale.customer.businessName,
              contactPerson: sale.customer.contactPerson,
              phone: sale.customer.phone,
              address: sale.customer.address,
              taxId: sale.customer.taxId,
            }
          : null,
        items: sale.items.map((item) => ({
          productName: item.variant?.product?.name ?? 'Product',
          sku: item.variant?.sku,
          color: item.variant?.color ?? '—',
          size: item.variant?.size ?? '—',
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: item.discount ?? 0,
          totalPrice: item.totalPrice,
        })),
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch sale' },
      { status: 500 }
    );
  }
}
