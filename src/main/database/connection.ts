import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from './migrations';
import { seedDatabase } from './seed';

const txDepthMap = new WeakMap<DatabaseSync, number>();

export function openClinicDatabase(dbPath: string): DatabaseSync {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  runMigrations(db);
  seedDatabase(db);
  return db;
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  const depth = txDepthMap.get(db) ?? 0;
  const savepoint = `sp_${depth}`;

  if (depth === 0) {
    db.exec('BEGIN IMMEDIATE');
  } else {
    db.exec(`SAVEPOINT ${savepoint}`);
  }

  txDepthMap.set(db, depth + 1);
  try {
    const result = fn();
    if (depth === 0) {
      db.exec('COMMIT');
    } else {
      db.exec(`RELEASE SAVEPOINT ${savepoint}`);
    }
    return result;
  } catch (err) {
    try {
      if (depth === 0) {
        db.exec('ROLLBACK');
      } else {
        db.exec(`ROLLBACK TO SAVEPOINT ${savepoint}`);
        db.exec(`RELEASE SAVEPOINT ${savepoint}`);
      }
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    txDepthMap.set(db, depth);
  }
}

export function checkDatabaseIntegrity(db: DatabaseSync): boolean {
  const row = db.prepare('PRAGMA integrity_check;').get() as Record<string, unknown> | undefined;
  if (!row) return false;
  const val = Object.values(row)[0];
  return val === 'ok';
}
