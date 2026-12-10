import { DatabaseSync } from 'node:sqlite';
import { PAYMENT_MODES, PaymentMode, ReportSummary } from '@shared/types';
import { assertIsoDate } from '@shared/validation';
import { listBills } from './billingService';
import { listPatients } from './patientService';

export function generateReportSummary(
  db: DatabaseSync,
  startDateInput: string,
  endDateInput: string
): ReportSummary {
  const startDate = assertIsoDate(startDateInput, 'Start date');
  const endDate = assertIsoDate(endDateInput, 'End date');

  // Bills generated in date range (Billing)
  const billsRow = db
    .prepare(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(final_amount_paise), 0) as total
       FROM Bills
       WHERE is_void = 0 AND bill_date >= ? AND bill_date <= ?`
    )
    .get(startDate, endDate) as { cnt: number; total: number };

  const adjDelta = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN adjustment_type = 'CorrectionAdd' THEN amount_paise ELSE -amount_paise END), 0) as d
           FROM Adjustments
           WHERE adjustment_date >= ? AND adjustment_date <= ?`
        )
        .get(startDate, endDate) as { d: number }
    ).d
  );

  const totalBillsGenerated = Number(billsRow.cnt);
  const totalAmountBilledPaise = Math.max(0, Number(billsRow.total) + adjDelta);

  // Payments received in date range (Collection strictly by payment_date!)
  const totalPaymentsCollectedPaise = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_paise), 0) as total
           FROM Payments
           WHERE payment_date >= ? AND payment_date <= ?`
        )
        .get(startDate, endDate) as { total: number }
    ).total
  );

  const totalRefundsPaise = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_paise), 0) as total
           FROM Refunds
           WHERE refund_date >= ? AND refund_date <= ?`
        )
        .get(startDate, endDate) as { total: number }
    ).total
  );

  const netCollectionPaise = totalPaymentsCollectedPaise - totalRefundsPaise;

  // Current total outstanding across all clinic bills (and treatments/patients in period)
  const allBills = listBills(db);
  const totalOutstandingPaise = allBills.reduce((s, b) => s + b.outstandingBalancePaise, 0);

  // Patients treated in period (from Treatments visit_date/procedure_date or TreatmentVisits visit_date)
  const patientsTreatedCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(DISTINCT patient_id) as cnt FROM (
             SELECT patient_id FROM Treatments
             WHERE is_archived = 0 AND (
               (visit_date >= ? AND visit_date <= ?) OR (procedure_date >= ? AND procedure_date <= ?)
             )
             UNION
             SELECT patient_id FROM TreatmentVisits
             WHERE visit_date >= ? AND visit_date <= ?
           )`
        )
        .get(startDate, endDate, startDate, endDate, startDate, endDate) as { cnt: number }
    ).cnt
  );

  const totalTreatmentsCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM Treatments
           WHERE is_archived = 0 AND (
             (visit_date >= ? AND visit_date <= ?)
             OR (procedure_date >= ? AND procedure_date <= ?)
             OR (substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?)
           )`
        )
        .get(startDate, endDate, startDate, endDate, startDate, endDate) as { cnt: number }
    ).cnt
  );

  // Mode breakdown (collection by payment_date minus refunds by refund_date)
  const modeBreakdown = PAYMENT_MODES.map((mode: PaymentMode) => {
    const pay = db
      .prepare(
        `SELECT COALESCE(SUM(amount_paise), 0) as total, COUNT(*) as cnt
         FROM Payments
         WHERE payment_mode = ? AND payment_date >= ? AND payment_date <= ?`
      )
      .get(mode, startDate, endDate) as { total: number; cnt: number };
    const ref = db
      .prepare(
        `SELECT COALESCE(SUM(amount_paise), 0) as total
         FROM Refunds
         WHERE refund_mode = ? AND refund_date >= ? AND refund_date <= ?`
      )
      .get(mode, startDate, endDate) as { total: number };
    const grossPaise = Number(pay.total);
    const refundedPaise = Number(ref.total);
    return {
      mode,
      grossPaise,
      refundedPaise,
      netPaise: grossPaise - refundedPaise,
      count: Number(pay.cnt),
    };
  });

  // Treatment-wise revenue (billing in range, collections in range linked to that treatment name)
  const treatmentNamesRows = db
    .prepare('SELECT DISTINCT treatment_name FROM Treatments WHERE is_archived = 0 ORDER BY treatment_name ASC')
    .all() as { treatment_name: string }[];

  const treatmentWiseRevenue = treatmentNamesRows
    .map(({ treatment_name }) => {
      const trCount = Number(
        (
          db
            .prepare(
              `SELECT COUNT(*) as cnt FROM Treatments
               WHERE is_archived = 0 AND treatment_name = ?
                 AND ((visit_date >= ? AND visit_date <= ?) OR (substr(created_at, 1, 10) >= ? AND substr(created_at, 1, 10) <= ?))`
            )
            .get(treatment_name, startDate, endDate, startDate, endDate) as { cnt: number }
        ).cnt
      );
      const billedPaise = Number(
        (
          db
            .prepare(
              `SELECT COALESCE(SUM(b.final_amount_paise), 0) as s
               FROM Bills b
               JOIN Treatments t ON t.id = b.treatment_id
               WHERE b.is_void = 0 AND t.treatment_name = ? AND b.bill_date >= ? AND b.bill_date <= ?`
            )
            .get(treatment_name, startDate, endDate) as { s: number }
        ).s
      );
      const collectedGross = Number(
        (
          db
            .prepare(
              `SELECT COALESCE(SUM(py.amount_paise), 0) as s
               FROM Payments py
               JOIN Treatments t ON t.id = py.treatment_id
               WHERE t.treatment_name = ? AND py.payment_date >= ? AND py.payment_date <= ?`
            )
            .get(treatment_name, startDate, endDate) as { s: number }
        ).s
      );
      const refunded = Number(
        (
          db
            .prepare(
              `SELECT COALESCE(SUM(rf.amount_paise), 0) as s
               FROM Refunds rf
               JOIN Treatments t ON t.id = rf.treatment_id
               WHERE t.treatment_name = ? AND rf.refund_date >= ? AND rf.refund_date <= ?`
            )
            .get(treatment_name, startDate, endDate) as { s: number }
        ).s
      );
      const matchingBills = allBills.filter((b) => b.treatmentName === treatment_name);
      const outstandingPaise = matchingBills.reduce((s, b) => s + b.outstandingBalancePaise, 0);

      return {
        treatmentName: treatment_name,
        treatmentCount: trCount,
        billedPaise,
        collectedPaise: collectedGross - refunded,
        outstandingPaise,
      };
    })
    .filter((row) => row.treatmentCount > 0 || row.billedPaise > 0 || row.collectedPaise > 0 || row.outstandingPaise > 0);

  // Patient-wise summary
  const allPatients = listPatients(db);
  const patientWiseSummary = allPatients
    .map((p) => {
      const billedInPeriod = Number(
        (
          db
            .prepare(
              `SELECT COALESCE(SUM(final_amount_paise), 0) as s
               FROM Bills WHERE is_void = 0 AND patient_id = ? AND bill_date >= ? AND bill_date <= ?`
            )
            .get(p.id, startDate, endDate) as { s: number }
        ).s
      );
      const paidInPeriod = Number(
        (
          db
            .prepare(
              `SELECT COALESCE(SUM(amount_paise), 0) as s
               FROM Payments WHERE patient_id = ? AND payment_date >= ? AND payment_date <= ?`
            )
            .get(p.id, startDate, endDate) as { s: number }
        ).s
      );
      const refInPeriod = Number(
        (
          db
            .prepare(
              `SELECT COALESCE(SUM(amount_paise), 0) as s
               FROM Refunds WHERE patient_id = ? AND refund_date >= ? AND refund_date <= ?`
            )
            .get(p.id, startDate, endDate) as { s: number }
        ).s
      );
      return {
        patientId: p.id,
        patientCode: p.patientCode,
        patientName: p.name,
        mobile: p.mobile,
        billedPaise: billedInPeriod,
        collectedPaise: paidInPeriod - refInPeriod,
        outstandingPaise: p.outstandingBalancePaise,
        advancePaise: p.availableAdvancePaise,
      };
    })
    .filter((p) => p.billedPaise > 0 || p.collectedPaise !== 0 || p.outstandingPaise > 0 || p.advancePaise > 0);

  // Daily breakdown across dates that had billing, payment, or refund activity
  const dateRows = db
    .prepare(
      `SELECT DISTINCT d FROM (
         SELECT bill_date as d FROM Bills WHERE is_void = 0 AND bill_date >= ? AND bill_date <= ?
         UNION
         SELECT payment_date as d FROM Payments WHERE payment_date >= ? AND payment_date <= ?
         UNION
         SELECT refund_date as d FROM Refunds WHERE refund_date >= ? AND refund_date <= ?
       ) ORDER BY d ASC`
    )
    .all(startDate, endDate, startDate, endDate, startDate, endDate) as { d: string }[];

  const dailyBreakdown = dateRows.map(({ d }) => {
    const b = db
      .prepare('SELECT COUNT(*) as cnt, COALESCE(SUM(final_amount_paise), 0) as s FROM Bills WHERE is_void = 0 AND bill_date = ?')
      .get(d) as { cnt: number; s: number };
    const c = Number(
      (db.prepare('SELECT COALESCE(SUM(amount_paise), 0) as s FROM Payments WHERE payment_date = ?').get(d) as { s: number }).s
    );
    const r = Number(
      (db.prepare('SELECT COALESCE(SUM(amount_paise), 0) as s FROM Refunds WHERE refund_date = ?').get(d) as { s: number }).s
    );
    return {
      date: d,
      billsCount: Number(b.cnt),
      billedPaise: Number(b.s),
      collectedPaise: c,
      refundsPaise: r,
      netCollectionPaise: c - r,
    };
  });

  return {
    startDate,
    endDate,
    totalBillsGenerated,
    totalAmountBilledPaise,
    totalPaymentsCollectedPaise,
    totalRefundsPaise,
    netCollectionPaise,
    totalOutstandingPaise,
    patientsTreatedCount,
    totalTreatmentsCount,
    modeBreakdown,
    treatmentWiseRevenue,
    patientWiseSummary,
    dailyBreakdown,
  };
}
