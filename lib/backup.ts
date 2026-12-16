import { db } from '@/lib/db';
import { getStoreSettings, STORE_SETTINGS_ID } from '@/lib/store-settings';
import {
  createBackupArchive,
  deleteBackupArchive,
  findBackupArchivesOlderThan,
  getBackupArchiveById,
  listBackupArchives,
  upsertBackupArchive,
} from '@/lib/backup-archive';
import { decryptBackupPayload, encryptBackupPayload } from '@/lib/backup-crypto';
import {
  deleteUploadedBackup,
  deleteUploadedBackups,
  downloadUploadedBackup,
  uploadEncryptedBackup,
} from '@/lib/backup-upload';
import {
  BACKUP_INTERVAL_OPTIONS,
  backupIntervalMs,
  resolveBackupInterval,
} from '@/lib/backup-interval';
import { hasPermission } from '@/lib/permissions';
import type { UserRole } from '@/types';

export {
  BACKUP_INTERVAL_OPTIONS,
  backupIntervalLabel,
  backupIntervalMs,
  parseBackupInterval,
  resolveBackupInterval,
  type BackupInterval,
} from '@/lib/backup-interval';

/* ------------------------------------------------------------------ */
/*  JSON-based database export / import for PostgreSQL (Neon)          */
/* ------------------------------------------------------------------ */

/** The order matters for foreign-key safety during restore (parents first). */
const TABLE_EXPORT_ORDER = [
  'storeSettings',
  'backupArchive',
  'cashDrawerTray',
  'cashDrawerLog',
  'promoCode',
  'user',
  'category',
  'brand',
  'product',
  'productVariant',
  'pricingTier',
  'stockAdjustment',
  'supplier',
  'purchaseOrder',
  'purchasePayment',
  'materialType',
  'material',
  'purchaseOrderItem',
  'customer',
  'sale',
  'saleItem',
  'saleReturn',
  'saleReturnItem',
  'bankAccount',
  'cheque',
  'wholesalePayment',
  'materialRecipe',
  'materialRecipeItem',
  'materialRecipeRun',
  'materialRecipeRunLine',
  'productionLine',
  'productionLineItem',
  'productionLineOutput',
  'stockTransfer',
] as const;

/** Reverse order for deletion (children first). */
const TABLE_DELETE_ORDER = [...TABLE_EXPORT_ORDER].reverse();

type BackupPayload = {
  version: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
};

/**
 * Export every table from the PostgreSQL database as JSON.
 * DateTime fields are serialised as ISO strings automatically by Prisma.
 */
async function exportDatabaseJson(): Promise<Buffer> {
  const tables: Record<string, unknown[]> = {};

  for (const table of TABLE_EXPORT_ORDER) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const delegate = (db as any)[table];
    if (delegate?.findMany) {
      tables[table] = await delegate.findMany();
    }
  }

  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    tables,
  };

  return Buffer.from(JSON.stringify(payload), 'utf-8');
}

/**
 * Import a JSON backup into the database.
 * Deletes all existing data and re-inserts from the backup.
 * Wrapped in a transaction so a failure rolls everything back.
 */
async function importDatabaseJson(jsonBuffer: Buffer): Promise<void> {
  const raw = jsonBuffer.toString('utf-8');
  const payload: BackupPayload = JSON.parse(raw);

  if (!payload.version || !payload.tables) {
    throw new Error('Invalid backup format — missing version or tables');
  }

  await db.$transaction(async (tx) => {
    // 1) Delete all rows in reverse FK order
    for (const table of TABLE_DELETE_ORDER) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const delegate = (tx as any)[table];
      if (delegate?.deleteMany) {
        await delegate.deleteMany();
      }
    }

    // Products point at a default variant, and a cheque can point at another
    // cheque. Those rows do not exist yet, so the links are applied after insert.
    const productDefaults: { id: string; defaultVariantId: string }[] = [];
    const chequeSources: { id: string; sourceChequeId: string }[] = [];

    // 2) Insert all rows in FK order
    for (const table of TABLE_EXPORT_ORDER) {
      const rows = payload.tables[table];
      if (!rows || rows.length === 0) continue;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const delegate = (tx as any)[table];
      if (!delegate?.create) continue;

      for (const row of rows) {
        // Convert ISO date strings back to Date objects for DateTime fields
        const processed = convertDateStrings(row as Record<string, unknown>);
        if (table === 'product' && typeof processed.defaultVariantId === 'string' && processed.defaultVariantId) {
          productDefaults.push({
            id: String(processed.id),
            defaultVariantId: processed.defaultVariantId,
          });
          processed.defaultVariantId = null;
        }
        if (table === 'cheque' && typeof processed.sourceChequeId === 'string' && processed.sourceChequeId) {
          chequeSources.push({
            id: String(processed.id),
            sourceChequeId: processed.sourceChequeId,
          });
          processed.sourceChequeId = null;
        }
        await delegate.create({ data: processed });
      }
    }

    for (const link of productDefaults) {
      await tx.product.update({
        where: { id: link.id },
        data: { defaultVariantId: link.defaultVariantId },
      });
    }
    for (const link of chequeSources) {
      await tx.cheque.update({
        where: { id: link.id },
        data: { sourceChequeId: link.sourceChequeId },
      });
    }
  }, { maxWait: 20_000, timeout: 120_000 });
}

