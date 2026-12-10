import { DatabaseSync } from 'node:sqlite';
import {
  DailyTreatmentRecord,
  Treatment,
  TreatmentInput,
  TreatmentStatus,
  TreatmentVisit,
  TreatmentVisitInput,
} from '@shared/types';
import {
  validateTreatmentInput,
  validateTreatmentVisitInput,
  ValidationError,
} from '@shared/validation';
import { runInTransaction } from '../database/connection';
import { logAudit } from './auditService';
import { getSettings } from './settingsService';

function computeBillNumbersForTreatment(db: DatabaseSync, treatmentId: number) {
  const bill = db
    .prepare('SELECT id, bill_number, final_amount_paise FROM Bills WHERE treatment_id = ? AND is_void = 0')
    .get(treatmentId) as { id: number; bill_number: string; final_amount_paise: number } | undefined;
  if (!bill) {
    return { billId: null, billNumber: null, finalAmountPaise: 0, paidAmountPaise: 0, outstandingPaise: 0 };
  }
  const adj = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN adjustment_type = 'CorrectionAdd' THEN amount_paise ELSE -amount_paise END), 0) as d
           FROM Adjustments WHERE bill_id = ?`
        )
        .get(bill.id) as { d: number }
    ).d
  );
  const effective = Math.max(0, Number(bill.final_amount_paise) + adj);
  const allocated = Number(
    (
      db
        .prepare('SELECT COALESCE(SUM(allocated_amount_paise), 0) as a FROM PaymentAllocations WHERE bill_id = ?')
        .get(bill.id) as { a: number }
    ).a
  );
  const refunded = Number(
    (
      db
        .prepare(
          "SELECT COALESCE(SUM(amount_paise), 0) as r FROM Refunds WHERE bill_id = ? AND refund_source = 'AllocatedBillPayment'"
        )
        .get(bill.id) as { r: number }
    ).r
  );
  const paid = allocated - refunded;
  return {
    billId: bill.id,
    billNumber: bill.bill_number,
    finalAmountPaise: effective,
    paidAmountPaise: paid,
    outstandingPaise: Math.max(0, effective - paid),
  };
}

function mapTreatment(db: DatabaseSync, r: Record<string, unknown>): Treatment {
  const id = Number(r.id);
  const visitCount = Number(
    (db.prepare('SELECT COUNT(*) as cnt FROM TreatmentVisits WHERE treatment_id = ?').get(id) as { cnt: number }).cnt
  );
  const billInfo = computeBillNumbersForTreatment(db, id);
  return {
    id,
    treatmentCode: String(r.treatment_code),
    patientId: Number(r.patient_id),
    patientName: r.patient_name ? String(r.patient_name) : undefined,
    patientCode: r.patient_code ? String(r.patient_code) : undefined,
    doctorId: r.doctor_id ? Number(r.doctor_id) : null,
    doctorName: String(r.doctor_name),
    treatmentName: String(r.treatment_name),
    description: String(r.description ?? ''),
    visitDate: String(r.visit_date ?? ''),
    procedureDate: String(r.procedure_date ?? ''),
    appointmentDate: String(r.appointment_date ?? ''),
    appointmentTime: String(r.appointment_time ?? ''),
    status: String(r.status) as TreatmentStatus,
    notes: String(r.notes ?? ''),
    isArchived: Number(r.is_archived) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    visitCount,
    ...billInfo,
  };
}

function mapVisit(r: Record<string, unknown>): TreatmentVisit {
  return {
    id: Number(r.id),
    visitCode: String(r.visit_code),
    treatmentId: Number(r.treatment_id),
    patientId: Number(r.patient_id),
    visitNumber: Number(r.visit_number),
    visitDate: String(r.visit_date),
    procedureDetails: String(r.procedure_details),
    doctorId: r.doctor_id ? Number(r.doctor_id) : null,
    doctorName: String(r.doctor_name),
    status: String(r.status) as TreatmentVisit['status'],
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function listTreatments(
  db: DatabaseSync,
  filters: { patientId?: number; status?: string; search?: string; includeArchived?: boolean } = {}
): Treatment[] {
  let sql = `
    SELECT t.*, p.name as patient_name, p.patient_code as patient_code
    FROM Treatments t
    JOIN Patients p ON p.id = t.patient_id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  if (!filters.includeArchived) {
    sql += ' AND t.is_archived = 0';
  }
  if (filters.patientId) {
    sql += ' AND t.patient_id = ?';
    params.push(filters.patientId);
  }
  if (filters.status && filters.status !== 'All') {
    sql += ' AND t.status = ?';
    params.push(filters.status);
  }
  if (filters.search?.trim()) {
    const like = `%${filters.search.trim()}%`;
    sql += ' AND (t.treatment_name LIKE ? OR t.treatment_code LIKE ? OR p.name LIKE ? OR p.patient_code LIKE ?)';
    params.push(like, like, like, like);
  }
  sql += ' ORDER BY t.id DESC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((r) => mapTreatment(db, r));
}

