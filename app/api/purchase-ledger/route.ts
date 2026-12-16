import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const search = searchParams.get('search')?.trim();

    const where: any = {};
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { poNumber: { contains: search, mode: 'insensitive' as const } },
        { notes: { contains: search, mode: 'insensitive' as const } },
        { supplier: { name: { contains: search, mode: 'insensitive' as const } } },
      ];
    }

    const orders = await db.purchaseOrder.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      include: {
        supplier: true,
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      success: true,
      purchases: orders.map((po) => {
        const productLines = po.items.filter((i) => i.itemType === 'PRODUCT').length;
        const materialLines = po.items.filter((i) => i.itemType === 'MATERIAL').length;

        return {
          id: po.id,
          poNumber: po.poNumber,
          supplierName: po.supplier.name,
          status: po.status,
          totalAmount: po.totalAmount,
          createdAt: po.createdAt.toISOString(),
          expectedDate: po.expectedDate?.toISOString() ?? null,
          receivedDate: po.receivedDate?.toISOString() ?? null,
          itemsCount: po.items.length,
          productLines,
          materialLines,
          hasProduct: productLines > 0,
          hasMaterial: materialLines > 0,
        };
      }),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to fetch purchase ledger' },
      { status: 500 }
    );
  }
}
