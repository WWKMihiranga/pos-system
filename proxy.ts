import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { UserRole } from '@/types';
import {
  canAccessRoute,
  getDefaultRouteForRole,
  isValidRole,
} from '@/lib/route-access';
import { API_FORBIDDEN_MESSAGE, canCallApi } from '@/lib/api-access';
import { getAuthSecret } from '@/lib/auth-secret';

const PUBLIC_PATHS = ['/login'];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.match(/\.(svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$/)
  ) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: getAuthSecret(),
  });

  const role = isValidRole(token?.role) ? (token.role as UserRole) : null;

  if (pathname.startsWith('/api/auth')) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/cron/')) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    if (!role) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Role gate per route and method (docs/security/ROLE-CHECKS.md).
    if (!canCallApi(role, request.method, pathname)) {
      return NextResponse.json({ success: false, error: API_FORBIDDEN_MESSAGE }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    if (role) {
      return NextResponse.redirect(new URL(getDefaultRouteForRole(role), request.url));
    }
    return NextResponse.next();
  }

  if (!role) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === '/') {
    // Home page runs admin backup interval check, then redirects by role.
    return NextResponse.next();
  }

  if (!canAccessRoute(role, pathname)) {
    return NextResponse.redirect(new URL(getDefaultRouteForRole(role), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