export function getTreatment(db: DatabaseSync, id: number): Treatment | null {
  const row = db
    .prepare(
      `SELECT t.*, p.name as patient_name, p.patient_code as patient_code
       FROM Treatments t
       JOIN Patients p ON p.id = t.patient_id
       WHERE t.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapTreatment(db, row);
}

export function createTreatment(db: DatabaseSync, input: TreatmentInput): Treatment {
  const valid = validateTreatmentInput(input);
  const patient = db.prepare('SELECT id, name, patient_code FROM Patients WHERE id = ?').get(valid.patientId) as
    | { id: number; name: string; patient_code: string }
    | undefined;
  if (!patient) throw new ValidationError('Selected patient does not exist.');

  const settings = getSettings(db);
  const doctorName = valid.doctorName || settings.doctorName;
  const now = new Date().toISOString();

  const id = runInTransaction(db, () => {
    const nextNum = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Treatments').get() as { nxt: number }).nxt
    );
    const code = `SKDC-T-${String(nextNum).padStart(4, '0')}`;

    const res = db
      .prepare(
        `INSERT INTO Treatments (
          treatment_code, patient_id, doctor_id, doctor_name, treatment_name,
          description, visit_date, procedure_date, appointment_date, appointment_time,
          status, notes, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        code,
        valid.patientId,
        valid.doctorId ?? null,
        doctorName,
        valid.treatmentName,
        valid.description ?? '',
        valid.visitDate ?? '',
        valid.procedureDate ?? '',
        valid.appointmentDate ?? '',
        valid.appointmentTime ?? '',
        valid.status,
        valid.notes ?? '',
        now,
        now
      );
    const insertedId = Number(res.lastInsertRowid);

    // If an initial visit date was specified, create Visit #1 automatically so multi-visit timeline starts cleanly
    if (valid.visitDate) {
      const nextVisitNum = Number(
        (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM TreatmentVisits').get() as { nxt: number }).nxt
      );
      const visitCode = `SKDC-V-${String(nextVisitNum).padStart(4, '0')}`;
      db.prepare(
        `INSERT INTO TreatmentVisits (
          visit_code, treatment_id, patient_id, visit_number, visit_date,
          procedure_details, doctor_id, doctor_name, status, notes, created_at, updated_at
        ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        visitCode,
        insertedId,
        valid.patientId,
        valid.visitDate,
        valid.description || valid.treatmentName,
        valid.doctorId ?? null,
        doctorName,
        valid.status,
        valid.notes ?? '',
        now,
        now
      );
    }

    logAudit(
      db,
      'Treatment',
      code,
      'CREATE',
      `Created treatment ${valid.treatmentName} (${code}) for ${patient.name}`
    );
    return insertedId;
  });

  return getTreatment(db, id)!;
}

export function updateTreatment(db: DatabaseSync, id: number, input: TreatmentInput): Treatment {
  const existing = getTreatment(db, id);
  if (!existing) throw new ValidationError('Treatment not found.');

  const valid = validateTreatmentInput(input);
  const settings = getSettings(db);
  const doctorName = valid.doctorName || settings.doctorName;
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE Treatments SET
        doctor_id = ?, doctor_name = ?, treatment_name = ?, description = ?,
        visit_date = ?, procedure_date = ?, appointment_date = ?, appointment_time = ?,
        status = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      valid.doctorId ?? null,
      doctorName,
      valid.treatmentName,
      valid.description ?? '',
      valid.visitDate ?? '',
      valid.procedureDate ?? '',
      valid.appointmentDate ?? '',
      valid.appointmentTime ?? '',
      valid.status,
      valid.notes ?? '',
      now,
      id
    );
    logAudit(
      db,
      'Treatment',
      existing.treatmentCode,
      'UPDATE',
      `Updated treatment ${valid.treatmentName} (${existing.treatmentCode}) -> status ${valid.status}`
    );
  });

  return getTreatment(db, id)!;
}

export function archiveTreatment(db: DatabaseSync, id: number, archived: boolean): Treatment {
  const existing = getTreatment(db, id);
  if (!existing) throw new ValidationError('Treatment not found.');
  if (archived && (existing.outstandingPaise ?? 0) > 0) {
    throw new ValidationError('Cannot archive a treatment with an unpaid bill balance.');
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE Treatments SET is_archived = ?, updated_at = ? WHERE id = ?').run(
    archived ? 1 : 0,
    now,
    id
  );
  logAudit(
    db,
    'Treatment',
    existing.treatmentCode,
    archived ? 'ARCHIVE' : 'UNARCHIVE',
    `${archived ? 'Archived' : 'Restored'} treatment ${existing.treatmentCode}`
  );
  return getTreatment(db, id)!;
}

export function listVisits(db: DatabaseSync, treatmentId: number): TreatmentVisit[] {
  const rows = db
    .prepare('SELECT * FROM TreatmentVisits WHERE treatment_id = ? ORDER BY visit_number ASC, id ASC')
    .all(treatmentId) as Record<string, unknown>[];
  return rows.map(mapVisit);
}

export function createVisit(db: DatabaseSync, input: TreatmentVisitInput): TreatmentVisit {
  const valid = validateTreatmentVisitInput(input);
  const treatment = getTreatment(db, valid.treatmentId);
  if (!treatment) throw new ValidationError('Treatment not found.');

  const settings = getSettings(db);
  const doctorName = valid.doctorName || treatment.doctorName || settings.doctorName;
  const now = new Date().toISOString();

  const visitId = runInTransaction(db, () => {
    const nextVisitSeq = Number(
      (
        db
          .prepare('SELECT COALESCE(MAX(visit_number), 0) + 1 as nxt FROM TreatmentVisits WHERE treatment_id = ?')
          .get(valid.treatmentId) as { nxt: number }
      ).nxt
    );
    const nextCodeId = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM TreatmentVisits').get() as { nxt: number }).nxt
    );
    const visitCode = `SKDC-V-${String(nextCodeId).padStart(4, '0')}`;

    const res = db
      .prepare(
        `INSERT INTO TreatmentVisits (
          visit_code, treatment_id, patient_id, visit_number, visit_date,
          procedure_details, doctor_id, doctor_name, status, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        visitCode,
        valid.treatmentId,
        treatment.patientId,
        nextVisitSeq,
        valid.visitDate,
        valid.procedureDetails,
        valid.doctorId ?? treatment.doctorId,
        doctorName,
        valid.status,
        valid.notes ?? '',
        now,
        now
      );

    logAudit(
      db,
      'TreatmentVisit',
      visitCode,
      'CREATE',
      `Added Visit #${nextVisitSeq} (${valid.visitDate}) for ${treatment.treatmentCode}`
    );
    return Number(res.lastInsertRowid);
  });

  const row = db.prepare('SELECT * FROM TreatmentVisits WHERE id = ?').get(visitId) as Record<string, unknown>;
  return mapVisit(row);
}

export function updateVisit(
  db: DatabaseSync,
  visitId: number,
  input: Omit<TreatmentVisitInput, 'treatmentId'>
): TreatmentVisit {
  const existingRow = db.prepare('SELECT * FROM TreatmentVisits WHERE id = ?').get(visitId) as
    | Record<string, unknown>
    | undefined;
  if (!existingRow) throw new ValidationError('Visit record not found.');
  const existing = mapVisit(existingRow);

  const valid = validateTreatmentVisitInput({ ...input, treatmentId: existing.treatmentId });
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE TreatmentVisits SET
        visit_date = ?, procedure_details = ?, doctor_id = ?, doctor_name = ?,
        status = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      valid.visitDate,
      valid.procedureDetails,
      valid.doctorId ?? existing.doctorId,
      valid.doctorName || existing.doctorName,
      valid.status,
      valid.notes ?? '',
      now,
      visitId
    );
    logAudit(
      db,
      'TreatmentVisit',
      existing.visitCode,
      'UPDATE',
      `Updated Visit #${existing.visitNumber} (${existing.visitCode}) -> ${valid.status}`
    );
  });

  const updated = db.prepare('SELECT * FROM TreatmentVisits WHERE id = ?').get(visitId) as Record<string, unknown>;
  return mapVisit(updated);
}

