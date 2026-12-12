import { DatabaseSync } from 'node:sqlite';
import {
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseCategory,
  ExpenseFilters,
  ExpenseInput,
} from '@shared/types';
import { assertIsoDate, cleanString, ValidationError, validateExpenseInput } from '@shared/validation';
import { runInTransaction } from '../database/connection';
import { logAudit } from './auditService';

function mapExpense(row: Record<string, unknown>): Expense {
  return {
    id: Number(row.id),
    expenseCode: String(row.expense_code),
    category: row.category as ExpenseCategory,
    description: String(row.description),
    payee: String(row.payee),
    expenseDate: String(row.expense_date),
    amountPaise: Number(row.amount_paise),
    paymentMode: String(row.payment_mode) as Expense['paymentMode'],
    referenceNumber: String(row.reference_number),
    notes: String(row.notes),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function getExpense(db: DatabaseSync, id: number): Expense | null {
  const row = db
    .prepare(
      `SELECT id, expense_code, category, description, payee, expense_date, amount_paise,
              payment_mode, reference_number, notes, created_at, updated_at
       FROM Expenses WHERE id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapExpense(row) : null;
}

export function listExpenses(db: DatabaseSync, filters: ExpenseFilters = {}): Expense[] {
  const startDate = filters.startDate ? assertIsoDate(filters.startDate, 'Start date') : '';
  const endDate = filters.endDate ? assertIsoDate(filters.endDate, 'End date') : '';
  if (startDate && endDate && startDate > endDate) {
    throw new ValidationError('Start date cannot be after end date.');
  }

  const category = filters.category ?? 'All';
  if (category !== 'All' && !EXPENSE_CATEGORIES.includes(category)) {
    throw new ValidationError('Invalid expense category filter.');
  }
  const search = cleanString(filters.search, 200);
  const conditions: string[] = [];
  const params: string[] = [];

  if (startDate) {
    conditions.push('expense_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    conditions.push('expense_date <= ?');
    params.push(endDate);
  }
  if (category !== 'All') {
    conditions.push('category = ?');
    params.push(category);
  }
  if (search) {
    conditions.push(
      `(expense_code LIKE ? OR description LIKE ? OR payee LIKE ? OR reference_number LIKE ? OR notes LIKE ?)`
    );
    const term = `%${search}%`;
    params.push(term, term, term, term, term);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT id, expense_code, category, description, payee, expense_date, amount_paise,
              payment_mode, reference_number, notes, created_at, updated_at
       FROM Expenses ${where}
       ORDER BY expense_date DESC, id DESC`
    )
    .all(...params) as Record<string, unknown>[];
  return rows.map(mapExpense);
}

export function createExpense(db: DatabaseSync, input: ExpenseInput): Expense {
  const valid = validateExpenseInput(input);
  return runInTransaction(db, () => {
    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO Expenses (
          expense_code, category, description, payee, expense_date, amount_paise,
          payment_mode, reference_number, notes, created_at, updated_at
        ) VALUES ('', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        valid.category,
        valid.description,
        valid.payee ?? '',
        valid.expenseDate,
        valid.amountPaise,
        valid.paymentMode,
        valid.referenceNumber ?? '',
        valid.notes ?? '',
        now,
        now
      );
    const id = Number(result.lastInsertRowid);
    const expenseCode = `SKDC-EXP-${String(id).padStart(6, '0')}`;
    db.prepare('UPDATE Expenses SET expense_code = ? WHERE id = ?').run(expenseCode, id);
    logAudit(db, 'Expense', id, 'created', `${valid.category}: ${valid.description}`, valid);

    const expense = getExpense(db, id);
    if (!expense) throw new Error('Created expense record could not be loaded.');
    return expense;
  });
}

export function updateExpense(db: DatabaseSync, id: number, input: ExpenseInput): Expense {
  if (!Number.isInteger(id) || id <= 0) throw new ValidationError('Invalid expense record.');
  const valid = validateExpenseInput(input);
  return runInTransaction(db, () => {
    const before = getExpense(db, id);
    if (!before) throw new Error('Expense record not found.');

    const updatedAt = new Date().toISOString();
    db.prepare(
      `UPDATE Expenses
       SET category = ?, description = ?, payee = ?, expense_date = ?, amount_paise = ?,
           payment_mode = ?, reference_number = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      valid.category,
      valid.description,
      valid.payee ?? '',
      valid.expenseDate,
      valid.amountPaise,
      valid.paymentMode,
      valid.referenceNumber ?? '',
      valid.notes ?? '',
      updatedAt,
      id
    );
    logAudit(db, 'Expense', id, 'updated', `${valid.category}: ${valid.description}`, {
      before,
      after: valid,
    });

    const expense = getExpense(db, id);
    if (!expense) throw new Error('Updated expense record could not be loaded.');
    return expense;
  });
}
