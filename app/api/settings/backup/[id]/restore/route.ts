import { NextResponse } from 'next/server';
import { restoreBackupById } from '@/lib/backup';

export const maxDuration = 60;

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await restoreBackupById(id);
    return NextResponse.json({
      success: true,
      message: 'Database restored from backup successfully.',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Restore failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
