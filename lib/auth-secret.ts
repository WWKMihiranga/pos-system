/**
 * The secret that signs login tokens. In production it must come from NEXTAUTH_SECRET:
 * a fallback written in the source would let anyone forge an admin token.
 * Local development keeps a fallback so a fresh checkout still runs.
 * (docs/security/FOLLOW-UPS.md item 1)
 */
const DEVELOPMENT_FALLBACK = 'paradent-secret-key-2026';

export function getAuthSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('NEXTAUTH_SECRET is not set. Set it in the production environment.');
  }
  return DEVELOPMENT_FALLBACK;
}
