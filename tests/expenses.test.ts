import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createExpense, listExpenses, updateExpense } from '../src/main/services/expenseService';
import { CURRENT_SCHEMA_VERSION, runMigrations } from '../src/main/database/migrations';
import { ExpenseInput, rupeesToPaise } from '../src/shared/types';
import { createTestClinicEnv, TestClinicEnv } from './helpers';

describe('Clinic Expenses', () => {
  let env: TestClinicEnv;

  beforeEach(() => {
    env = createTestClinicEnv();
  });

  afterEach(() => {
    env.cleanup();
  });

  it('records, filters, edits, and audits clinic operating expenses', () => {
    const maintenance = createExpense(env.db, {
      category: 'Maintenance',
      description: 'Air conditioner repair',
      payee: 'Local technician',
      expenseDate: '2026-12-01',
      amountPaise: rupeesToPaise(1800),
      paymentMode: 'UPI',
      referenceNumber: 'UPI-EXP-01',
    });
    createExpense(env.db, {
      category: 'Assistant Wages',
      description: 'Weekly wages',
      payee: 'Meena Patil',
      expenseDate: '2026-12-05',
      amountPaise: rupeesToPaise(2500),
      paymentMode: 'Cash',
    });
    createExpense(env.db, {
      category: 'Tools & Equipment',
      description: 'Dental mirror set',
      expenseDate: '2026-11-30',
      amountPaise: rupeesToPaise(600),
      paymentMode: 'Cash',
    });

    expect(maintenance.expenseCode).toBe('SKDC-EXP-000001');
    expect(listExpenses(env.db, {
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      category: 'Assistant Wages',
      search: 'Meena',
    })).toHaveLength(1);
    expect(listExpenses(env.db, { startDate: '2026-12-01', endDate: '2026-12-31' })).toHaveLength(2);

    const updated = updateExpense(env.db, maintenance.id, {
      category: 'Materials',
      description: 'Clinic cleaning supplies',
      payee: 'Medical supplier',
      expenseDate: '2026-12-02',
      amountPaise: rupeesToPaise(1950),
      paymentMode: 'Bank Transfer',
      notes: 'Monthly stock',
    });
    expect(updated.expenseCode).toBe(maintenance.expenseCode);
    expect(updated.amountPaise).toBe(rupeesToPaise(1950));

    const auditRows = env.db
      .prepare(`SELECT action FROM AuditLogs WHERE entity_type = 'Expense' AND entity_id = ? ORDER BY id`)
      .all(String(maintenance.id)) as { action: string }[];
    expect(auditRows.map((row) => row.action)).toEqual(['created', 'updated']);
  });

  it('rejects invalid expenses and invalid date ranges', () => {
    const invalidStaffExpense: ExpenseInput = {
      category: 'Sweeper Wages',
      description: 'Monthly wages',
      expenseDate: '2026-12-01',
      amountPaise: rupeesToPaise(1000),
      paymentMode: 'Cash',
    };
    expect(() => createExpense(env.db, invalidStaffExpense)).toThrow(/staff member name/i);
    expect(() =>
      createExpense(env.db, {
        ...invalidStaffExpense,
        category: 'Maintenance',
        payee: '',
        amountPaise: 0,
      })
    ).toThrow(/positive/i);
    expect(() =>
      listExpenses(env.db, { startDate: '2026-12-31', endDate: '2026-12-01' })
    ).toThrow(/start date/i);
  });
});

describe('Expense database migration', () => {
  it('upgrades an existing schema-v1 database without replacing its data', () => {
    const db = new DatabaseSync(':memory:');
    try {
      db.exec(`
        CREATE TABLE Metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
        INSERT INTO Metadata (key, value, updated_at) VALUES ('schema_version', '1', '2026-01-01T00:00:00.000Z');
        CREATE TABLE Patients (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
        INSERT INTO Patients (id, name) VALUES (7, 'Existing patient');
      `);

      runMigrations(db);

      expect(CURRENT_SCHEMA_VERSION).toBe(2);
      expect(
        db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Expenses'`).get()
      ).toBeTruthy();
      expect(db.prepare('SELECT name FROM Patients WHERE id = 7').get()).toEqual({
        name: 'Existing patient',
      });
      expect(
        db.prepare(`SELECT value FROM Metadata WHERE key = 'schema_version'`).get()
      ).toEqual({ value: '2' });
    } finally {
      db.close();
    }
  });
});
