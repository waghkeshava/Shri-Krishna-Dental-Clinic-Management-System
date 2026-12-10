import { DatabaseSync } from 'node:sqlite';
import { Adjustment, AdjustmentInput, Bill, BillInput } from '@shared/types';
import { cleanString, validateAdjustmentInput, validateBillInput, ValidationError } from '@shared/validation';
import { runInTransaction } from '../database/connection';
import { logAudit } from './auditService';

function mapBill(db: DatabaseSync, r: Record<string, unknown>): Bill {
  const id = Number(r.id);
  const finalAmountPaise = Number(r.final_amount_paise);

  const adjDelta = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN adjustment_type = 'CorrectionAdd' THEN amount_paise ELSE -amount_paise END), 0) as d
           FROM Adjustments WHERE bill_id = ?`
        )
        .get(id) as { d: number }
    ).d
  );
  const effectiveBillAmountPaise = Math.max(0, finalAmountPaise + adjDelta);

  const grossAllocatedPaise = Number(
    (
      db
        .prepare('SELECT COALESCE(SUM(allocated_amount_paise), 0) as a FROM PaymentAllocations WHERE bill_id = ?')
        .get(id) as { a: number }
    ).a
  );
  const refundedPaise = Number(
    (
      db
        .prepare(
          "SELECT COALESCE(SUM(amount_paise), 0) as r FROM Refunds WHERE bill_id = ? AND refund_source = 'AllocatedBillPayment'"
        )
        .get(id) as { r: number }
    ).r
  );
  const totalPaidPaise = grossAllocatedPaise - refundedPaise;
  const outstandingBalancePaise = Math.max(0, effectiveBillAmountPaise - totalPaidPaise);

  return {
    id,
    billNumber: String(r.bill_number),
    patientId: Number(r.patient_id),
    patientName: String(r.patient_name ?? ''),
    patientCode: String(r.patient_code ?? ''),
    patientMobile: String(r.patient_mobile ?? ''),
    treatmentId: Number(r.treatment_id),
    treatmentCode: String(r.treatment_code ?? ''),
    treatmentName: String(r.treatment_name ?? ''),
    doctorName: String(r.doctor_name ?? ''),
    billDate: String(r.bill_date),
    treatmentAmountPaise: Number(r.treatment_amount_paise),
    discountPaise: Number(r.discount_paise),
    finalAmountPaise,
    adjustmentDeltaPaise: adjDelta,
    effectiveBillAmountPaise,
    grossAllocatedPaise,
    refundedPaise,
    totalPaidPaise,
    outstandingBalancePaise,
    notes: String(r.notes ?? ''),
    isVoid: Number(r.is_void) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function listBills(
  db: DatabaseSync,
  filters: { patientId?: number; treatmentId?: number; search?: string; onlyOutstanding?: boolean } = {}
): Bill[] {
  let sql = `
    SELECT b.*, p.name as patient_name, p.patient_code as patient_code, p.mobile as patient_mobile,
           t.treatment_code as treatment_code, t.treatment_name as treatment_name, t.doctor_name as doctor_name
    FROM Bills b
    JOIN Patients p ON p.id = b.patient_id
    JOIN Treatments t ON t.id = b.treatment_id
    WHERE b.is_void = 0
  `;
  const params: (string | number)[] = [];
  if (filters.patientId) {
    sql += ' AND b.patient_id = ?';
    params.push(filters.patientId);
  }
  if (filters.treatmentId) {
    sql += ' AND b.treatment_id = ?';
    params.push(filters.treatmentId);
  }
  if (filters.search?.trim()) {
    const like = `%${filters.search.trim()}%`;
    sql += ' AND (b.bill_number LIKE ? OR p.name LIKE ? OR p.patient_code LIKE ? OR t.treatment_name LIKE ? OR t.treatment_code LIKE ?)';
    params.push(like, like, like, like, like);
  }
  sql += ' ORDER BY b.id DESC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  const mapped = rows.map((r) => mapBill(db, r));
  if (filters.onlyOutstanding) {
    return mapped.filter((b) => b.outstandingBalancePaise > 0);
  }
  return mapped;
}

export function getBill(db: DatabaseSync, billId: number): Bill | null {
  const row = db
    .prepare(
      `SELECT b.*, p.name as patient_name, p.patient_code as patient_code, p.mobile as patient_mobile,
              t.treatment_code as treatment_code, t.treatment_name as treatment_name, t.doctor_name as doctor_name
       FROM Bills b
       JOIN Patients p ON p.id = b.patient_id
       JOIN Treatments t ON t.id = b.treatment_id
       WHERE b.id = ?`
    )
    .get(billId) as Record<string, unknown> | undefined;
  return row ? mapBill(db, row) : null;
}

export function createBill(db: DatabaseSync, input: BillInput): Bill {
  const valid = validateBillInput(input);

  const treatment = db
    .prepare('SELECT id, patient_id, treatment_code, treatment_name FROM Treatments WHERE id = ?')
    .get(valid.treatmentId) as
    | { id: number; patient_id: number; treatment_code: string; treatment_name: string }
    | undefined;
  if (!treatment) throw new ValidationError('Selected treatment does not exist.');
  if (treatment.patient_id !== valid.patientId) {
    throw new ValidationError('Selected treatment does not belong to the specified patient.');
  }

  const existingBill = db
    .prepare('SELECT id, bill_number FROM Bills WHERE treatment_id = ? AND is_void = 0')
    .get(valid.treatmentId) as { id: number; bill_number: string } | undefined;
  if (existingBill) {
    throw new ValidationError(
      `Treatment ${treatment.treatment_code} already has bill ${existingBill.bill_number}. Every treatment has its own single bill.`
    );
  }

  const finalAmountPaise = valid.treatmentAmountPaise - (valid.discountPaise ?? 0);
  const now = new Date().toISOString();

  const billId = runInTransaction(db, () => {
    const nextNum = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Bills').get() as { nxt: number }).nxt
    );
    const billNumber = `SKDC-B-${String(nextNum).padStart(4, '0')}`;

    const res = db
      .prepare(
        `INSERT INTO Bills (
          bill_number, patient_id, treatment_id, bill_date,
          treatment_amount_paise, discount_paise, final_amount_paise,
          notes, is_void, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        billNumber,
        valid.patientId,
        valid.treatmentId,
        valid.billDate,
        valid.treatmentAmountPaise,
        valid.discountPaise ?? 0,
        finalAmountPaise,
        valid.notes ?? '',
        now,
        now
      );
    const id = Number(res.lastInsertRowid);
    logAudit(
      db,
      'Bill',
      billNumber,
      'CREATE',
      `Generated bill ${billNumber} for ${treatment.treatment_name} (${treatment.treatment_code}), Final Amount: ${finalAmountPaise} paise`
    );
    return id;
  });

  return getBill(db, billId)!;
}

