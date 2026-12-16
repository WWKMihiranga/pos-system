import { NextResponse } from 'next/server';
import {
  runDatabaseBackup,
  maybeRunScheduledBackup,
  pruneBackupsOlderThan,
} from '@/lib/backup';

function authorizeCron(request: Request): boolean {
  const secret =
    process.env.BACKUP_CRON_SECRET?.trim() || process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const auth = request.headers.get('authorization');
  if (auth === `Bearer ${secret}`) return true;

  // Deprecated: a secret in the URL ends up in access logs. Still accepted so an existing
  // scheduler keeps backing up; switch it to the Authorization header (FOLLOW-UPS.md item 2).
  const url = new URL(request.url);
  if (url.searchParams.get('secret') === secret) {
    console.warn(
      '[cron/backup] Secret passed in the URL is deprecated. Send "Authorization: Bearer <secret>" instead.'
    );
    return true;
  }
  return false;
}

/** Trigger database backup (scheduler sends `Authorization: Bearer <secret>`; `?secret=` is deprecated). */
export async function GET(request: Request) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const checkInterval = url.searchParams.get('checkInterval') === 'true';
    const retentionDaysParam = url.searchParams.get('retentionDays');
    const parsedDays = retentionDaysParam ? parseInt(retentionDaysParam, 10) : 30;
    const retentionDays = Number.isFinite(parsedDays) && parsedDays > 0 ? parsedDays : 30;

    if (checkInterval) {
      const result = await maybeRunScheduledBackup();
      let prunedCount = 0;
      let prunedFiles: string[] = [];

      if (result.ran) {
        try {
          const pruneResult = await pruneBackupsOlderThan(retentionDays);
          prunedCount = pruneResult.deletedCount;
          prunedFiles = pruneResult.deletedFileNames;
        } catch (pruneError) {
          console.error('[cron/backup] Failed to prune old backups:', pruneError);
        }
      }

      return NextResponse.json({
        success: true,
        ...result,
        prunedCount,
        prunedFiles,
      });
    }

    // 1) Take the backup
    const result = await runDatabaseBackup();

    // 2) Remove backups older than 30 days
    let prunedCount = 0;
    let prunedFiles: string[] = [];
    try {
      const pruneResult = await pruneBackupsOlderThan(retentionDays);
      prunedCount = pruneResult.deletedCount;
      prunedFiles = pruneResult.deletedFileNames;
    } catch (pruneError) {
      console.error('[cron/backup] Failed to prune backups older than 30 days:', pruneError);
    }

    return NextResponse.json({
      success: true,
      ran: true,
      fileName: result.fileName,
      archiveId: result.archiveId,
      prunedCount,
      prunedFiles,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Backup failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return GET(request);
}

