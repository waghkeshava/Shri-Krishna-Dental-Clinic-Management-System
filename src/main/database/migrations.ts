import { DatabaseSync } from 'node:sqlite';

export const CURRENT_SCHEMA_VERSION = 2;

interface Migration {
  version: number;
  name: string;
  up: (db: DatabaseSync) => void;
}

const migrations: Migration[] = [
  {
    version: 1,
    name: 'initial_clinic_schema',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS Metadata (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Doctors (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          specialization TEXT NOT NULL DEFAULT '',
          mobile TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          registration_no TEXT NOT NULL DEFAULT '',
          is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Patients (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          patient_code TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          mobile TEXT NOT NULL DEFAULT '',
          age INTEGER CHECK(age IS NULL OR (age >= 0 AND age <= 130)),
          dob TEXT NOT NULL DEFAULT '',
          gender TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          medical_history TEXT NOT NULL DEFAULT '',
          allergies TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Treatments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          treatment_code TEXT NOT NULL UNIQUE,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          doctor_id INTEGER REFERENCES Doctors(id) ON DELETE SET NULL,
          doctor_name TEXT NOT NULL,
          treatment_name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          visit_date TEXT NOT NULL DEFAULT '',
          procedure_date TEXT NOT NULL DEFAULT '',
          appointment_date TEXT NOT NULL DEFAULT '',
          appointment_time TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL CHECK(status IN ('Planned', 'In Progress', 'Completed', 'On Hold')),
          notes TEXT NOT NULL DEFAULT '',
          is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS TreatmentVisits (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          visit_code TEXT NOT NULL UNIQUE,
          treatment_id INTEGER NOT NULL REFERENCES Treatments(id) ON DELETE RESTRICT,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          visit_number INTEGER NOT NULL CHECK(visit_number > 0),
          visit_date TEXT NOT NULL,
          procedure_details TEXT NOT NULL,
          doctor_id INTEGER REFERENCES Doctors(id) ON DELETE SET NULL,
          doctor_name TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('Planned', 'In Progress', 'Completed', 'On Hold', 'Cancelled')),
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(treatment_id, visit_number)
        );

        CREATE TABLE IF NOT EXISTS Appointments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          appointment_code TEXT NOT NULL UNIQUE,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          treatment_id INTEGER REFERENCES Treatments(id) ON DELETE SET NULL,
          doctor_id INTEGER REFERENCES Doctors(id) ON DELETE SET NULL,
          doctor_name TEXT NOT NULL,
          appointment_date TEXT NOT NULL,
          appointment_time TEXT NOT NULL,
          duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK(duration_minutes > 0),
          status TEXT NOT NULL CHECK(status IN ('Scheduled', 'Rescheduled', 'Completed', 'Cancelled', 'No-Show')),
          rescheduled_from_id INTEGER REFERENCES Appointments(id) ON DELETE SET NULL,
          cancel_reason TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Bills (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          bill_number TEXT NOT NULL UNIQUE,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          treatment_id INTEGER NOT NULL UNIQUE REFERENCES Treatments(id) ON DELETE RESTRICT,
          bill_date TEXT NOT NULL,
          treatment_amount_paise INTEGER NOT NULL CHECK(treatment_amount_paise > 0),
          discount_paise INTEGER NOT NULL DEFAULT 0 CHECK(discount_paise >= 0 AND discount_paise <= treatment_amount_paise),
          final_amount_paise INTEGER NOT NULL CHECK(final_amount_paise = treatment_amount_paise - discount_paise AND final_amount_paise >= 0),
          notes TEXT NOT NULL DEFAULT '',
          is_void INTEGER NOT NULL DEFAULT 0 CHECK(is_void IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Payments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          transaction_id TEXT NOT NULL UNIQUE,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          treatment_id INTEGER REFERENCES Treatments(id) ON DELETE RESTRICT,
          bill_id INTEGER REFERENCES Bills(id) ON DELETE RESTRICT,
          payment_date TEXT NOT NULL,
          amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
          payment_mode TEXT NOT NULL CHECK(payment_mode IN ('Cash', 'UPI', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other')),
          payment_type TEXT NOT NULL CHECK(payment_type IN ('BillPayment', 'Advance')),
          reference_number TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS PaymentAllocations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          payment_id INTEGER NOT NULL REFERENCES Payments(id) ON DELETE RESTRICT,
          bill_id INTEGER NOT NULL REFERENCES Bills(id) ON DELETE RESTRICT,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          treatment_id INTEGER NOT NULL REFERENCES Treatments(id) ON DELETE RESTRICT,
          allocated_amount_paise INTEGER NOT NULL CHECK(allocated_amount_paise > 0),
          allocation_date TEXT NOT NULL,
          is_from_advance INTEGER NOT NULL DEFAULT 0 CHECK(is_from_advance IN (0, 1)),
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Receipts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          receipt_number TEXT NOT NULL UNIQUE,
          payment_id INTEGER NOT NULL UNIQUE REFERENCES Payments(id) ON DELETE RESTRICT,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          treatment_id INTEGER REFERENCES Treatments(id) ON DELETE RESTRICT,
          bill_id INTEGER REFERENCES Bills(id) ON DELETE RESTRICT,
          receipt_date TEXT NOT NULL,
          bill_amount_paise INTEGER NOT NULL DEFAULT 0,
          previous_paid_paise INTEGER NOT NULL DEFAULT 0,
          current_payment_paise INTEGER NOT NULL CHECK(current_payment_paise > 0),
          total_paid_paise INTEGER NOT NULL DEFAULT 0,
          remaining_outstanding_paise INTEGER NOT NULL DEFAULT 0,
          payment_mode TEXT NOT NULL,
          doctor_name TEXT NOT NULL DEFAULT '',
          pdf_path TEXT NOT NULL DEFAULT '',
          snapshot_json TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Adjustments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          adjustment_code TEXT NOT NULL UNIQUE,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          bill_id INTEGER NOT NULL REFERENCES Bills(id) ON DELETE RESTRICT,
          treatment_id INTEGER NOT NULL REFERENCES Treatments(id) ON DELETE RESTRICT,
          adjustment_date TEXT NOT NULL,
          adjustment_type TEXT NOT NULL CHECK(adjustment_type IN ('DiscountAdjustment', 'WriteOff', 'CorrectionAdd', 'CorrectionSubtract')),
          amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
          reason TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS Refunds (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          refund_code TEXT NOT NULL UNIQUE,
          payment_id INTEGER NOT NULL REFERENCES Payments(id) ON DELETE RESTRICT,
          patient_id INTEGER NOT NULL REFERENCES Patients(id) ON DELETE RESTRICT,
          bill_id INTEGER REFERENCES Bills(id) ON DELETE RESTRICT,
          treatment_id INTEGER REFERENCES Treatments(id) ON DELETE RESTRICT,
          refund_date TEXT NOT NULL,
          amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
          refund_mode TEXT NOT NULL CHECK(refund_mode IN ('Cash', 'UPI', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other')),
          refund_source TEXT NOT NULL CHECK(refund_source IN ('AllocatedBillPayment', 'UnallocatedAdvance')),
          reference_number TEXT NOT NULL DEFAULT '',
          reason TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS AuditLogs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          action TEXT NOT NULL,
          summary TEXT NOT NULL,
          details_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );

        -- Indexes for fast clinic search, reporting, and financial aggregation
        CREATE INDEX IF NOT EXISTS idx_patients_name ON Patients(name);
        CREATE INDEX IF NOT EXISTS idx_patients_mobile ON Patients(mobile);
        CREATE INDEX IF NOT EXISTS idx_patients_archived ON Patients(is_archived);
        CREATE INDEX IF NOT EXISTS idx_treatments_patient ON Treatments(patient_id);
        CREATE INDEX IF NOT EXISTS idx_treatments_status ON Treatments(status);
        CREATE INDEX IF NOT EXISTS idx_treatments_visit_date ON Treatments(visit_date);
        CREATE INDEX IF NOT EXISTS idx_visits_treatment ON TreatmentVisits(treatment_id);
        CREATE INDEX IF NOT EXISTS idx_visits_date ON TreatmentVisits(visit_date);
        CREATE INDEX IF NOT EXISTS idx_appointments_date ON Appointments(appointment_date);
        CREATE INDEX IF NOT EXISTS idx_appointments_patient ON Appointments(patient_id);
        CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date ON Appointments(doctor_name, appointment_date);
        CREATE INDEX IF NOT EXISTS idx_bills_patient ON Bills(patient_id);
        CREATE INDEX IF NOT EXISTS idx_bills_date ON Bills(bill_date);
        CREATE INDEX IF NOT EXISTS idx_payments_patient ON Payments(patient_id);
        CREATE INDEX IF NOT EXISTS idx_payments_date ON Payments(payment_date);
        CREATE INDEX IF NOT EXISTS idx_payments_bill ON Payments(bill_id);
        CREATE INDEX IF NOT EXISTS idx_allocations_bill ON PaymentAllocations(bill_id);
        CREATE INDEX IF NOT EXISTS idx_allocations_payment ON PaymentAllocations(payment_id);
        CREATE INDEX IF NOT EXISTS idx_adjustments_bill ON Adjustments(bill_id);
        CREATE INDEX IF NOT EXISTS idx_refunds_payment ON Refunds(payment_id);
        CREATE INDEX IF NOT EXISTS idx_refunds_date ON Refunds(refund_date);
        CREATE INDEX IF NOT EXISTS idx_refunds_bill ON Refunds(bill_id);
        CREATE INDEX IF NOT EXISTS idx_receipts_patient ON Receipts(patient_id);
        CREATE INDEX IF NOT EXISTS idx_audit_created ON AuditLogs(created_at);
      `);
    },
  },
  {
    version: 2,
    name: 'clinic_expenses',
    up: (db) => {
      db.exec(`
        CREATE TABLE Expenses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          expense_code TEXT NOT NULL UNIQUE,
          category TEXT NOT NULL CHECK(category IN (
            'Maintenance',
            'Materials',
            'Tools & Equipment',
            'Assistant Wages',
            'Sweeper Wages',
            'Other'
          )),
          description TEXT NOT NULL,
          payee TEXT NOT NULL DEFAULT '',
          expense_date TEXT NOT NULL,
          amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
          payment_mode TEXT NOT NULL CHECK(payment_mode IN ('Cash', 'UPI', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other')),
          reference_number TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX idx_expenses_date ON Expenses(expense_date);
        CREATE INDEX idx_expenses_category_date ON Expenses(category, expense_date);
      `);
    },
  },
];

export function runMigrations(db: DatabaseSync): void {
  const hasMetadata = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='Metadata'")
    .get();

  let currentVersion = 0;
  if (hasMetadata) {
    const row = db
      .prepare("SELECT value FROM Metadata WHERE key = 'schema_version'")
      .get() as { value?: string } | undefined;
    currentVersion = row?.value ? parseInt(row.value, 10) : 0;
  }

  for (const migration of migrations) {
    if (migration.version > currentVersion) {
      db.exec('BEGIN IMMEDIATE');
      try {
        migration.up(db);
        const now = new Date().toISOString();
        db.prepare(
          `INSERT INTO Metadata (key, value, updated_at)
           VALUES ('schema_version', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        ).run(String(migration.version), now);
        db.exec('COMMIT');
        currentVersion = migration.version;
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore
        }
        throw err;
      }
    }
  }
}
