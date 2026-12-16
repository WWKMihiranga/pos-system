/**
 * Scheduled backups run via `/api/cron/backup` (Vercel cron) and when admins open
 * dashboard or backup settings — not an in-process timer (serverless-safe).
 */
export async function register() {
  // Intentionally empty.
}
