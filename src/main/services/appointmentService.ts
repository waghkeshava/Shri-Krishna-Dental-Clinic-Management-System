import { DatabaseSync } from 'node:sqlite';
import {
  Appointment,
  AppointmentConflict,
  AppointmentInput,
  AppointmentStatus,
} from '@shared/types';
import {
  assertIsoDate,
  assertTime,
  cleanString,
  validateAppointmentInput,
  validateAppointmentStatus,
  ValidationError,
} from '@shared/validation';
import { runInTransaction } from '../database/connection';
import { logAudit } from './auditService';

function mapAppointment(r: Record<string, unknown>): Appointment {
  return {
    id: Number(r.id),
    appointmentCode: String(r.appointment_code),
    patientId: Number(r.patient_id),
    patientName: r.patient_name ? String(r.patient_name) : undefined,
    patientCode: r.patient_code ? String(r.patient_code) : undefined,
    patientMobile: r.patient_mobile ? String(r.patient_mobile) : undefined,
    treatmentId: r.treatment_id ? Number(r.treatment_id) : null,
    treatmentName: r.treatment_name ? String(r.treatment_name) : undefined,
    treatmentCode: r.treatment_code ? String(r.treatment_code) : undefined,
    doctorId: r.doctor_id ? Number(r.doctor_id) : null,
    doctorName: String(r.doctor_name),
    appointmentDate: String(r.appointment_date),
    appointmentTime: String(r.appointment_time),
    durationMinutes: Number(r.duration_minutes),
    status: String(r.status) as AppointmentStatus,
    rescheduledFromId: r.rescheduled_from_id ? Number(r.rescheduled_from_id) : null,
    cancelReason: String(r.cancel_reason ?? ''),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function checkAppointmentConflicts(
  db: DatabaseSync,
  params: { appointmentDate: string; appointmentTime: string; durationMinutes?: number; doctorName: string },
  excludeAppointmentId?: number
): AppointmentConflict[] {
  const date = assertIsoDate(params.appointmentDate, 'Appointment date');
  const time = assertTime(params.appointmentTime, 'Appointment time');
  const duration = params.durationMinutes ?? 30;
  const startMin = toMinutes(time);
  const endMin = startMin + duration;

  const rows = db
    .prepare(
      `SELECT a.*, p.name as patient_name, p.patient_code as patient_code, p.mobile as patient_mobile,
              t.treatment_name as treatment_name, t.treatment_code as treatment_code
       FROM Appointments a
       JOIN Patients p ON p.id = a.patient_id
       LEFT JOIN Treatments t ON t.id = a.treatment_id
       WHERE a.appointment_date = ? AND a.status IN ('Scheduled')`
    )
    .all(date) as Record<string, unknown>[];

  const conflicts: AppointmentConflict[] = [];
  for (const r of rows) {
    const appt = mapAppointment(r);
    if (excludeAppointmentId && appt.id === excludeAppointmentId) continue;
    const otherStart = toMinutes(appt.appointmentTime);
    const otherEnd = otherStart + appt.durationMinutes;

    const overlaps = startMin < otherEnd && otherStart < endMin;
    if (overlaps) {
      const sameDoctor = appt.doctorName.toLowerCase() === params.doctorName.trim().toLowerCase();
      const exactSlot = appt.appointmentTime === time;
      const reasons: string[] = [];
      if (sameDoctor) reasons.push(`${appt.doctorName} already has an appointment`);
      if (exactSlot) reasons.push(`Time slot ${time} is already occupied`);
      if (!sameDoctor && !exactSlot) reasons.push('Appointment times overlap');
      conflicts.push({
        conflictingAppointment: appt,
        reason: `${reasons.join(' & ')} (${appt.patientName} at ${appt.appointmentTime})`,
      });
    }
  }

  return conflicts;
}

export function listAppointments(
  db: DatabaseSync,
  filters: { startDate?: string; endDate?: string; date?: string; patientId?: number; status?: string } = {}
): Appointment[] {
  let sql = `
    SELECT a.*, p.name as patient_name, p.patient_code as patient_code, p.mobile as patient_mobile,
           t.treatment_name as treatment_name, t.treatment_code as treatment_code
    FROM Appointments a
    JOIN Patients p ON p.id = a.patient_id
    LEFT JOIN Treatments t ON t.id = a.treatment_id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  if (filters.date) {
    sql += ' AND a.appointment_date = ?';
    params.push(filters.date);
  }
  if (filters.startDate) {
    sql += ' AND a.appointment_date >= ?';
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    sql += ' AND a.appointment_date <= ?';
    params.push(filters.endDate);
  }
  if (filters.patientId) {
    sql += ' AND a.patient_id = ?';
    params.push(filters.patientId);
  }
  if (filters.status && filters.status !== 'All') {
    sql += ' AND a.status = ?';
    params.push(filters.status);
  }
  sql += ' ORDER BY a.appointment_date ASC, a.appointment_time ASC, a.id ASC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map(mapAppointment);
}

export function getAppointment(db: DatabaseSync, id: number): Appointment | null {
  const row = db
    .prepare(
      `SELECT a.*, p.name as patient_name, p.patient_code as patient_code, p.mobile as patient_mobile,
              t.treatment_name as treatment_name, t.treatment_code as treatment_code
       FROM Appointments a
       JOIN Patients p ON p.id = a.patient_id
       LEFT JOIN Treatments t ON t.id = a.treatment_id
       WHERE a.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapAppointment(row) : null;
}

export function createAppointment(
  db: DatabaseSync,
  input: AppointmentInput,
  options: { allowConflict?: boolean } = {}
): Appointment {
  const valid = validateAppointmentInput(input);
  const patient = db.prepare('SELECT id, name FROM Patients WHERE id = ?').get(valid.patientId) as
    | { id: number; name: string }
    | undefined;
  if (!patient) throw new ValidationError('Selected patient does not exist.');

  if (!options.allowConflict) {
    const conflicts = checkAppointmentConflicts(db, {
      appointmentDate: valid.appointmentDate,
      appointmentTime: valid.appointmentTime,
      durationMinutes: valid.durationMinutes,
      doctorName: valid.doctorName,
    });
    if (conflicts.length > 0) {
      throw new ValidationError(`Appointment conflict detected: ${conflicts[0].reason}`);
    }
  }

  const now = new Date().toISOString();
  const id = runInTransaction(db, () => {
    const nextNum = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Appointments').get() as { nxt: number }).nxt
    );
    const code = `SKDC-A-${String(nextNum).padStart(4, '0')}`;
    const res = db
      .prepare(
        `INSERT INTO Appointments (
          appointment_code, patient_id, treatment_id, doctor_id, doctor_name,
          appointment_date, appointment_time, duration_minutes, status,
          rescheduled_from_id, cancel_reason, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', NULL, '', ?, ?, ?)`
      )
      .run(
        code,
        valid.patientId,
        valid.treatmentId ?? null,
        valid.doctorId ?? null,
        valid.doctorName,
        valid.appointmentDate,
        valid.appointmentTime,
        valid.durationMinutes ?? 30,
        valid.notes ?? '',
        now,
        now
      );
    const insertedId = Number(res.lastInsertRowid);
    logAudit(
      db,
      'Appointment',
      code,
      'CREATE',
      `Scheduled appointment ${code} for ${patient.name} on ${valid.appointmentDate} at ${valid.appointmentTime}`
    );
    return insertedId;
  });

  return getAppointment(db, id)!;
}

export function rescheduleAppointment(
  db: DatabaseSync,
  appointmentId: number,
  params: {
    appointmentDate: string;
    appointmentTime: string;
    durationMinutes?: number;
    doctorName?: string;
    notes?: string;
    allowConflict?: boolean;
  }
): Appointment {
  const existing = getAppointment(db, appointmentId);
  if (!existing) throw new ValidationError('Appointment not found.');
  if (existing.status === 'Cancelled' || existing.status === 'Completed') {
    throw new ValidationError(`Cannot reschedule an appointment that is already ${existing.status}.`);
  }

  const newDate = assertIsoDate(params.appointmentDate, 'New appointment date');
  const newTime = assertTime(params.appointmentTime, 'New appointment time');
  const duration = params.durationMinutes ?? existing.durationMinutes;
  const doctorName = cleanString(params.doctorName, 120) || existing.doctorName;

  if (!params.allowConflict) {
    const conflicts = checkAppointmentConflicts(
      db,
      {
        appointmentDate: newDate,
        appointmentTime: newTime,
        durationMinutes: duration,
        doctorName,
      },
      appointmentId
    );
    if (conflicts.length > 0) {
      throw new ValidationError(`Appointment conflict detected: ${conflicts[0].reason}`);
    }
  }

  const now = new Date().toISOString();
  const newId = runInTransaction(db, () => {
    // Preserve history by marking original appointment as Rescheduled (never overwrite!)
    db.prepare(`UPDATE Appointments SET status = 'Rescheduled', updated_at = ? WHERE id = ?`).run(
      now,
      appointmentId
    );

    const nextNum = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Appointments').get() as { nxt: number }).nxt
    );
    const code = `SKDC-A-${String(nextNum).padStart(4, '0')}`;
    const res = db
      .prepare(
        `INSERT INTO Appointments (
          appointment_code, patient_id, treatment_id, doctor_id, doctor_name,
          appointment_date, appointment_time, duration_minutes, status,
          rescheduled_from_id, cancel_reason, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', ?, '', ?, ?, ?)`
      )
      .run(
        code,
        existing.patientId,
        existing.treatmentId,
        existing.doctorId,
        doctorName,
        newDate,
        newTime,
        duration,
        appointmentId,
        cleanString(params.notes, 1000) || existing.notes,
        now,
        now
      );

    const insertedId = Number(res.lastInsertRowid);
    logAudit(
      db,
      'Appointment',
      existing.appointmentCode,
      'RESCHEDULE',
      `Rescheduled ${existing.appointmentCode} (${existing.appointmentDate} ${existing.appointmentTime}) -> ${code} (${newDate} ${newTime})`
    );
    return insertedId;
  });

  return getAppointment(db, newId)!;
}

export function updateAppointmentStatus(
  db: DatabaseSync,
  appointmentId: number,
  status: AppointmentStatus,
  cancelReason?: string
): Appointment {
  validateAppointmentStatus(status);
  const existing = getAppointment(db, appointmentId);
  if (!existing) throw new ValidationError('Appointment not found.');

  const now = new Date().toISOString();
  const reason = cleanString(cancelReason, 400);

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE Appointments SET status = ?, cancel_reason = ?, updated_at = ? WHERE id = ?`
    ).run(status, reason || existing.cancelReason, now, appointmentId);

    logAudit(
      db,
      'Appointment',
      existing.appointmentCode,
      'STATUS_CHANGE',
      `Appointment ${existing.appointmentCode} marked as ${status}${reason ? ` (${reason})` : ''}`
    );
  });

  return getAppointment(db, appointmentId)!;
}
