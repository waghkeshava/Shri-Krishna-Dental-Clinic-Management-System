import { DatabaseSync } from 'node:sqlite';
import { ClinicSettings } from '@shared/types';

export const DEFAULT_SETTINGS: ClinicSettings = {
  clinicName: 'Shri Krishna Dental Clinic',
  doctorName: 'Dr. Shanand Suresh Wagh',
  clinicLogoPath: '',
  clinicAddress: 'Shri Krishna Dental Clinic',
  contactNumber: '',
  emailAddress: '',
  currencySymbol: '₹',
  currencyCode: 'INR',
  dateFormat: 'DD-MM-YYYY',
  receiptFormat: 'A4',
  receiptHeaderNote: 'Complete Dental Care & Oral Health Center',
  receiptFooterNote: 'Thank you for visiting Shri Krishna Dental Clinic. Wishing you a healthy smile!',
};

export function seedDatabase(db: DatabaseSync): void {
  const now = new Date().toISOString();

  // Seed default Metadata
  const insertMeta = db.prepare(
    `INSERT OR IGNORE INTO Metadata (key, value, updated_at) VALUES (?, ?, ?)`
  );
  insertMeta.run('app_name', 'Shri Krishna Dental Clinic Management System', now);
  insertMeta.run('created_at', now, now);

  // Seed default Clinic Settings
  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO Settings (key, value, updated_at) VALUES (?, ?, ?)`
  );
  (Object.entries(DEFAULT_SETTINGS) as [keyof ClinicSettings, string][]).forEach(([k, v]) => {
    insertSetting.run(k, String(v), now);
  });

  // Seed default Doctor if none exists
  const docCount = db.prepare('SELECT COUNT(*) as cnt FROM Doctors').get() as { cnt: number };
  if (docCount.cnt === 0) {
    db.prepare(
      `INSERT INTO Doctors (name, specialization, mobile, email, registration_no, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    ).run('Dr. Shanand Suresh Wagh', 'Dental Surgeon', '', '', '', now);
  }
}
