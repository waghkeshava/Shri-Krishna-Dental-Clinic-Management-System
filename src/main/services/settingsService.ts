import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { ClinicSettings, Doctor } from '@shared/types';
import { cleanString, validateSettingsInput, ValidationError } from '@shared/validation';
import { DEFAULT_SETTINGS } from '../database/seed';
import { runInTransaction } from '../database/connection';
import { logAudit } from './auditService';

export function getSettings(db: DatabaseSync): ClinicSettings {
  const rows = db.prepare('SELECT key, value FROM Settings').all() as { key: string; value: string }[];
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    clinicName: map.get('clinicName') ?? DEFAULT_SETTINGS.clinicName,
    doctorName: map.get('doctorName') ?? DEFAULT_SETTINGS.doctorName,
    clinicLogoPath: map.get('clinicLogoPath') ?? DEFAULT_SETTINGS.clinicLogoPath,
    clinicAddress: map.get('clinicAddress') ?? DEFAULT_SETTINGS.clinicAddress,
    contactNumber: map.get('contactNumber') ?? DEFAULT_SETTINGS.contactNumber,
    emailAddress: map.get('emailAddress') ?? DEFAULT_SETTINGS.emailAddress,
    currencySymbol: map.get('currencySymbol') ?? DEFAULT_SETTINGS.currencySymbol,
    currencyCode: map.get('currencyCode') ?? DEFAULT_SETTINGS.currencyCode,
    dateFormat: (map.get('dateFormat') as ClinicSettings['dateFormat']) ?? DEFAULT_SETTINGS.dateFormat,
    receiptFormat: (map.get('receiptFormat') as ClinicSettings['receiptFormat']) ?? DEFAULT_SETTINGS.receiptFormat,
    receiptHeaderNote: map.get('receiptHeaderNote') ?? DEFAULT_SETTINGS.receiptHeaderNote,
    receiptFooterNote: map.get('receiptFooterNote') ?? DEFAULT_SETTINGS.receiptFooterNote,
  };
}

export function updateSettings(db: DatabaseSync, input: Partial<ClinicSettings>): ClinicSettings {
  const validated = validateSettingsInput(input);
  const now = new Date().toISOString();

  runInTransaction(db, () => {
    const stmt = db.prepare(
      `INSERT INTO Settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    );
    for (const [k, v] of Object.entries(validated)) {
      if (v !== undefined) {
        stmt.run(k, String(v), now);
      }
    }

    // Keep default doctor's name synchronized if updated and only 1 doctor or matching primary doctor
    if (validated.doctorName) {
      const primary = db.prepare('SELECT id FROM Doctors ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
      if (primary) {
        db.prepare('UPDATE Doctors SET name = ? WHERE id = ?').run(validated.doctorName, primary.id);
      }
    }

    logAudit(db, 'Settings', 'clinic', 'UPDATE', 'Updated clinic settings', validated);
  });

  return getSettings(db);
}

export function saveClinicLogo(db: DatabaseSync, sourceFilePath: string, assetsDir: string): ClinicSettings {
  if (!fs.existsSync(sourceFilePath)) {
    throw new ValidationError('Selected logo file does not exist.');
  }
  const ext = path.extname(sourceFilePath).toLowerCase();
  if (!['.png', '.jpg', '.jpeg'].includes(ext)) {
    throw new ValidationError('Logo must be a PNG or JPG image.');
  }
  fs.mkdirSync(assetsDir, { recursive: true });
  const destPath = path.join(assetsDir, `clinic-logo-${Date.now()}${ext}`);
  fs.copyFileSync(sourceFilePath, destPath);
  return updateSettings(db, { clinicLogoPath: destPath });
}

export function readLogoAsDataUrl(logoPath: string): string | null {
  if (!logoPath || !fs.existsSync(logoPath)) return null;
  try {
    const ext = path.extname(logoPath).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
    const data = fs.readFileSync(logoPath);
    return `data:${mime};base64,${data.toString('base64')}`;
  } catch {
    return null;
  }
}

export function listDoctors(db: DatabaseSync): Doctor[] {
  const rows = db.prepare('SELECT * FROM Doctors ORDER BY id ASC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    specialization: String(r.specialization),
    mobile: String(r.mobile),
    email: String(r.email),
    registrationNo: String(r.registration_no),
    isActive: Number(r.is_active) === 1,
    createdAt: String(r.created_at),
  }));
}

export function createDoctor(
  db: DatabaseSync,
  input: { name: string; specialization?: string; mobile?: string; email?: string; registrationNo?: string }
): Doctor {
  const name = cleanString(input.name, 120);
  if (!name) throw new ValidationError('Doctor name is required.');
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO Doctors (name, specialization, mobile, email, registration_no, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    )
    .run(
      name,
      cleanString(input.specialization, 120),
      cleanString(input.mobile, 20),
      cleanString(input.email, 120),
      cleanString(input.registrationNo, 80),
      now
    );
  const id = Number(res.lastInsertRowid);
  logAudit(db, 'Doctor', id, 'CREATE', `Added doctor ${name}`);
  return listDoctors(db).find((d) => d.id === id)!;
}