/** Recursively convert ISO 8601 date strings back to Date objects. */
function convertDateStrings(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string' && isIsoDateString(value)) {
      result[key] = new Date(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
function isIsoDateString(s: string): boolean {
  return ISO_DATE_RE.test(s) && !isNaN(Date.parse(s));
}

/* ------------------------------------------------------------------ */
/*  Public API — same surface as before                               */
/* ------------------------------------------------------------------ */

function backupFileName(now = new Date()) {
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  return `paradent-backup-${stamp}.json.enc`;
}

export type BackupListItem = {
  id: string;
  fileName: string;
  fileUrl: string;
  sizeBytes: number;
  createdAt: string;
};

export function shouldRunScheduledBackup(
  settings: {
    backupInterval?: string | null;
    lastBackupAt?: Date | null;
    updatedAt?: Date;
  },
  now = new Date()
): boolean {
  const interval = resolveBackupInterval(settings.backupInterval);
  const anchor = settings.lastBackupAt ?? settings.updatedAt;
  if (!anchor) return false;
  return now.getTime() - anchor.getTime() >= backupIntervalMs(interval);
}

export async function runDatabaseBackup(): Promise<{ fileName: string; archiveId: string }> {
  const plain = await exportDatabaseJson();
  const encrypted = encryptBackupPayload(plain);
  const fileName = backupFileName();

  const uploaded = await uploadEncryptedBackup(encrypted, fileName);
  const archive = await createBackupArchive({
    fileKey: uploaded.fileKey,
    fileName,
    fileUrl: uploaded.fileUrl,
    sizeBytes: uploaded.sizeBytes,
  });

  const now = new Date();
  await db.storeSettings.upsert({
    where: { id: STORE_SETTINGS_ID },
    update: {
      lastBackupAt: now,
      lastBackupFile: fileName,
    },
    create: {
      id: STORE_SETTINGS_ID,
      lastBackupAt: now,
      lastBackupFile: fileName,
    },
  });

  return { fileName, archiveId: archive.id };
}

export async function maybeRunScheduledBackup(): Promise<{ ran: boolean; fileName?: string }> {
  const settings = await getStoreSettings();
  if (!shouldRunScheduledBackup(settings)) {
    return { ran: false };
  }
  const result = await runDatabaseBackup();
  return { ran: true, fileName: result.fileName };
}

/** Serverless interval check — call when an admin loads the dashboard (or backup settings). */
export async function maybeRunScheduledBackupForAdmin(role: UserRole | undefined) {
  if (!role || !hasPermission(role, 'canManageUsers')) {
    return { ran: false as const };
  }
  try {
    return await maybeRunScheduledBackup();
  } catch (err) {
    console.error('[backup] Scheduled backup check failed', err);
    return { ran: false as const };
  }
}

export async function deleteBackupById(id: string): Promise<void> {
  const archive = await getBackupArchiveById(id);
  if (!archive) {
    throw new Error('Backup not found');
  }
  await deleteUploadedBackup(archive.fileKey);
  await deleteBackupArchive(id);
}

export type PruneBackupsResult = {
  deletedCount: number;
  deletedIds: string[];
  deletedFileNames: string[];
  errors: string[];
};

/**
 * Delete backups older than specified retention days (default: 30 days).
 * Removes both the remote storage files from UploadThing and the database records.
 */
export async function pruneBackupsOlderThan(days: number = 30): Promise<PruneBackupsResult> {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const oldArchives = await findBackupArchivesOlderThan(cutoff);

  if (oldArchives.length === 0) {
    return {
      deletedCount: 0,
      deletedIds: [],
      deletedFileNames: [],
      errors: [],
    };
  }

  const deletedIds: string[] = [];
  const deletedFileNames: string[] = [];
  const errors: string[] = [];

  // Attempt batch delete from UploadThing
  const fileKeys = oldArchives.map((a) => a.fileKey).filter(Boolean);
  if (fileKeys.length > 0) {
    try {
      await deleteUploadedBackups(fileKeys);
    } catch (uploadErr) {
      console.warn(
        '[backup] Batch delete from UploadThing failed, attempting individual delete:',
        uploadErr
      );
      for (const archive of oldArchives) {
        try {
          await deleteUploadedBackup(archive.fileKey);
        } catch (individualErr) {
          console.warn(
            `[backup] Failed to delete file for archive ${archive.id} (${archive.fileName}):`,
            individualErr
          );
        }
      }
    }
  }

  // Delete archive records from database
  for (const archive of oldArchives) {
    try {
      await deleteBackupArchive(archive.id);
      deletedIds.push(archive.id);
      deletedFileNames.push(archive.fileName);
    } catch (dbErr) {
      const msg = dbErr instanceof Error ? dbErr.message : String(dbErr);
      console.error(`[backup] Failed to delete database archive ${archive.id}:`, msg);
      errors.push(`${archive.id}: ${msg}`);
    }
  }

  return {
    deletedCount: deletedIds.length,
    deletedIds,
    deletedFileNames,
    errors,
  };
}

export async function fetchEncryptedBackup(id: string): Promise<{
  encrypted: Buffer;
  fileName: string;
}> {
  const archive = await getBackupArchiveById(id);
  if (!archive) {
    throw new Error('Backup not found');
  }
  const encrypted = await downloadUploadedBackup(archive.fileUrl);
  return { encrypted, fileName: archive.fileName };
}

export async function fetchDecryptedBackupPlain(id: string): Promise<{
  plain: Buffer;
  fileName: string;
}> {
  const archive = await getBackupArchiveById(id);
  if (!archive) {
    throw new Error('Backup not found');
  }
  const encrypted = await downloadUploadedBackup(archive.fileUrl);
  const plain = decryptBackupPayload(encrypted);
  const downloadName = archive.fileName.replace(/\.enc$/i, '') || 'paradent-backup.json';
  return { plain, fileName: downloadName };
}

/**
 * Restore from an uploaded backup file (Buffer).
 * Supports both encrypted (.json.enc / .enc) and decrypted (.json) backup payloads.
 * Validates the payload, preserves current backup archive records, then imports the database.
 */
export async function restoreFromEncryptedBuffer(fileBuffer: Buffer): Promise<void> {
  let plain: Buffer;

  // Check if payload starts with the encrypted magic header "PDNTBK1"
  if (fileBuffer.length >= 7 && fileBuffer.subarray(0, 7).toString('ascii') === 'PDNTBK1') {
    plain = decryptBackupPayload(fileBuffer);
  } else {
    // Treat as plain JSON
    plain = fileBuffer;
  }

  // Validate format before proceeding
  const raw = plain.toString('utf-8');
  let payload: BackupPayload;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error('Invalid backup file — could not parse JSON content');
  }

  if (!payload.version || !payload.tables) {
    throw new Error('Invalid backup format — missing version or tables');
  }

  // Preserve current backup archive records
  const currentArchives = await listBackupArchives();

  await importDatabaseJson(plain);

  // Re-insert any backup archive records lost during restore
  const restoredArchives = await listBackupArchives();
  const restoredIds = new Set(restoredArchives.map((a) => a.id));

  for (const archive of currentArchives) {
    if (!restoredIds.has(archive.id)) {
      try {
        await upsertBackupArchive(archive);
      } catch (err) {
        console.warn(`[backup] Could not re-insert archive record ${archive.id}:`, err);
      }
    }
  }
}

export async function restoreBackupById(id: string): Promise<void> {
  // 1) Save the current backup archive list BEFORE the restore wipes the table.
  //    This ensures backups created after the backup being restored are not lost.
  const currentArchives = await listBackupArchives();

  // 2) Perform the restore (this replaces the backupArchive table with old data)
  const { plain } = await fetchDecryptedBackupPlain(id);
  await importDatabaseJson(plain);

  // 3) Re-insert any backup archive records that were lost during restore.
  //    We upsert by original id to preserve the original createdAt timestamp.
  const restoredArchives = await listBackupArchives();
  const restoredIds = new Set(restoredArchives.map((a) => a.id));

  for (const archive of currentArchives) {
    if (!restoredIds.has(archive.id)) {
      try {
        await upsertBackupArchive(archive);
      } catch (err) {
        // The archive file still exists in remote storage; log but don't fail the restore
        console.warn(`[backup] Could not re-insert archive record ${archive.id}:`, err);
      }
    }
  }
}

export async function getBackupSettingsView(options?: { runScheduled?: boolean }) {
  if (options?.runScheduled !== false) {
    await maybeRunScheduledBackup();
  }

  const settings = await getStoreSettings();
  const archives = await listBackupArchives();
  const backupInterval = resolveBackupInterval(settings.backupInterval);

  const backups: BackupListItem[] = archives.map((a) => ({
    id: a.id,
    fileName: a.fileName,
    fileUrl: a.fileUrl,
    sizeBytes: a.sizeBytes,
    createdAt: a.createdAt.toISOString(),
  }));

  return {
    backupInterval,
    lastBackupAt: settings.lastBackupAt?.toISOString() ?? null,
    lastBackupFile: settings.lastBackupFile ?? null,
    backups,
    intervalOptions: BACKUP_INTERVAL_OPTIONS,
    storageConfigured: Boolean(process.env.UPLOADTHING_TOKEN?.trim()),
    encryptionConfigured: Boolean(process.env.BACKUP_ENCRYPTION_KEY?.trim()),
  };
}