export function listDailyRecords(
  db: DatabaseSync,
  filters: {
    date?: string;
    patientQuery?: string;
    treatmentQuery?: string;
    doctorName?: string;
    treatmentStatus?: string;
    paymentStatus?: string;
  } = {}
): DailyTreatmentRecord[] {
  let sql = `
    SELECT t.*, p.name as patient_name, p.patient_code as patient_code, p.mobile as patient_mobile
    FROM Treatments t
    JOIN Patients p ON p.id = t.patient_id
    WHERE t.is_archived = 0
  `;
  const params: (string | number)[] = [];

  if (filters.date) {
    sql += ` AND (
      t.visit_date = ?
      OR t.procedure_date = ?
      OR EXISTS (
        SELECT 1 FROM TreatmentVisits tv WHERE tv.treatment_id = t.id AND tv.visit_date = ?
      )
    )`;
    params.push(filters.date, filters.date, filters.date);
  }
  if (filters.patientQuery?.trim()) {
    const like = `%${filters.patientQuery.trim()}%`;
    sql += ' AND (p.name LIKE ? OR p.patient_code LIKE ?)';
    params.push(like, like);
  }
  if (filters.treatmentQuery?.trim()) {
    const like = `%${filters.treatmentQuery.trim()}%`;
    sql += ' AND (t.treatment_name LIKE ? OR t.treatment_code LIKE ?)';
    params.push(like, like);
  }
  if (filters.doctorName && filters.doctorName !== 'All') {
    sql += ' AND t.doctor_name = ?';
    params.push(filters.doctorName);
  }
  if (filters.treatmentStatus && filters.treatmentStatus !== 'All') {
    sql += ' AND t.status = ?';
    params.push(filters.treatmentStatus);
  }

  sql += " ORDER BY COALESCE(NULLIF(t.visit_date, ''), substr(t.created_at, 1, 10)) DESC, t.id DESC";

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  const records: DailyTreatmentRecord[] = rows.map((r) => {
    const tid = Number(r.id);
    const billInfo = computeBillNumbersForTreatment(db, tid);
    let paymentStatus: DailyTreatmentRecord['paymentStatus'] = 'Unbilled';
    if (billInfo.billId) {
      if (billInfo.outstandingPaise === 0) paymentStatus = 'Paid';
      else if (billInfo.paidAmountPaise > 0) paymentStatus = 'Partial';
      else paymentStatus = 'Unpaid';
    }

    // Effective visit date shown: if filtered by date and a visit matched that date, show that date
    let displayVisitDate = String(r.visit_date || r.procedure_date || String(r.created_at).slice(0, 10));
    if (filters.date) {
      const matchingVisit = db
        .prepare('SELECT visit_date FROM TreatmentVisits WHERE treatment_id = ? AND visit_date = ? LIMIT 1')
        .get(tid, filters.date) as { visit_date: string } | undefined;
      if (matchingVisit) displayVisitDate = matchingVisit.visit_date;
    }

    return {
      treatmentId: tid,
      treatmentCode: String(r.treatment_code),
      treatmentName: String(r.treatment_name),
      patientId: Number(r.patient_id),
      patientCode: String(r.patient_code),
      patientName: String(r.patient_name),
      patientMobile: String(r.patient_mobile ?? ''),
      visitDate: displayVisitDate,
      doctorName: String(r.doctor_name),
      treatmentStatus: String(r.status) as TreatmentStatus,
      billId: billInfo.billId,
      billNumber: billInfo.billNumber,
      billAmountPaise: billInfo.finalAmountPaise,
      paidAmountPaise: billInfo.paidAmountPaise,
      outstandingAmountPaise: billInfo.outstandingPaise,
      paymentStatus,
    };
  });

  if (filters.paymentStatus && filters.paymentStatus !== 'All') {
    return records.filter((rec) => rec.paymentStatus === filters.paymentStatus);
  }
  return records;
}
