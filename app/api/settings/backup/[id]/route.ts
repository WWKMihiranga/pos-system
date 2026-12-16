import { NextResponse } from 'next/server';
import { deleteBackupById, getBackupSettingsView } from '@/lib/backup';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await deleteBackupById(id);
    const view = await getBackupSettingsView({ runScheduled: false });
    return NextResponse.json({ success: true, ...view });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete backup';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