export function updateBillNotes(db: DatabaseSync, billId: number, notes: string): Bill {
  const existing = getBill(db, billId);
  if (!existing) throw new ValidationError('Bill not found.');
  const now = new Date().toISOString();
  db.prepare('UPDATE Bills SET notes = ?, updated_at = ? WHERE id = ?').run(
    cleanString(notes, 1000),
    now,
    billId
  );
  return getBill(db, billId)!;
}

export function listAdjustments(
  db: DatabaseSync,
  filters: { billId?: number; patientId?: number } = {}
): Adjustment[] {
  let sql = `
    SELECT a.*, p.name as patient_name, b.bill_number as bill_number, t.treatment_name as treatment_name
    FROM Adjustments a
    JOIN Patients p ON p.id = a.patient_id
    JOIN Bills b ON b.id = a.bill_id
    JOIN Treatments t ON t.id = a.treatment_id
    WHERE 1=1
  `;
  const params: number[] = [];
  if (filters.billId) {
    sql += ' AND a.bill_id = ?';
    params.push(filters.billId);
  }
  if (filters.patientId) {
    sql += ' AND a.patient_id = ?';
    params.push(filters.patientId);
  }
  sql += ' ORDER BY a.id DESC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    adjustmentCode: String(r.adjustment_code),
    patientId: Number(r.patient_id),
    patientName: String(r.patient_name ?? ''),
    billId: Number(r.bill_id),
    billNumber: String(r.bill_number ?? ''),
    treatmentId: Number(r.treatment_id),
    treatmentName: String(r.treatment_name ?? ''),
    adjustmentDate: String(r.adjustment_date),
    adjustmentType: String(r.adjustment_type) as Adjustment['adjustmentType'],
    amountPaise: Number(r.amount_paise),
    reason: String(r.reason),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function createAdjustment(db: DatabaseSync, input: AdjustmentInput): Adjustment {
  const valid = validateAdjustmentInput(input);
  const bill = getBill(db, valid.billId);
  if (!bill) throw new ValidationError('Bill not found.');

  const delta = valid.adjustmentType === 'CorrectionAdd' ? valid.amountPaise : -valid.amountPaise;
  const newEffective = bill.effectiveBillAmountPaise + delta;
  if (newEffective < bill.totalPaidPaise) {
    throw new ValidationError(
      'Adjustment would reduce bill amount below net payments already allocated. Record a refund first if returning funds.'
    );
  }

  const now = new Date().toISOString();
  const adjId = runInTransaction(db, () => {
    const nextNum = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Adjustments').get() as { nxt: number }).nxt
    );
    const code = `SKDC-ADJ-${String(nextNum).padStart(4, '0')}`;

    const res = db
      .prepare(
        `INSERT INTO Adjustments (
          adjustment_code, patient_id, bill_id, treatment_id, adjustment_date,
          adjustment_type, amount_paise, reason, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        bill.patientId,
        bill.id,
        bill.treatmentId,
        valid.adjustmentDate,
        valid.adjustmentType,
        valid.amountPaise,
        valid.reason,
        valid.notes ?? '',
        now
      );

    logAudit(
      db,
      'Adjustment',
      code,
      'CREATE',
      `Created ${valid.adjustmentType} (${code}) on bill ${bill.billNumber}: ${valid.amountPaise} paise (${valid.reason})`
    );
    return Number(res.lastInsertRowid);
  });

  return listAdjustments(db, { billId: bill.id }).find((a) => a.id === adjId)!;
}
