import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rupeesToPaise } from '../src/shared/types';
import { createPatient, getPatient } from '../src/main/services/patientService';
import { createTreatment } from '../src/main/services/treatmentService';
import { createBill, getBill } from '../src/main/services/billingService';
import { createPayment, listPayments } from '../src/main/services/paymentService';
import { getReceiptByPaymentId } from '../src/main/services/receiptService';
import { exportPaymentsCsv } from '../src/main/services/exportService';
import { getSettings } from '../src/main/services/settingsService';
import { buildReceiptPrintHtml, buildReportPrintHtml } from '../src/main/services/printingService';
import { generateReportSummary } from '../src/main/services/reportService';
import { createTestClinicEnv, TestClinicEnv } from './helpers';

describe('Excess-as-Advance, Print HTML, and Payment CSV Export', () => {
  let env: TestClinicEnv;

  beforeEach(() => {
    env = createTestClinicEnv();
  });

  afterEach(() => {
    env.cleanup();
  });

  it('allocates bill portion and records surplus as patient advance when allowExcessAsAdvance is true', async () => {
    const pt = createPatient(env.db, { name: 'Kiran Rao', mobile: '9822334455' });
    const tr = createTreatment(env.db, {
      patientId: pt.id,
      treatmentName: 'Tooth Extraction',
      visitDate: '2026-11-25',
      status: 'Completed',
    });
    const bill = createBill(env.db, {
      patientId: pt.id,
      treatmentId: tr.id,
      billDate: '2026-11-25',
      treatmentAmountPaise: rupeesToPaise(7500),
    });

    // Patient sends single ₹10,000 UPI payment with allowExcessAsAdvance: true
    const pay = await createPayment(
      env.db,
      {
        patientId: pt.id,
        billId: bill.id,
        paymentDate: '2026-11-25',
        amountPaise: rupeesToPaise(10000),
        paymentMode: 'UPI',
        paymentType: 'BillPayment',
        referenceNumber: 'UPI-EXCESS-10K',
        allowExcessAsAdvance: true,
      },
      env.paths.receiptsDir
    );

    expect(pay.allocatedAmountPaise).toBe(rupeesToPaise(7500));
    expect(pay.unallocatedAdvancePaise).toBe(rupeesToPaise(2500));

    const updatedBill = getBill(env.db, bill.id)!;
    expect(updatedBill.outstandingBalancePaise).toBe(0);
    expect(updatedBill.totalPaidPaise).toBe(rupeesToPaise(7500));

    const updatedPt = getPatient(env.db, pt.id)!;
    expect(updatedPt.totalPaidPaise).toBe(rupeesToPaise(10000));
    expect(updatedPt.availableAdvancePaise).toBe(rupeesToPaise(2500));
    expect(updatedPt.outstandingBalancePaise).toBe(0);

    // Export Payment History CSV & Build Print HTML
    const settings = getSettings(env.db);
    const payments = listPayments(env.db);
    const csvPath = exportPaymentsCsv(
      payments,
      settings,
      path.join(env.paths.exportsDir, 'payments.csv')
    );
    const csvContent = fs.readFileSync(csvPath, 'utf8');
    expect(csvContent).toContain('UPI-EXCESS-10K');
    expect(csvContent).toContain('Kiran Rao');

    const rc = getReceiptByPaymentId(env.db, pay.id)!;
    const rcHtml = buildReceiptPrintHtml(JSON.parse(rc.snapshotJson), settings.dateFormat);
    expect(rcHtml).toContain('Shri Krishna Dental Clinic');
    expect(rcHtml).toContain('Dr. Shanand Suresh Wagh');
    expect(rcHtml).toContain('₹10,000');

    const report = generateReportSummary(env.db, '2026-11-01', '2026-11-30');
    const rptHtml = buildReportPrintHtml(report, settings);
    expect(rptHtml).toContain('Shri Krishna Dental Clinic');
    expect(rptHtml).toContain('₹10,000');
  });
});
