import { NextResponse } from 'next/server';
import { countLowStockAlerts, type LowStockScope } from '@/lib/low-stock-count';
import { getApiRole, scopedChannel } from '@/lib/api-auth';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const raw = searchParams.get('scope')?.toUpperCase();
    // Single-channel roles only see their own channel's count (the header asks for the same).
    const role = await getApiRole(request);
    const forced = role ? scopedChannel(role) : null;
    const scope: LowStockScope =
      forced ?? (raw === 'RETAIL' || raw === 'WHOLESALE' ? raw : 'ALL');

    const count = await countLowStockAlerts(scope);

    return NextResponse.json({ success: true, count, scope });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to count low stock';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
