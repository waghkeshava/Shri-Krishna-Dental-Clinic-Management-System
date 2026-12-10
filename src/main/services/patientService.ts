import { DatabaseSync } from 'node:sqlite';
import {
  DuplicatePatientMatch,
  Patient,
  PatientInput,
  PatientWithFinancials,
} from '@shared/types';
import { validatePatientInput, ValidationError } from '@shared/validation';
import { runInTransaction } from '../database/connection';
import { logAudit } from './auditService';

function mapPatient(r: Record<string, unknown>): Patient {
  return {
    id: Number(r.id),
    patientCode: String(r.patient_code),
    name: String(r.name),
    mobile: String(r.mobile ?? ''),
    age: r.age === null || r.age === undefined ? null : Number(r.age),
    dob: String(r.dob ?? ''),
    gender: String(r.gender ?? ''),
    address: String(r.address ?? ''),
    email: String(r.email ?? ''),
    medicalHistory: String(r.medical_history ?? ''),
    allergies: String(r.allergies ?? ''),
    notes: String(r.notes ?? ''),
    isArchived: Number(r.is_archived) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function checkDuplicatePatients(
  db: DatabaseSync,
  input: { name?: string; mobile?: string; dob?: string; email?: string },
  excludePatientId?: number
): DuplicatePatientMatch[] {
  const matches: DuplicatePatientMatch[] = [];
  const seen = new Set<number>();
  const allRows = db.prepare('SELECT * FROM Patients').all() as Record<string, unknown>[];

  const targetPhone = normalizePhone(input.mobile ?? '');
  const targetName = (input.name ?? '').trim().toLowerCase();
  const targetDob = (input.dob ?? '').trim();
  const targetEmail = (input.email ?? '').trim().toLowerCase();

  for (const row of allRows) {
    const id = Number(row.id);
    if (excludePatientId && id === excludePatientId) continue;

    const p = mapPatient(row);
    const reasons: string[] = [];

    const rowPhone = normalizePhone(p.mobile);
    if (targetPhone.length >= 7 && rowPhone && rowPhone === targetPhone) {
      reasons.push(`Matching mobile number (${p.mobile})`);
    }
    if (targetEmail && p.email && p.email.toLowerCase() === targetEmail) {
      reasons.push(`Matching email (${p.email})`);
    }
    if (targetName && p.name.toLowerCase() === targetName && targetDob && p.dob === targetDob) {
      reasons.push(`Matching name and date of birth (${p.dob})`);
    } else if (targetName && p.name.toLowerCase() === targetName && !targetPhone && !targetDob) {
      reasons.push(`Exact name match (${p.name})`);
    }

    if (reasons.length > 0 && !seen.has(id)) {
      seen.add(id);
      matches.push({ patient: p, matchReason: reasons.join('; ') });
    }
  }

  return matches;
}

function computePatientFinancials(db: DatabaseSync, patientId: number) {
  const bills = db
    .prepare(
      `SELECT id, final_amount_paise FROM Bills WHERE patient_id = ? AND is_void = 0`
    )
    .all(patientId) as { id: number; final_amount_paise: number }[];

  let totalBilledPaise = 0;
  let totalAllocatedNetPaise = 0;
  let outstandingBalancePaise = 0;

  const adjStmt = db.prepare(
    `SELECT COALESCE(SUM(CASE WHEN adjustment_type = 'CorrectionAdd' THEN amount_paise ELSE -amount_paise END), 0) as delta
     FROM Adjustments WHERE bill_id = ?`
  );
  const allocStmt = db.prepare(
    `SELECT COALESCE(SUM(allocated_amount_paise), 0) as allocated FROM PaymentAllocations WHERE bill_id = ?`
  );
  const refBillStmt = db.prepare(
    `SELECT COALESCE(SUM(amount_paise), 0) as refunded FROM Refunds WHERE bill_id = ? AND refund_source = 'AllocatedBillPayment'`
  );

  for (const b of bills) {
    const adj = (adjStmt.get(b.id) as { delta: number }).delta;
    const effective = Math.max(0, Number(b.final_amount_paise) + Number(adj));
    const allocated = Number((allocStmt.get(b.id) as { allocated: number }).allocated);
    const refunded = Number((refBillStmt.get(b.id) as { refunded: number }).refunded);
    const netPaid = allocated - refunded;
    const outstanding = Math.max(0, effective - netPaid);

    totalBilledPaise += effective;
    totalAllocatedNetPaise += netPaid;
    outstandingBalancePaise += outstanding;
  }

  const totalGrossPayments = Number(
    (db.prepare('SELECT COALESCE(SUM(amount_paise), 0) as total FROM Payments WHERE patient_id = ?').get(patientId) as { total: number }).total
  );
  const totalRefundsAll = Number(
    (db.prepare('SELECT COALESCE(SUM(amount_paise), 0) as total FROM Refunds WHERE patient_id = ?').get(patientId) as { total: number }).total
  );
  const totalAllocAll = Number(
    (db.prepare('SELECT COALESCE(SUM(allocated_amount_paise), 0) as total FROM PaymentAllocations WHERE patient_id = ?').get(patientId) as { total: number }).total
  );
  const totalRefundAdvance = Number(
    (db.prepare("SELECT COALESCE(SUM(amount_paise), 0) as total FROM Refunds WHERE patient_id = ? AND refund_source = 'UnallocatedAdvance'").get(patientId) as { total: number }).total
  );

  const totalPaidPaise = Math.max(0, totalGrossPayments - totalRefundsAll);
  const availableAdvancePaise = Math.max(0, totalGrossPayments - totalAllocAll - totalRefundAdvance);

  const treatmentCount = Number(
    (db.prepare('SELECT COUNT(*) as cnt FROM Treatments WHERE patient_id = ? AND is_archived = 0').get(patientId) as { cnt: number }).cnt
  );
  const lastVisitRow = db
    .prepare(
      `SELECT MAX(d) as last_d FROM (
         SELECT visit_date as d FROM TreatmentVisits WHERE patient_id = ? AND visit_date != ''
         UNION ALL
         SELECT visit_date as d FROM Treatments WHERE patient_id = ? AND visit_date != ''
       )`
    )
    .get(patientId, patientId) as { last_d: string | null } | undefined;

  return {
    totalBilledPaise,
    totalPaidPaise,
    totalAllocatedPaise: totalAllocatedNetPaise,
    availableAdvancePaise,
    outstandingBalancePaise,
    treatmentCount,
    lastVisitDate: lastVisitRow?.last_d || null,
  };
}

export function listPatients(
  db: DatabaseSync,
  options: { search?: string; includeArchived?: boolean } = {}
): PatientWithFinancials[] {
  const includeArchived = options.includeArchived ?? false;
  const search = (options.search ?? '').trim();

  let sql = 'SELECT * FROM Patients WHERE 1=1';
  const params: (string | number)[] = [];
  if (!includeArchived) {
    sql += ' AND is_archived = 0';
  }
  if (search) {
    const like = `%${search}%`;
    sql += ' AND (name LIKE ? OR mobile LIKE ? OR patient_code LIKE ?)';
    params.push(like, like, like);
  }
  sql += ' ORDER BY id DESC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((row) => {
    const p = mapPatient(row);
    return { ...p, ...computePatientFinancials(db, p.id) };
  });
}

