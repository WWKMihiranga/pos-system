import { NextResponse } from 'next/server';
import { executeCashDrawerAction, fetchCashDrawerState } from '@/lib/cash-drawer-server';
import type { CashDrawerActionPayload } from '@/lib/cash-drawer-types';
import type { TrayType } from '@/lib/cash-drawer-types';
import { allowedTrays, canRunCashDrawerAction, forbidden, getApiRole } from '@/lib/api-auth';
import type { UserRole } from '@/types';

/** Trays a role may see; undefined = all (Admin and Manager). */
function visibleTrays(role: UserRole | null): TrayType[] | undefined {
  if (!role) return [];
  const trays = allowedTrays(role);
  return trays.includes('MAIN') ? undefined : trays;
}

function parseTray(value: unknown): TrayType | undefined {
  if (value === 'RETAIL' || value === 'WHOLESALE' || value === 'MAIN') return value;
  return undefined;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const logTray = parseTray(searchParams.get('tray'));
    const role = await getApiRole(request);
    const state = await fetchCashDrawerState(logTray, visibleTrays(role));
    return NextResponse.json({ success: true, ...state });
  } catch (err) {
    console.error('GET /api/cash-drawer', err);
    return NextResponse.json({ success: false, error: 'Failed to load cash drawer state' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CashDrawerActionPayload;
    if (!body?.action) {
      return NextResponse.json({ success: false, error: 'Missing action' }, { status: 400 });
    }
    const role = await getApiRole(request);
    if (!role || !canRunCashDrawerAction(role, body)) {
      return forbidden();
    }
    const result = await executeCashDrawerAction(body);
    if ('success' in result && result.success === false) {
      return NextResponse.json(result, { status: 400 });
    }
    const state = await fetchCashDrawerState(undefined, visibleTrays(role));
    return NextResponse.json({ ...result, ...state });
  } catch (err) {
    console.error('POST /api/cash-drawer', err);
    return NextResponse.json({ success: false, error: 'Cash drawer action failed' }, { status: 500 });
  }
}
