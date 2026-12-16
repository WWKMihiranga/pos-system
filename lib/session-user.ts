import { db } from '@/lib/db';
import { getApiToken } from '@/lib/api-auth';
import { isValidRole } from '@/lib/route-access';

/**
 * Who did it: the signed-in login as a `User` row, so sales, returns, adjustments and dealer
 * payments can store `userId` (docs/security/FOLLOW-UPS.md item 10).
 *
 * Logins are defined in the environment (lib/auth-options.ts), not in the User table, so the
 * matching row is created on first use. Its password hash is a marker: nobody signs in with it.
 * Attribution is per login (the shop shares logins), not per person.
 */
const ensured = new Map<string, Promise<string | null>>();

export const ENV_LOGIN_PASSWORD_MARKER = 'env-login: password is set in the environment';

export async function getApiUser(request: Request): Promise<{ id: string; name: string } | null> {
  const token = await getApiToken(request);
  const id = typeof token?.id === 'string' ? token.id : null;
  if (!id || !isValidRole(token?.role)) return null;
  const name = typeof token?.name === 'string' && token.name ? token.name : String(token?.username ?? 'User');
  const username = String(token?.username ?? id);

  if (!ensured.has(id)) {
    ensured.set(
      id,
      db.user
        .upsert({
          where: { id },
          update: { name, role: token!.role as string },
          create: {
            id,
            name,
            email: `${username}@login.paradent.local`,
            passwordHash: ENV_LOGIN_PASSWORD_MARKER,
            role: token!.role as string,
          },
          select: { id: true },
        })
        .then((u) => u.id)
        .catch(async (err) => {
          // A simultaneous first request may have created it; otherwise give up quietly.
          const existing = await db.user.findUnique({ where: { id }, select: { id: true } }).catch(() => null);
          if (existing) return existing.id;
          ensured.delete(id);
          console.error('[session-user] could not record login user', err);
          return null;
        })
    );
  }
  const ensuredId = await ensured.get(id)!;
  return ensuredId ? { id: ensuredId, name } : null;
}
