import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

const MAGIC = Buffer.from('PDNTBK1', 'ascii');
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function deriveKey(): Buffer {
  const secret = process.env.BACKUP_ENCRYPTION_KEY?.trim();
  if (!secret) {
    throw new Error('BACKUP_ENCRYPTION_KEY is not configured');
  }
  return createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptBackupPayload(plain: Buffer): Buffer {
  const key = deriveKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, iv, tag, encrypted]);
}

export function decryptBackupPayload(payload: Buffer): Buffer {
  if (payload.length < MAGIC.length + IV_LENGTH + TAG_LENGTH + 1) {
    throw new Error('Invalid backup file (too short)');
  }
  if (!payload.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Invalid backup file (unknown format)');
  }

  let offset = MAGIC.length;
  const iv = payload.subarray(offset, offset + IV_LENGTH);
  offset += IV_LENGTH;
  const tag = payload.subarray(offset, offset + TAG_LENGTH);
  offset += TAG_LENGTH;
  const encrypted = payload.subarray(offset);

  const key = deriveKey();
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}
