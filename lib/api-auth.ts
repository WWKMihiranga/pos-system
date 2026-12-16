import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { UserRole } from '@/types';
import { hasPermission } from '@/lib/permissions';
import { isValidRole } from '@/lib/route-access';
import { API_FORBIDDEN_MESSAGE } from '@/lib/api-access';
import type { CashDrawerActionPayload, TrayType } from '@/lib/cash-drawer-types';
import { getAuthSecret } from '@/lib/auth-secret';

/**
 * Role checks that depend on the request body or the record, used inside route handlers.
 * The route/method gate itself is in the proxy (lib/api-access.ts).
 * Plan: docs/security/ROLE-CHECKS.md §3–4.
 */

type SaleChannel = 'RETAIL' | 'WHOLESALE';

/** The decoded NextAuth JWT for this request, or null. */
export async function getApiToken(request: Request) {
  // Header-only copy: getToken needs `.cookies`, and wrapping the original request could consume its body.
  const req = new NextRequest(request.url, { headers: request.headers });
  return getToken({
    req,
    secret: getAuthSecret(),
  });
}

/** The signed-in role, read from the NextAuth JWT (same secret resolution as the proxy). */
export async function getApiRole(request: Request): Promise<UserRole | null> {
  const token = await getApiToken(request);
  return isValidRole(token?.role) ? (token.role as UserRole) : null;
}

export function forbidden(message: string = API_FORBIDDEN_MESSAGE) {
  return NextResponse.json({ success: false, error: message }, { status: 403 });
}

/** Cash trays a role may act on (main cash = the main cash page rule). */
export function allowedTrays(role: UserRole): TrayType[] {
  const trays: TrayType[] = [];
  if (hasPermission(role, 'canAccessRetailPos')) trays.push('RETAIL');
  if (hasPermission(role, 'canAccessWholesalePos')) trays.push('WHOLESALE');
  if (hasPermission(role, 'canManageCreditLimits')) trays.push('MAIN');
  return trays;
}

export function canRunCashDrawerAction(role: UserRole, payload: CashDrawerActionPayload): boolean {
  if (role === 'SUPER_ADMIN') return true;
  if (payload.action === 'transfer') return hasPermission(role, 'canTransferCashTrays');
  const tray = (payload as { tray?: unknown }).tray;
  return typeof tray === 'string' && allowedTrays(role).includes(tray as TrayType);
}

/** Sale channels a role can sell on (tills). */
export function sellableChannels(role: UserRole): SaleChannel[] {
  const out: SaleChannel[] = [];
  if (hasPermission(role, 'canAccessRetailPos')) out.push('RETAIL');
  if (hasPermission(role, 'canAccessWholesalePos')) out.push('WHOLESALE');
  return out;
}

/**
 * The single channel a role is limited to for history and returns, or null if it sees both.
 * Mirrors the screens: cashier → retail only, wholesale staff → wholesale only.
 */
export function scopedChannel(role: UserRole): SaleChannel | null {
  const channels = sellableChannels(role);
  return channels.length === 1 ? channels[0] : null;
}

/** Same wording the returns screen already shows. */
export function channelMismatchMessage(channel: SaleChannel): string {
  return channel === 'RETAIL'
    ? 'Only retail invoices can be processed here.'
    : 'Only wholesale invoices can be processed here.';
}
