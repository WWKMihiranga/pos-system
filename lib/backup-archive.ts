import { randomUUID } from 'crypto';
import { db } from '@/lib/db';

export type BackupArchiveRecord = {
  id: string;
  fileKey: string;
  fileName: string;
  fileUrl: string;
  sizeBytes: number;
  createdAt: Date;
};

export async function listBackupArchives(): Promise<BackupArchiveRecord[]> {
  if (db.backupArchive?.findMany) {
    return db.backupArchive.findMany({ orderBy: { createdAt: 'desc' } });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (await (db as any).$queryRaw`
    SELECT "id", "fileKey", "fileName", "fileUrl", "sizeBytes", "createdAt"
    FROM "BackupArchive"
    ORDER BY "createdAt" DESC
  `) as BackupArchiveRecord[];

  return rows.map((row) => ({
    ...row,
    createdAt: new Date(row.createdAt),
  }));
}

export async function getBackupArchiveById(id: string): Promise<BackupArchiveRecord | null> {
  if (db.backupArchive?.findUnique) {
    return db.backupArchive.findUnique({ where: { id } });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (await (db as any).$queryRaw`
    SELECT "id", "fileKey", "fileName", "fileUrl", "sizeBytes", "createdAt"
    FROM "BackupArchive"
    WHERE "id" = ${id}
    LIMIT 1
  `) as BackupArchiveRecord[];

  const row = rows[0];
  if (!row) return null;
  return { ...row, createdAt: new Date(row.createdAt) };
}

export async function createBackupArchive(data: {
  fileKey: string;
  fileName: string;
  fileUrl: string;
  sizeBytes: number;
}): Promise<BackupArchiveRecord> {
  if (db.backupArchive?.create) {
    return db.backupArchive.create({ data });
  }

  const id = randomUUID();
  const createdAt = new Date().toISOString();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (db as any).$executeRaw`
    INSERT INTO "BackupArchive" ("id", "fileKey", "fileName", "fileUrl", "sizeBytes", "createdAt")
    VALUES (${id}, ${data.fileKey}, ${data.fileName}, ${data.fileUrl}, ${data.sizeBytes}, ${createdAt})
  `;

  return {
    id,
    ...data,
    createdAt: new Date(createdAt),
  };
}

/**
 * Re-insert a full backup archive record preserving its original id and createdAt.
 * Used during restore to merge back archives that were wiped by the import.
 */
export async function upsertBackupArchive(record: BackupArchiveRecord): Promise<void> {
  if (db.backupArchive?.upsert) {
    await db.backupArchive.upsert({
      where: { id: record.id },
      update: {},
      create: {
        id: record.id,
        fileKey: record.fileKey,
        fileName: record.fileName,
        fileUrl: record.fileUrl,
        sizeBytes: record.sizeBytes,
        createdAt: record.createdAt,
      },
    });
    return;
  }

  const createdAt = record.createdAt.toISOString();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (db as any).$executeRaw`
    INSERT INTO "BackupArchive" ("id", "fileKey", "fileName", "fileUrl", "sizeBytes", "createdAt")
    VALUES (${record.id}, ${record.fileKey}, ${record.fileName}, ${record.fileUrl}, ${record.sizeBytes}, ${createdAt})
    ON CONFLICT ("id") DO NOTHING
  `;
}

export async function deleteBackupArchive(id: string): Promise<void> {
  if (db.backupArchive?.delete) {
    await db.backupArchive.delete({ where: { id } });
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (db as any).$executeRaw`DELETE FROM "BackupArchive" WHERE "id" = ${id}`;
}

export async function findBackupArchivesOlderThan(cutoff: Date): Promise<BackupArchiveRecord[]> {
  if (db.backupArchive?.findMany) {
    return db.backupArchive.findMany({
      where: {
        createdAt: {
          lt: cutoff,
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (await (db as any).$queryRaw`
    SELECT "id", "fileKey", "fileName", "fileUrl", "sizeBytes", "createdAt"
    FROM "BackupArchive"
    WHERE "createdAt" < ${cutoff}
    ORDER BY "createdAt" ASC
  `) as BackupArchiveRecord[];

  return rows.map((row) => ({
    ...row,
    createdAt: new Date(row.createdAt),
  }));
}

export async function deleteBackupArchives(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;

  if (db.backupArchive?.deleteMany) {
    const res = await db.backupArchive.deleteMany({
      where: { id: { in: ids } },
    });
    return res.count;
  }

  let count = 0;
  for (const id of ids) {
    await deleteBackupArchive(id);
    count++;
  }
  return count;
}

