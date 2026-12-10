import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ReceiptSnapshot, rupeesToPaise } from '../src/shared/types';
import { createPatient, listPatients } from '../src/main/services/patientService';
import { createTreatment } from '../src/main/services/treatmentService';
import { createBill } from '../src/main/services/billingService';
import { createPayment } from '../src/main/services/paymentService';
import { generateReceiptPdf, getReceiptByPaymentId } from '../src/main/services/receiptService';
import { getDashboardData } from '../src/main/services/dashboardService';
import { generateReportSummary } from '../src/main/services/reportService';
import { exportReportCsv, exportReportExcel, exportReportPdf } from '../src/main/services/exportService';
import { createBackup, restoreBackup, validateBackupFile } from '../src/main/services/backupService';
import { getSettings, updateSettings } from '../src/main/services/settingsService';
import { openClinicDatabase } from '../src/main/database/connection';
import { createTestClinicEnv, TestClinicEnv } from './helpers';

describe('Receipts, Reports, Exports, Settings, and Backup/Restore', () => {
  let env: TestClinicEnv;

  beforeEach(() => {
    env = createTestClinicEnv();
  });

  afterEach(() => {
    env.cleanup();
  });

  it('generates immutable PDF receipts and accurately separates billing vs collection dates', async () => {
    const pt = createPatient(env.db, { name: 'Meera Nair', mobile: '9811122233' });
    const tr = createTreatment(env.db, {
      patientId: pt.id,
      treatmentName: 'Dental Implant',
      visitDate: '2026-10-15',
      status: 'Completed',
    });

    // Bill generated in October = ₹8,000
    const bill = createBill(env.db, {
      patientId: pt.id,
      treatmentId: tr.id,
      billDate: '2026-10-15',
      treatmentAmountPaise: rupeesToPaise(8000),
      discountPaise: 0,
    });

    // Payment 1 received in November = ₹2,000
    const payNov = await createPayment(
      env.db,
      {
        patientId: pt.id,
        billId: bill.id,
        paymentDate: '2026-11-10',
        amountPaise: rupeesToPaise(2000),
        paymentMode: 'UPI',
        paymentType: 'BillPayment',
        referenceNumber: 'UPI-NOV-1',
      },
      env.paths.receiptsDir
    );

    // Payment 2 received later in November = ₹3,000
    const payNov2 = await createPayment(
      env.db,
      {
        patientId: pt.id,
        billId: bill.id,
        paymentDate: '2026-11-20',
        amountPaise: rupeesToPaise(3000),
        paymentMode: 'Cash',
        paymentType: 'BillPayment',
      },
      env.paths.receiptsDir
    );

    // Receipt 1 must freeze historical values (prev=0, curr=2000, totalPaid=2000, rem=6000)
    const rc1 = getReceiptByPaymentId(env.db, payNov.id)!;
    expect(rc1).toBeTruthy();
    expect(fs.existsSync(rc1.pdfPath)).toBe(true);
    expect(fs.readFileSync(rc1.pdfPath).subarray(0, 5).toString()).toBe('%PDF-');

    const snap1 = JSON.parse(rc1.snapshotJson) as ReceiptSnapshot;
    expect(snap1.previousPaymentPaise).toBe(0);
    expect(snap1.currentPaymentPaise).toBe(rupeesToPaise(2000));
    expect(snap1.totalAmountPaidPaise).toBe(rupeesToPaise(2000));
    expect(snap1.remainingOutstandingPaise).toBe(rupeesToPaise(6000));

    // Reprinting Receipt 1 to custom path still produces a valid PDF with original snapshot
    const reprintPath = path.join(env.paths.receiptsDir, 'reprint-rc1.pdf');
    await generateReceiptPdf(env.db, rc1.id, env.paths.receiptsDir, reprintPath);
    expect(fs.existsSync(reprintPath)).toBe(true);
    expect(rc1.previousPaidPaise).toBe(0);

    // Receipt 2 must have prev=2000, curr=3000, totalPaid=5000, rem=3000
    const rc2 = getReceiptByPaymentId(env.db, payNov2.id)!;
    const snap2 = JSON.parse(rc2.snapshotJson) as ReceiptSnapshot;
    expect(snap2.previousPaymentPaise).toBe(rupeesToPaise(2000));
    expect(snap2.currentPaymentPaise).toBe(rupeesToPaise(3000));
    expect(snap2.totalAmountPaidPaise).toBe(rupeesToPaise(5000));
    expect(snap2.remainingOutstandingPaise).toBe(rupeesToPaise(3000));

    // CRITICAL COLLECTION RULE CHECK:
    // October Report: Billed = ₹8,000, Collection = ₹0!
    const octReport = generateReportSummary(env.db, '2026-10-01', '2026-10-31');
    expect(octReport.totalAmountBilledPaise).toBe(rupeesToPaise(8000));
    expect(octReport.totalPaymentsCollectedPaise).toBe(0);
    expect(octReport.netCollectionPaise).toBe(0);

    // November Report: Billed = ₹0, Collection = ₹5,000 (UPI ₹2,000 + Cash ₹3,000)!
    const novReport = generateReportSummary(env.db, '2026-11-01', '2026-11-30');
    expect(novReport.totalAmountBilledPaise).toBe(0);
    expect(novReport.totalPaymentsCollectedPaise).toBe(rupeesToPaise(5000));
    expect(novReport.netCollectionPaise).toBe(rupeesToPaise(5000));
    expect(novReport.totalOutstandingPaise).toBe(rupeesToPaise(3000));
    expect(novReport.modeBreakdown.find((m) => m.mode === 'UPI')?.netPaise).toBe(rupeesToPaise(2000));
    expect(novReport.modeBreakdown.find((m) => m.mode === 'Cash')?.netPaise).toBe(rupeesToPaise(3000));

    // Dashboard metrics for 2026-11-20
    const dash = getDashboardData(env.db, { referenceDate: '2026-11-20' });
    expect(dash.stats.todaysBillingPaise).toBe(0);
    expect(dash.stats.todaysCollectionPaise).toBe(rupeesToPaise(3000));
    expect(dash.stats.monthlyCollectionPaise).toBe(rupeesToPaise(5000));
    expect(dash.stats.totalOutstandingPaise).toBe(rupeesToPaise(3000));

    // Export Report to PDF, XLSX, CSV
    const settings = getSettings(env.db);
    const pdfOut = await exportReportPdf(novReport, settings, path.join(env.paths.exportsDir, 'nov.pdf'));
    const xlsxOut = await exportReportExcel(novReport, settings, path.join(env.paths.exportsDir, 'nov.xlsx'));
    const csvOut = exportReportCsv(novReport, settings, path.join(env.paths.exportsDir, 'nov.csv'));
    expect(fs.statSync(pdfOut).size).toBeGreaterThan(500);
    expect(fs.statSync(xlsxOut).size).toBeGreaterThan(1000);
    expect(fs.readFileSync(csvOut, 'utf8')).toContain('Shri Krishna Dental Clinic');
  });

  it('creates WAL-safe backups, validates integrity, safely restores with auto pre-restore backup, and persists settings', () => {
    // Initial settings check
    const initialSettings = getSettings(env.db);
    expect(initialSettings.clinicName).toBe('Shri Krishna Dental Clinic');
    expect(initialSettings.doctorName).toBe('Dr. Shanand Suresh Wagh');
    expect(initialSettings.dateFormat).toBe('DD-MM-YYYY');

    // Update settings and persist across DB restart
    updateSettings(env.db, {
      clinicAddress: 'MG Road, Nashik',
      contactNumber: '+91 9876543210',
    });
    env.db.close();
    env.setDb(openClinicDatabase(env.paths.databaseFile));
    expect(getSettings(env.db).clinicAddress).toBe('MG Road, Nashik');

    // Create patient 1 & backup
    const p1 = createPatient(env.db, { name: 'Patient One', mobile: '9000000001' });
    const backup = createBackup(env.db, env.paths.backupsDir);
    expect(fs.existsSync(backup.filePath)).toBe(true);

    // Validate backup
    const valid = validateBackupFile(backup.filePath);
    expect(valid.valid).toBe(true);
    expect(valid.integrityOk).toBe(true);
    expect(valid.patientCount).toBe(1);

    // Invalid file validation
    const junkFile = path.join(env.paths.backupsDir, 'corrupt.db');
    fs.writeFileSync(junkFile, 'not a sqlite db');
    expect(validateBackupFile(junkFile).valid).toBe(false);

    // Add patient 2 AFTER backup
    createPatient(env.db, { name: 'Patient Two', mobile: '9000000002' });
    expect(listPatients(env.db)).toHaveLength(2);

    // Restore from backup -> should revert to 1 patient, create safety backup with 2 patients, and keep original backup intact
    const restoreRes = restoreBackup({
      getDb: env.getDb,
      setDb: env.setDb,
      databaseFile: env.paths.databaseFile,
      backupsDir: env.paths.backupsDir,
      backupFilePath: backup.filePath,
    });

    expect(fs.existsSync(backup.filePath)).toBe(true);
    expect(fs.existsSync(restoreRes.safetyBackupPath)).toBe(true);
    expect(validateBackupFile(restoreRes.safetyBackupPath).patientCount).toBe(2);

    const restoredPatients = listPatients(env.db);
    expect(restoredPatients).toHaveLength(1);
    expect(restoredPatients[0].id).toBe(p1.id);
  });
});
