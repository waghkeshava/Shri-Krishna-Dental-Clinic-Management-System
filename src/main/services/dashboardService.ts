import { DatabaseSync } from 'node:sqlite';
import {
  DashboardData,
  getLocalMonthPrefix,
  getLocalTodayISO,
  paiseToRupees,
} from '@shared/types';
import { listAppointments } from './appointmentService';
import { listBills } from './billingService';
import { listPatients } from './patientService';
import { listPayments } from './paymentService';
import { listDailyRecords } from './treatmentService';

function getBillingForRange(db: DatabaseSync, startDate: string, endDate: string): number {
  const billsSum = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(final_amount_paise), 0) as s
           FROM Bills WHERE is_void = 0 AND bill_date >= ? AND bill_date <= ?`
        )
        .get(startDate, endDate) as { s: number }
    ).s
  );
  const adjSum = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(CASE WHEN adjustment_type = 'CorrectionAdd' THEN amount_paise ELSE -amount_paise END), 0) as s
           FROM Adjustments WHERE adjustment_date >= ? AND adjustment_date <= ?`
        )
        .get(startDate, endDate) as { s: number }
    ).s
  );
  return Math.max(0, billsSum + adjSum);
}

function getCollectionForRange(db: DatabaseSync, startDate: string, endDate: string): number {
  const paySum = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_paise), 0) as s
           FROM Payments WHERE payment_date >= ? AND payment_date <= ?`
        )
        .get(startDate, endDate) as { s: number }
    ).s
  );
  const refSum = Number(
    (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_paise), 0) as s
           FROM Refunds WHERE refund_date >= ? AND refund_date <= ?`
        )
        .get(startDate, endDate) as { s: number }
    ).s
  );
  return paySum - refSum;
}

export function getDashboardData(
  db: DatabaseSync,
  options: { referenceDate?: string } = {}
): DashboardData {
  const today = options.referenceDate || getLocalTodayISO();
  const monthPrefix = today.slice(0, 7) || getLocalMonthPrefix();
  const monthStart = `${monthPrefix}-01`;
  const monthEnd = `${monthPrefix}-31`;

  const totalPatients = Number(
    (db.prepare('SELECT COUNT(*) as c FROM Patients WHERE is_archived = 0').get() as { c: number }).c
  );
  const totalTreatments = Number(
    (db.prepare('SELECT COUNT(*) as c FROM Treatments WHERE is_archived = 0').get() as { c: number }).c
  );
  const todaysAppointments = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM Appointments
           WHERE appointment_date = ? AND status IN ('Scheduled', 'Completed')`
        )
        .get(today) as { c: number }
    ).c
  );
  const completedTreatments = Number(
    (
      db
        .prepare("SELECT COUNT(*) as c FROM Treatments WHERE is_archived = 0 AND status = 'Completed'")
        .get() as { c: number }
    ).c
  );
  const pendingTreatments = Number(
    (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM Treatments WHERE is_archived = 0 AND status IN ('Planned', 'In Progress', 'On Hold')"
        )
        .get() as { c: number }
    ).c
  );

  const todaysBillingPaise = getBillingForRange(db, today, today);
  const todaysCollectionPaise = getCollectionForRange(db, today, today);
  const monthlyBillingPaise = getBillingForRange(db, monthStart, monthEnd);
  const monthlyCollectionPaise = getCollectionForRange(db, monthStart, monthEnd);

  const allBills = listBills(db);
  const totalOutstandingPaise = allBills.reduce((sum, b) => sum + b.outstandingBalancePaise, 0);

  const recentPatients = listPatients(db).slice(0, 6);
  const recentPayments = listPayments(db).slice(0, 6);
  const upcomingAppointments = listAppointments(db, { startDate: today, status: 'Scheduled' }).slice(0, 8);
  const todaysTreatments = listDailyRecords(db, { date: today }).slice(0, 10);

  // Daily chart: last 14 days ending on `today`
  const dailyCollectionChart: DashboardData['dailyCollectionChart'] = [];
  const [ty, tm, td] = today.split('-').map(Number);
  const baseDate = new Date(ty, tm - 1, td);
  for (let i = 13; i >= 0; i--) {
    const dt = new Date(baseDate);
    dt.setDate(baseDate.getDate() - i);
    const iso = getLocalTodayISO(dt);
    const label = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
    dailyCollectionChart.push({
      date: iso,
      label,
      collection: paiseToRupees(getCollectionForRange(db, iso, iso)),
      billing: paiseToRupees(getBillingForRange(db, iso, iso)),
    });
  }

  // Monthly chart: last 6 months ending on `monthPrefix`
  const monthlyCollectionChart: DashboardData['monthlyCollectionChart'] = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(ty, tm - 1 - i, 1);
    const mPref = getLocalMonthPrefix(dt);
    const mStart = `${mPref}-01`;
    const mEnd = `${mPref}-31`;
    monthlyCollectionChart.push({
      month: mPref,
      label: `${monthNames[dt.getMonth()]} ${String(dt.getFullYear()).slice(-2)}`,
      collection: paiseToRupees(getCollectionForRange(db, mStart, mEnd)),
      billing: paiseToRupees(getBillingForRange(db, mStart, mEnd)),
    });
  }

  // Payment mode distribution (actual payments collected across clinic)
  const modeRows = db
    .prepare(
      `SELECT payment_mode as mode, COALESCE(SUM(amount_paise), 0) as total, COUNT(*) as cnt
       FROM Payments
       GROUP BY payment_mode
       ORDER BY total DESC`
    )
    .all() as { mode: string; total: number; cnt: number }[];
  const paymentModeChart = modeRows.map((r) => ({
    mode: r.mode,
    amount: paiseToRupees(Number(r.total)),
    count: Number(r.cnt),
  }));

  // Treatment status distribution
  const statusRows = db
    .prepare(
      `SELECT status, COUNT(*) as cnt FROM Treatments WHERE is_archived = 0 GROUP BY status`
    )
    .all() as { status: string; cnt: number }[];
  const treatmentStatusChart = statusRows.map((r) => ({
    status: r.status,
    count: Number(r.cnt),
  }));

  return {
    stats: {
      totalPatients,
      totalTreatments,
      todaysAppointments,
      completedTreatments,
      pendingTreatments,
      todaysBillingPaise,
      todaysCollectionPaise,
      totalOutstandingPaise,
      monthlyCollectionPaise,
      monthlyBillingPaise,
    },
    recentPatients,
    recentPayments,
    upcomingAppointments,
    todaysTreatments,
    dailyCollectionChart,
    monthlyCollectionChart,
    paymentModeChart,
    treatmentStatusChart,
  };
}
