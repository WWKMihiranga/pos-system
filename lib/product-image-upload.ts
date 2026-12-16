import { UTApi } from 'uploadthing/server';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_BYTES = 4 * 1024 * 1024;

let utapi: UTApi | null = null;

function getUtApi(): UTApi {
  if (!process.env.UPLOADTHING_TOKEN?.trim()) {
    throw new Error(
      'UPLOADTHING_TOKEN is not configured. Add it to .env to upload product images.'
    );
  }
  if (!utapi) {
    utapi = new UTApi();
  }
  return utapi;
}

export function validateProductImageFile(file: File): string | null {
  if (!ALLOWED_MIME.has(file.type)) {
    return 'Use JPEG, PNG, WebP, or GIF images only.';
  }
  if (file.size > MAX_BYTES) {
    return 'Image must be 4 MB or smaller.';
  }
  return null;
}

export async function uploadProductImageFile(
  file: File
): Promise<{ fileUrl: string; fileKey: string }> {
  const validationError = validateProductImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const api = getUtApi();
  const result = await api.uploadFiles(file);
  const entry = Array.isArray(result) ? result[0] : result;
  if (entry.error || !entry.data) {
    throw new Error(entry.error?.message || 'Image upload failed');
  }

  return {
    fileKey: entry.data.key,
    fileUrl: entry.data.url,
  };
}
