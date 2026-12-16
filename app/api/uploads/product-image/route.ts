import { NextResponse } from 'next/server';
import { uploadProductImageFile } from '@/lib/product-image-upload';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ success: false, error: 'Image file is required' }, { status: 400 });
    }

    const { fileUrl, fileKey } = await uploadProductImageFile(file);

    return NextResponse.json({
      success: true,
      url: fileUrl,
      fileKey,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to upload image';
    const status = message.includes('not configured') ? 503 : 400;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
