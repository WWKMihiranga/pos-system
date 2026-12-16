import { NextResponse } from 'next/server';
import { restoreFromEncryptedBuffer } from '@/lib/backup';

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let fileBuffer: Buffer;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { success: false, error: 'No backup file provided' },
          { status: 400 }
        );
      }

      // Validate file extension
      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.enc') && !lowerName.endsWith('.json') && !lowerName.endsWith('.json.enc')) {
        return NextResponse.json(
          { success: false, error: 'Invalid file type. Please upload a backup file (.json.enc, .enc, or .json)' },
          { status: 400 }
        );
      }

      // Limit file size to 100 MB
      const MAX_SIZE = 100 * 1024 * 1024;
      if (file.size > MAX_SIZE) {
        return NextResponse.json(
          { success: false, error: 'File too large. Maximum allowed size is 100 MB.' },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      fileBuffer = Buffer.from(arrayBuffer);
    } else {
      return NextResponse.json(
        { success: false, error: 'Expected multipart/form-data with a backup file' },
        { status: 400 }
      );
    }

    await restoreFromEncryptedBuffer(fileBuffer);

    return NextResponse.json({
      success: true,
      message: 'Database restored from uploaded backup file successfully.',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Restore from file failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

