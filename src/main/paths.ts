import path from 'node:path';
import fs from 'node:fs';

export interface ClinicPaths {
  rootDir: string;
  databaseDir: string;
  databaseFile: string;
  backupsDir: string;
  receiptsDir: string;
  exportsDir: string;
  logsDir: string;
  assetsDir: string;
}

export function resolveClinicDataRoot(customRoot?: string): string {
  if (customRoot) return path.resolve(customRoot);
  if (process.env.DENTAL_CLINIC_DATA_DIR) {
    return path.resolve(process.env.DENTAL_CLINIC_DATA_DIR);
  }
  const localAppData =
    process.env.LOCALAPPDATA ||
    path.join(process.env.USERPROFILE || process.cwd(), 'AppData', 'Local');
  return path.join(localAppData, 'DentalClinic');
}

export function ensureClinicPaths(customRoot?: string): ClinicPaths {
  const rootDir = resolveClinicDataRoot(customRoot);
  const databaseDir = path.join(rootDir, 'database');
  const databaseFile = path.join(databaseDir, 'dentalclinic.db');
  const backupsDir = path.join(rootDir, 'backups');
  const receiptsDir = path.join(rootDir, 'receipts');
  const exportsDir = path.join(rootDir, 'exports');
  const logsDir = path.join(rootDir, 'logs');
  const assetsDir = path.join(rootDir, 'assets');

  for (const dir of [rootDir, databaseDir, backupsDir, receiptsDir, exportsDir, logsDir, assetsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return {
    rootDir,
    databaseDir,
    databaseFile,
    backupsDir,
    receiptsDir,
    exportsDir,
    logsDir,
    assetsDir,
  };
}
