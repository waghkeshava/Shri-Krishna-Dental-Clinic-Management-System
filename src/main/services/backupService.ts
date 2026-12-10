import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {
  BackupFileInfo,
  BackupRestoreResult,
  BackupValidationResult,
} from '@shared/types';
import { ValidationError } from '@shared/validation';
import {
  checkDatabaseIntegrity,
  openClinicDatabase,
} from '../database/connection';
import { CURRENT_SCHEMA_VERSION } from '../database/migrations';
import { logAudit } from './auditService';

function timestampSlug(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}${m}${day}-${hh}${mm}${ss}`;
}

export function listBackups(backupsDir: string): BackupFileInfo[] {
  if (!fs.existsSync(backupsDir)) return [];
  const entries = fs.readdirSync(backupsDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && /\.(db|sqlite)$/i.test(e.name))
    .map((e) => {
      const full = path.join(backupsDir, e.name);
      const stat = fs.statSync(full);
      return {
        fileName: e.name,
        filePath: full,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createBackup(
  db: DatabaseSync,
  backupsDir: string,
  destinationDir?: string,
  prefix = 'dentalclinic-backup'
): BackupFileInfo {
  const targetDir = destinationDir ? path.resolve(destinationDir) : backupsDir;
  fs.mkdirSync(targetDir, { recursive: true });

  const fileName = `${prefix}-${timestampSlug()}.db`;
  const targetFile = path.join(targetDir, fileName);

  // Use SQLite VACUUM INTO for a consistent, WAL-safe, standalone backup file
  db.prepare('VACUUM INTO ?').run(targetFile);

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO Metadata (key, value, updated_at)
     VALUES ('last_backup_at', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(now, now);

  logAudit(db, 'Backup', fileName, 'BACKUP', `Created database backup at ${targetFile}`);

  const stat = fs.statSync(targetFile);
  return {
    fileName,
    filePath: targetFile,
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

export function validateBackupFile(backupFilePath: string): BackupValidationResult {
  if (!backupFilePath || !fs.existsSync(backupFilePath)) {
    return {
      valid: false,
      schemaVersion: null,
      integrityOk: false,
      patientCount: 0,
      billCount: 0,
      paymentCount: 0,
      error: 'Backup file does not exist.',
    };
  }

  let candidate: DatabaseSync | null = null;
  try {
    candidate = new DatabaseSync(backupFilePath, { readOnly: true });
    const integrityOk = checkDatabaseIntegrity(candidate);
    if (!integrityOk) {
      return {
        valid: false,
        schemaVersion: null,
        integrityOk: false,
        patientCount: 0,
        billCount: 0,
        paymentCount: 0,
        error: 'SQLite integrity check failed on backup file.',
      };
    }

    const requiredTables = [
      'Patients',
      'Treatments',
      'TreatmentVisits',
      'Appointments',
      'Bills',
      'Payments',
      'PaymentAllocations',
      'Receipts',
      'Settings',
      'Metadata',
    ];
    const existingTables = new Set(
      (
        candidate
          .prepare("SELECT name FROM sqlite_master WHERE type='table'")
          .all() as { name: string }[]
      ).map((r) => r.name)
    );
    for (const tbl of requiredTables) {
      if (!existingTables.has(tbl)) {
        return {
          valid: false,
          schemaVersion: null,
          integrityOk: true,
          patientCount: 0,
          billCount: 0,
          paymentCount: 0,
          error: `Backup file is missing required table: ${tbl}`,
        };
      }
    }

    const versionRow = candidate
      .prepare("SELECT value FROM Metadata WHERE key = 'schema_version'")
      .get() as { value?: string } | undefined;
    const schemaVersion = versionRow?.value ?? null;
    const numericVersion = schemaVersion ? parseInt(schemaVersion, 10) : 0;
    if (!Number.isInteger(numericVersion) || numericVersion < 1 || numericVersion > CURRENT_SCHEMA_VERSION) {
      return {
        valid: false,
        schemaVersion,
        integrityOk: true,
        patientCount: 0,
        billCount: 0,
        paymentCount: 0,
        error: `Incompatible backup schema version (${schemaVersion ?? 'unknown'}). Supported up to v${CURRENT_SCHEMA_VERSION}.`,
      };
    }

    const patientCount = Number(
      (candidate.prepare('SELECT COUNT(*) as c FROM Patients').get() as { c: number }).c
    );
    const billCount = Number(
      (candidate.prepare('SELECT COUNT(*) as c FROM Bills').get() as { c: number }).c
    );
    const paymentCount = Number(
      (candidate.prepare('SELECT COUNT(*) as c FROM Payments').get() as { c: number }).c
    );

    return {
      valid: true,
      schemaVersion,
      integrityOk: true,
      patientCount,
      billCount,
      paymentCount,
    };
  } catch (err) {
    return {
      valid: false,
      schemaVersion: null,
      integrityOk: false,
      patientCount: 0,
      billCount: 0,
      paymentCount: 0,
      error: err instanceof Error ? err.message : 'Unable to read backup file as SQLite database.',
    };
  } finally {
    try {
      candidate?.close();
    } catch {
      // ignore
    }
  }
}

export function restoreBackup(params: {
  getDb: () => DatabaseSync;
  setDb: (next: DatabaseSync) => void;
  databaseFile: string;
  backupsDir: string;
  backupFilePath: string;
}): BackupRestoreResult {
  const validation = validateBackupFile(params.backupFilePath);
  if (!validation.valid) {
    throw new ValidationError(validation.error || 'Selected backup file is invalid.');
  }

  const currentDb = params.getDb();
  // Step 5: Automatically back up the current database BEFORE restoring
  const safetyBackup = createBackup(currentDb, params.backupsDir, params.backupsDir, 'pre-restore-safety');

  // Checkpoint WAL and close active connection cleanly
  try {
    currentDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {
    // ignore
  }
  currentDb.close();

  // Remove stale WAL/SHM files so the restored DB doesn't replay old WAL frames
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${params.databaseFile}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }

  // Copy backup onto live database (preserving original backup file untouched!)
  fs.copyFileSync(params.backupFilePath, params.databaseFile);

  // Reopen and verify integrity + run any needed migrations
  const restoredDb = openClinicDatabase(params.databaseFile);
  if (!checkDatabaseIntegrity(restoredDb)) {
    throw new ValidationError('Restored database failed post-restore integrity verification.');
  }
  logAudit(
    restoredDb,
    'Backup',
    path.basename(params.backupFilePath),
    'RESTORE',
    `Restored database from ${params.backupFilePath} (safety backup at ${safetyBackup.filePath})`
  );
  params.setDb(restoredDb);

  return {
    restoredFrom: params.backupFilePath,
    safetyBackupPath: safetyBackup.filePath,
    validation,
  };
}
