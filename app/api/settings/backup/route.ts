import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  getBackupSettingsView,
  maybeRunScheduledBackup,
  parseBackupInterval,
  runDatabaseBackup,
} from '@/lib/backup';
import { STORE_SETTINGS_ID } from '@/lib/store-settings';

export async function GET() {
  try {
    const view = await getBackupSettingsView();
    return NextResponse.json({ success: true, ...view });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load backup settings';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const backupInterval = parseBackupInterval(body.backupInterval);
    if (!backupInterval) {
      return NextResponse.json(
        { success: false, error: 'Backup interval must be 8H, 1D, 1W, or 1M' },
        { status: 400 }
      );
    }

    await db.storeSettings.upsert({
      where: { id: STORE_SETTINGS_ID },
      update: { backupInterval },
      create: { id: STORE_SETTINGS_ID, backupInterval },
    });

    const view = await getBackupSettingsView();
    return NextResponse.json({ success: true, ...view });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save backup schedule';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST() {
  try {
    const result = await runDatabaseBackup();
    const view = await getBackupSettingsView();
    return NextResponse.json({
      success: true,
      fileName: result.fileName,
      archiveId: result.archiveId,
      ...view,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Backup failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
