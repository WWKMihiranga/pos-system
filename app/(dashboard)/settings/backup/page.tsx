'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Database, CheckCircle, HardDriveDownload, Trash2, RotateCcw, Download, Upload } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAppRole } from '@/hooks/use-app-role';
import { hasPermission } from '@/lib/permissions';
import { formatDateOnly } from '@/lib/datetime';

import { useConfirm } from '@/components/ui/ConfirmDialog';
type BackupListItem = {
  id: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function BackupSettingsPage() {
  const confirmAction = useConfirm();
  const { role, isLoading: roleLoading } = useAppRole();
  const canManage = role ? hasPermission(role, 'canManageUsers') : false;

  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [backups, setBackups] = useState<BackupListItem[]>([]);
  const [storageConfigured, setStorageConfigured] = useState(true);
  const [encryptionConfigured, setEncryptionConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [runningBackup, setRunningBackup] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [uploadRestoring, setUploadRestoring] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const applyPayload = (data: Record<string, unknown>) => {
    setLastBackupAt(typeof data.lastBackupAt === 'string' ? data.lastBackupAt : null);
    if (Array.isArray(data.backups)) setBackups(data.backups as BackupListItem[]);
    if (typeof data.storageConfigured === 'boolean') setStorageConfigured(data.storageConfigured);
    if (typeof data.encryptionConfigured === 'boolean') {
      setEncryptionConfigured(data.encryptionConfigured);
    }
  };

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/settings/backup');
      const data = await res.json();
      if (data.success) applyPayload(data);
      else setError(data.error || 'Failed to load backup settings');
    } catch {
      setError('Failed to load backup settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canManage) void loadSettings();
    else if (!roleLoading) setLoading(false);
  }, [canManage, loadSettings, roleLoading]);

  const handleBackupNow = async () => {
    setRunningBackup(true);
    setError(null);
    try {
      const res = await fetch('/api/settings/backup', { method: 'POST' });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Backup failed');
      applyPayload(data);
      setToast(`Backup uploaded: ${data.fileName as string}`);
      setTimeout(() => setToast(null), 4000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Backup failed');
    } finally {
      setRunningBackup(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!(await confirmAction({ title: 'Delete this backup from UploadThing? This cannot be undone.', tone: 'danger', confirmLabel: 'Delete' }))) return;
    setActionId(id);
    setError(null);
    try {
      const res = await fetch(`/api/settings/backup/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Delete failed');
      applyPayload(data);
      setToast('Backup deleted');
      setTimeout(() => setToast(null), 3000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setActionId(null);
    }
  };

  const handleRestore = async (id: string) => {
    if (
      !(await confirmAction({
        title: 'Restore replaces the live SQLite database with this backup. Continue? You should restart the server after restore.',
        tone: 'danger',
        confirmLabel: 'Restore',
      }))
    ) {
      return;
    }
    setActionId(id);
    setError(null);
    try {
      const res = await fetch(`/api/settings/backup/${id}/restore`, { method: 'POST' });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Restore failed');
      setToast(data.message as string);
      setTimeout(() => setToast(null), 6000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setActionId(null);
    }
  };

  const handleDownload = (id: string) => {
    window.location.href = `/api/settings/backup/${id}/download`;
  };

  const handleUploadRestore = async () => {
    if (!selectedFile) return;
    if (
      !(await confirmAction({
        title: 'Restore replaces the entire live database with the uploaded backup file. This cannot be undone. Continue?',
        tone: 'danger',
        confirmLabel: 'Restore',
      }))
    ) {
      return;
    }
    setUploadRestoring(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      const res = await fetch('/api/settings/backup/upload-restore', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Restore from file failed');
      setToast(data.message as string);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTimeout(() => setToast(null), 6000);
      // Reload the backup list to reflect the restored state
      await loadSettings();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Restore from file failed');
    } finally {
      setUploadRestoring(false);
    }
  };

  if (roleLoading || loading) {
    return <div className="p-6 text-sm text-text-secondary">Loading backup settings…</div>;
  }

  if (!canManage) {
    return (
      <div className="p-6 text-sm text-text-secondary">
        Backup settings are available to system administrators only.
      </div>
    );
  }

  const configOk = storageConfigured && encryptionConfigured;

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title="Database backup"
        subtitle="Encrypted database snapshots stored securely on UploadThing"
      />

      {toast && (
        <div className="bg-surface border border-border border-l-[3px] border-l-ok text-text-primary text-xs font-semibold px-4 py-3 rounded-md flex items-center gap-2 [&>svg]:text-ok">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="bg-danger-soft border border-danger-soft-border text-danger text-xs font-semibold px-4 py-3 rounded-sm">
          {error}
        </div>
      )}

      {!configOk && (
        <div className="bg-canvas border border-border text-text-secondary text-xs px-4 py-3 rounded-sm space-y-1">
          <p className="font-semibold text-text-primary">Environment setup required</p>
          {!encryptionConfigured && (
            <p>
              Set <span className="font-mono">BACKUP_ENCRYPTION_KEY</span> in{' '}
              <span className="font-mono">.env</span> (long random passphrase).
            </p>
          )}
          {!storageConfigured && (
            <p>
              Set <span className="font-mono">UPLOADTHING_TOKEN</span> for cloud storage.
            </p>
          )}
        </div>
      )}

      <Card className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
              <HardDriveDownload className="w-4 h-4 text-text-secondary" /> Database snapshot
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Create an encrypted snapshot of the database and upload it directly to cloud storage.
            </p>
          </div>
          {lastBackupAt && (
            <p className="text-2xs text-text-tertiary shrink-0">
              Last backup: {formatDateOnly(lastBackupAt)}
            </p>
          )}
        </div>
        <Button type="button" onClick={handleBackupNow} disabled={runningBackup || !configOk}>
          <Database className="w-4 h-4" />
          {runningBackup ? 'Backing up…' : 'Backup now'}
        </Button>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="border-b border-border pb-3">
          <h2 className="font-semibold text-sm text-text-primary flex items-center gap-2">
            <Upload className="w-4 h-4 text-text-secondary" /> Restore from file
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Upload an encrypted backup file (<span className="font-mono">.json.enc</span>) or database export (<span className="font-mono">.json</span>) to restore the database.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="backup-file-upload" className="block text-xs font-medium text-text-secondary mb-1">
              Select backup file
            </label>
            <input
              ref={fileInputRef}
              id="backup-file-upload"
              type="file"
              accept=".enc,.json,.json.enc"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              disabled={uploadRestoring}
              className="block w-full text-xs text-text-primary file:mr-3 file:py-1.5 file:px-3 file:rounded-sm file:border file:border-border file:text-xs file:font-medium file:bg-canvas file:text-text-primary hover:file:bg-surface-hover file:cursor-pointer disabled:opacity-50"
            />
            {selectedFile && (
              <p className="text-2xs text-text-tertiary mt-1 truncate">
                {selectedFile.name} · {formatBytes(selectedFile.size)}
              </p>
            )}
          </div>
          <Button
            type="button"
            onClick={handleUploadRestore}
            disabled={!selectedFile || uploadRestoring}
            className="shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            {uploadRestoring ? 'Restoring…' : 'Restore from file'}
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="p-4 border-b border-border">
          <h2 className="font-semibold text-sm text-text-primary">Stored backups</h2>
          <p className="text-2xs text-text-tertiary mt-1">Encrypted at rest on UploadThing</p>
        </div>
        {backups.length === 0 ? (
          <p className="p-6 text-sm text-text-secondary">No backups yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {backups.map((b) => (
              <li
                key={b.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs text-text-primary truncate">{b.fileName}</p>
                  <p className="text-2xs text-text-tertiary tabular-nums mt-0.5">
                    {formatDateOnly(b.createdAt)} · {formatBytes(b.sizeBytes)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={actionId === b.id}
                    onClick={() => handleDownload(b.id)}
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={actionId === b.id}
                    onClick={() => handleRestore(b.id)}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restore
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={actionId === b.id}
                    onClick={() => handleDelete(b.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-danger" /> Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
