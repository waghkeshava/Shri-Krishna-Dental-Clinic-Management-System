import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ClinicPaths, ensureClinicPaths } from '../src/main/paths';
import { openClinicDatabase } from '../src/main/database/connection';

export interface TestClinicEnv {
  rootDir: string;
  paths: ClinicPaths;
  db: DatabaseSync;
  setDb: (next: DatabaseSync) => void;
  getDb: () => DatabaseSync;
  cleanup: () => void;
}

export function createTestClinicEnv(): TestClinicEnv {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skdc-test-'));
  const paths = ensureClinicPaths(rootDir);
  let db = openClinicDatabase(paths.databaseFile);

  return {
    rootDir,
    paths,
    get db() {
      return db;
    },
    getDb: () => db,
    setDb: (next: DatabaseSync) => {
      db = next;
    },
    cleanup: () => {
      try {
        db.close();
      } catch {
        // ignore
      }
      fs.rmSync(rootDir, { recursive: true, force: true });
    },
  };
}
