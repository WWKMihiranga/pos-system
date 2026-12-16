import { NextResponse } from 'next/server';
import { countLowStockAlerts, type LowStockScope } from '@/lib/low-stock-count';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const raw = searchParams.get('scope')?.toUpperCase();
    const scope: LowStockScope =
      raw === 'RETAIL' || raw === 'WHOLESALE' ? raw : 'ALL';

    const count = await countLowStockAlerts(scope);

    return NextResponse.json({ success: true, count, scope });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to count low stock';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