export function getPatient(db: DatabaseSync, id: number): PatientWithFinancials | null {
  const row = db.prepare('SELECT * FROM Patients WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const p = mapPatient(row);
  return { ...p, ...computePatientFinancials(db, p.id) };
}

export function createPatient(
  db: DatabaseSync,
  input: PatientInput,
  options: { allowDuplicate?: boolean } = {}
): PatientWithFinancials {
  const valid = validatePatientInput(input);

  if (!options.allowDuplicate) {
    const duplicates = checkDuplicatePatients(db, valid);
    if (duplicates.length > 0) {
      throw new ValidationError(
        `Potential duplicate patient detected: ${duplicates[0].patient.name} (${duplicates[0].patient.patientCode}) - ${duplicates[0].matchReason}`
      );
    }
  }

  const now = new Date().toISOString();
  const id = runInTransaction(db, () => {
    const nextNum =
      Number((db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Patients').get() as { nxt: number }).nxt);
    const code = `SKDC-P-${String(nextNum).padStart(4, '0')}`;

    const res = db
      .prepare(
        `INSERT INTO Patients (
          patient_code, name, mobile, age, dob, gender, address, email,
          medical_history, allergies, notes, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        code,
        valid.name,
        valid.mobile ?? '',
        valid.age ?? null,
        valid.dob ?? '',
        valid.gender ?? '',
        valid.address ?? '',
        valid.email ?? '',
        valid.medicalHistory ?? '',
        valid.allergies ?? '',
        valid.notes ?? '',
        now,
        now
      );

    const insertedId = Number(res.lastInsertRowid);
    logAudit(db, 'Patient', code, 'CREATE', `Registered patient ${valid.name} (${code})`, {
      patientId: insertedId,
      mobile: valid.mobile,
    });
    return insertedId;
  });

  return getPatient(db, id)!;
}

export function updatePatient(db: DatabaseSync, id: number, input: PatientInput): PatientWithFinancials {
  const existing = getPatient(db, id);
  if (!existing) throw new ValidationError('Patient not found.');

  const valid = validatePatientInput(input);
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE Patients SET
        name = ?, mobile = ?, age = ?, dob = ?, gender = ?, address = ?, email = ?,
        medical_history = ?, allergies = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      valid.name,
      valid.mobile ?? '',
      valid.age ?? null,
      valid.dob ?? '',
      valid.gender ?? '',
      valid.address ?? '',
      valid.email ?? '',
      valid.medicalHistory ?? '',
      valid.allergies ?? '',
      valid.notes ?? '',
      now,
      id
    );
    logAudit(db, 'Patient', existing.patientCode, 'UPDATE', `Updated patient ${valid.name} (${existing.patientCode})`);
  });

  return getPatient(db, id)!;
}

export function archivePatient(db: DatabaseSync, id: number, archived: boolean): PatientWithFinancials {
  const existing = getPatient(db, id);
  if (!existing) throw new ValidationError('Patient not found.');

  if (archived && existing.outstandingBalancePaise > 0) {
    throw new ValidationError(
      'Cannot archive patient with an active outstanding bill balance. Settle or adjust bills first.'
    );
  }
  if (archived && existing.availableAdvancePaise > 0) {
    throw new ValidationError(
      'Cannot archive patient with an unallocated advance balance. Allocate or refund the advance first.'
    );
  }

  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare('UPDATE Patients SET is_archived = ?, updated_at = ? WHERE id = ?').run(
      archived ? 1 : 0,
      now,
      id
    );
    logAudit(
      db,
      'Patient',
      existing.patientCode,
      archived ? 'ARCHIVE' : 'UNARCHIVE',
      `${archived ? 'Archived' : 'Restored'} patient ${existing.name} (${existing.patientCode})`
    );
  });

  return getPatient(db, id)!;
}
