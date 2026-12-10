import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  FolderOpen,
  HardDriveDownload,
  RotateCcw,
  ShieldCheck,
  Usb,
} from 'lucide-react';
import { BackupFileInfo, BackupValidationResult, ClinicSettings } from '@shared/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { formatBytes, formatDate } from '../utils/format';
import { useToast } from '../components/Toast';

interface BackupRestorePageProps {
  settings: ClinicSettings | null;
  onDataChanged: () => void;
}

export const BackupRestorePage: React.FC<BackupRestorePageProps> = ({
  settings,
  onDataChanged,
}) => {
  const toast = useToast();
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [backupsDir, setBackupsDir] = useState('');
  const [databaseFile, setDatabaseFile] = useState('');
  const [customFolder, setCustomFolder] = useState('');
  const [busy, setBusy] = useState(false);

  const [selectedRestorePath, setSelectedRestorePath] = useState('');
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, paths] = await Promise.all([
        window.clinicApi.backup.list(),
        window.clinicApi.settings.getSystemPaths(),
      ]);
      setBackups(list);
      setBackupsDir(paths.backupsDir);
      setDatabaseFile(paths.databaseFile);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load backup list');
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateBackup = async (destDir?: string) => {
    setBusy(true);
    try {
      const info = await window.clinicApi.backup.create(destDir);
      toast.success(`Backup created safely: ${info.filePath}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Backup failed');
    } finally {
      setBusy(false);
    }
  };

  const handleChooseCustomBackupFolder = async () => {
    const folder = await window.clinicApi.backup.chooseFolder();
    if (folder) {
      setCustomFolder(folder);
      await handleCreateBackup(folder);
    }
  };

  const handleSelectRestoreFile = async (presetPath?: string) => {
    const target = presetPath || (await window.clinicApi.backup.selectFile());
    if (!target) return;
    setSelectedRestorePath(target);
    try {
      const res = await window.clinicApi.backup.validate(target);
      setValidation(res);
      if (!res.valid) {
        toast.error(res.error || 'Selected backup file failed validation');
      } else {
        toast.success('Backup file validated and ready to restore');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to validate backup file');
    }
  };

  const executeRestore = async () => {
    setConfirmRestore(false);
    if (!selectedRestorePath) return;
    setBusy(true);
    try {
      const result = await window.clinicApi.backup.restore(selectedRestorePath);
      toast.success(
        `Database restored successfully! Automatic safety backup saved to ${result.safetyBackupPath}`
      );
      setSelectedRestorePath('');
      setValidation(null);
      await load();
      onDataChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Database restore failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Storage Info */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-teal-600" />
            Protected Clinic Data Storage (WAL-Safe SQLite)
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Live Database: <span className="font-mono text-slate-700">{databaseFile}</span>
          </p>
          <p className="text-xs text-slate-500">
            Default Backup Folder: <span className="font-mono text-slate-700">{backupsDir}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Create Backup Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 border border-teal-100">
              <HardDriveDownload className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Create Database Backup</h3>
              <p className="text-xs text-slate-500">
                Uses SQLite VACUUM INTO to capture all patients, treatments, bills, payments, receipts, settings &amp; logs.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              disabled={busy}
              onClick={() => handleCreateBackup()}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50"
            >
              <DatabaseBackup className="h-4 w-4" />
              Save to Clinic Backups
            </button>
            <button
              disabled={busy}
              onClick={handleChooseCustomBackupFolder}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 disabled:opacity-50"
            >
              <Usb className="h-4 w-4" />
              Save to Computer / USB Drive...
            </button>
          </div>

          {customFolder && (
            <p className="text-xs text-slate-500">
              Last custom backup destination: <span className="font-mono">{customFolder}</span>
            </p>
          )}
        </div>

        {/* Restore Backup Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700 border border-amber-100">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Restore from Backup</h3>
              <p className="text-xs text-slate-500">
                Validates integrity &amp; schema compatibility, auto-backs up your current database first, and preserves your backup file.
              </p>
            </div>
          </div>

          <button
            disabled={busy}
            onClick={() => handleSelectRestoreFile()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <FolderOpen className="h-4 w-4 text-teal-600" />
            Select .db or .sqlite Backup File...
          </button>

          {selectedRestorePath && validation && (
            <div
              className={`rounded-xl border p-4 text-xs space-y-2 ${
                validation.valid
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                {validation.valid ? 'Backup File Verified & Compatible' : 'Backup Validation Failed'}
              </div>
              <div className="font-mono break-all text-[11px]">{selectedRestorePath}</div>
              {validation.valid ? (
                <>
                  <div>
                    Schema Version: <strong>v{validation.schemaVersion}</strong> &bull; Integrity:{' '}
                    <strong>OK</strong>
                  </div>
                  <div>
                    Records: <strong>{validation.patientCount}</strong> Patients,{' '}
                    <strong>{validation.billCount}</strong> Bills,{' '}
                    <strong>{validation.paymentCount}</strong> Payments
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => setConfirmRestore(true)}
                    className="mt-2 px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                  >
                    Restore This Database Now
                  </button>
                </>
              ) : (
                <div>Error: {validation.error}</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Existing Backups Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/60 text-xs font-bold uppercase tracking-wider text-slate-600">
          Saved Local Backups ({backups.length})
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
              <th className="text-left px-4 py-3">File Name</th>
              <th className="text-left px-4 py-3">Created</th>
              <th className="text-right px-4 py-3">Size</th>
              <th className="text-right px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {backups.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                  No backups created yet. Click &ldquo;Save to Clinic Backups&rdquo; above to create your first backup.
                </td>
              </tr>
            ) : (
              backups.map((b) => (
                <tr key={b.filePath} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-800">{b.fileName}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {formatDate(b.createdAt.slice(0, 10), settings)} {b.createdAt.slice(11, 19)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-slate-600">{formatBytes(b.sizeBytes)}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleSelectRestoreFile(b.filePath)}
                      className="px-3 py-1 rounded-lg bg-sky-50 text-sky-700 text-xs font-semibold hover:bg-sky-100"
                    >
                      Validate &amp; Restore
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={confirmRestore}
        title="Confirm Database Restore"
        message={`Are you sure you want to restore the clinic database from:\n${selectedRestorePath}\n\nYour current database will be automatically backed up to the backups folder before restoring, and your original backup file will remain untouched.`}
        confirmLabel="Yes, Restore Database"
        variant="warning"
        onConfirm={executeRestore}
        onCancel={() => setConfirmRestore(false)}
      />
    </div>
  );
};
