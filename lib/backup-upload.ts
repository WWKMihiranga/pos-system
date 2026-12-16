import { UTApi } from 'uploadthing/server';

let utapi: UTApi | null = null;

function getUtApi(): UTApi {
  if (!process.env.UPLOADTHING_TOKEN?.trim()) {
    throw new Error('UPLOADTHING_TOKEN is not configured');
  }
  if (!utapi) {
    utapi = new UTApi();
  }
  return utapi;
}

export async function uploadEncryptedBackup(
  encrypted: Buffer,
  fileName: string
): Promise<{ fileKey: string; fileUrl: string; sizeBytes: number }> {
  const api = getUtApi();
  const file = new File([new Uint8Array(encrypted)], fileName, {
    type: 'application/octet-stream',
  });

  const result = await api.uploadFiles(file);
  const entry = Array.isArray(result) ? result[0] : result;
  if (entry.error || !entry.data) {
    throw new Error(entry.error?.message || 'UploadThing upload failed');
  }

  return {
    fileKey: entry.data.key,
    fileUrl: entry.data.url,
    sizeBytes: encrypted.byteLength,
  };
}

export async function deleteUploadedBackup(fileKey: string): Promise<void> {
  const api = getUtApi();
  await api.deleteFiles(fileKey);
}

export async function deleteUploadedBackups(fileKeys: string[]): Promise<void> {
  if (fileKeys.length === 0) return;
  const api = getUtApi();
  await api.deleteFiles(fileKeys);
}

export async function downloadUploadedBackup(fileUrl: string): Promise<Buffer> {
  const res = await fetch(fileUrl);
  if (!res.ok) {
    throw new Error(`Failed to download backup (${res.status})`);
  }
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
