import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import {
  AllocateAdvanceInput,
  Payment,
  PaymentAllocation,
  PaymentInput,
  PaymentMode,
  PaymentType,
  ReceiptSnapshot,
  Refund,
  RefundInput,
} from '@shared/types';
import {
  validateAllocateAdvanceInput,
  validatePaymentInput,
  validateRefundInput,
  ValidationError,
} from '@shared/validation';
import { runInTransaction } from '../database/connection';
import { logAudit } from './auditService';
import { getBill } from './billingService';
import { getSettings } from './settingsService';
import { generateReceiptPdf } from './receiptService';

function computePaymentBreakdown(db: DatabaseSync, paymentId: number, amountPaise: number) {
  const allocatedAmountPaise = Number(
    (
      db
        .prepare('SELECT COALESCE(SUM(allocated_amount_paise), 0) as a FROM PaymentAllocations WHERE payment_id = ?')
        .get(paymentId) as { a: number }
    ).a
  );
  const refundedFromAdvancePaise = Number(
    (
      db
        .prepare(
          "SELECT COALESCE(SUM(amount_paise), 0) as r FROM Refunds WHERE payment_id = ? AND refund_source = 'UnallocatedAdvance'"
        )
        .get(paymentId) as { r: number }
    ).r
  );
  const refundedFromBillPaise = Number(
    (
      db
        .prepare(
          "SELECT COALESCE(SUM(amount_paise), 0) as r FROM Refunds WHERE payment_id = ? AND refund_source = 'AllocatedBillPayment'"
        )
        .get(paymentId) as { r: number }
    ).r
  );
  const unallocatedAdvancePaise = Math.max(0, amountPaise - allocatedAmountPaise - refundedFromAdvancePaise);
  return {
    allocatedAmountPaise,
    refundedFromAdvancePaise,
    refundedFromBillPaise,
    unallocatedAdvancePaise,
  };
}

function mapPayment(db: DatabaseSync, r: Record<string, unknown>): Payment {
  const id = Number(r.id);
  const amountPaise = Number(r.amount_paise);
  const breakdown = computePaymentBreakdown(db, id, amountPaise);
  return {
    id,
    transactionId: String(r.transaction_id),
    patientId: Number(r.patient_id),
    patientName: String(r.patient_name ?? ''),
    patientCode: String(r.patient_code ?? ''),
    treatmentId: r.treatment_id ? Number(r.treatment_id) : null,
    treatmentCode: r.treatment_code ? String(r.treatment_code) : null,
    treatmentName: r.treatment_name ? String(r.treatment_name) : null,
    billId: r.bill_id ? Number(r.bill_id) : null,
    billNumber: r.bill_number ? String(r.bill_number) : null,
    paymentDate: String(r.payment_date),
    amountPaise,
    ...breakdown,
    paymentMode: String(r.payment_mode) as PaymentMode,
    paymentType: String(r.payment_type) as PaymentType,
    referenceNumber: String(r.reference_number ?? ''),
    notes: String(r.notes ?? ''),
    receiptId: r.receipt_id ? Number(r.receipt_id) : null,
    receiptNumber: r.receipt_number ? String(r.receipt_number) : null,
    createdAt: String(r.created_at),
  };
}

export function listPayments(
  db: DatabaseSync,
  filters: {
    patientId?: number;
    billId?: number;
    startDate?: string;
    endDate?: string;
    paymentMode?: string;
    search?: string;
  } = {}
): Payment[] {
  let sql = `
    SELECT py.*, p.name as patient_name, p.patient_code as patient_code,
           t.treatment_code as treatment_code, t.treatment_name as treatment_name,
           b.bill_number as bill_number, rc.id as receipt_id, rc.receipt_number as receipt_number
    FROM Payments py
    JOIN Patients p ON p.id = py.patient_id
    LEFT JOIN Treatments t ON t.id = py.treatment_id
    LEFT JOIN Bills b ON b.id = py.bill_id
    LEFT JOIN Receipts rc ON rc.payment_id = py.id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  if (filters.patientId) {
    sql += ' AND py.patient_id = ?';
    params.push(filters.patientId);
  }
  if (filters.billId) {
    sql += ` AND (py.bill_id = ? OR EXISTS (SELECT 1 FROM PaymentAllocations pa WHERE pa.payment_id = py.id AND pa.bill_id = ?))`;
    params.push(filters.billId, filters.billId);
  }
  if (filters.startDate) {
    sql += ' AND py.payment_date >= ?';
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    sql += ' AND py.payment_date <= ?';
    params.push(filters.endDate);
  }
  if (filters.paymentMode && filters.paymentMode !== 'All') {
    sql += ' AND py.payment_mode = ?';
    params.push(filters.paymentMode);
  }
  if (filters.search?.trim()) {
    const like = `%${filters.search.trim()}%`;
    sql += ` AND (py.transaction_id LIKE ? OR py.reference_number LIKE ? OR p.name LIKE ? OR p.patient_code LIKE ? OR COALESCE(b.bill_number,'') LIKE ?)`;
    params.push(like, like, like, like, like);
  }
  sql += ' ORDER BY py.payment_date DESC, py.id DESC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((r) => mapPayment(db, r));
}

export function listBillAllocations(db: DatabaseSync, billId: number): PaymentAllocation[] {
  const rows = db
    .prepare(
      `SELECT pa.*, py.transaction_id as transaction_id, b.bill_number as bill_number, t.treatment_name as treatment_name
       FROM PaymentAllocations pa
       JOIN Payments py ON py.id = pa.payment_id
       JOIN Bills b ON b.id = pa.bill_id
       JOIN Treatments t ON t.id = pa.treatment_id
       WHERE pa.bill_id = ?
       ORDER BY pa.allocation_date ASC, pa.id ASC`
    )
    .all(billId) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: Number(r.id),
    paymentId: Number(r.payment_id),
    transactionId: String(r.transaction_id),
    billId: Number(r.bill_id),
    billNumber: String(r.bill_number),
    patientId: Number(r.patient_id),
    treatmentId: Number(r.treatment_id),
    treatmentName: String(r.treatment_name),
    allocatedAmountPaise: Number(r.allocated_amount_paise),
    allocationDate: String(r.allocation_date),
    isFromAdvance: Number(r.is_from_advance) === 1,
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function getPatientAdvances(db: DatabaseSync, patientId: number) {
  const payments = listPayments(db, { patientId });
  const advancePayments = payments.filter((p) => p.unallocatedAdvancePaise > 0);
  const originalAdvancePaise = payments
    .filter((p) => p.paymentType === 'Advance')
    .reduce((acc, p) => acc + p.amountPaise, 0);
  const allocatedAdvancePaise = Number(
    (
      db
        .prepare('SELECT COALESCE(SUM(allocated_amount_paise), 0) as a FROM PaymentAllocations WHERE patient_id = ? AND is_from_advance = 1')
        .get(patientId) as { a: number }
    ).a
  );
  const refundedAdvancePaise = Number(
    (
      db
        .prepare("SELECT COALESCE(SUM(amount_paise), 0) as r FROM Refunds WHERE patient_id = ? AND refund_source = 'UnallocatedAdvance'")
        .get(patientId) as { r: number }
    ).r
  );
  const remainingAdvancePaise = payments.reduce((acc, p) => acc + p.unallocatedAdvancePaise, 0);

  return {
    availablePayments: advancePayments,
    summary: {
      originalAdvancePaise,
      allocatedAdvancePaise,
      refundedAdvancePaise,
      remainingAdvancePaise,
    },
  };
}

export async function createPayment(
  db: DatabaseSync,
  input: PaymentInput,
  receiptsDir: string
): Promise<Payment> {
  const valid = validatePaymentInput(input);
  const patient = db
    .prepare('SELECT id, name, patient_code, mobile FROM Patients WHERE id = ?')
    .get(valid.patientId) as { id: number; name: string; patient_code: string; mobile: string } | undefined;
  if (!patient) throw new ValidationError('Patient not found.');

  const settings = getSettings(db);
  const now = new Date().toISOString();

  const { paymentId, receiptId } = runInTransaction(db, () => {
    let bill = valid.billId ? getBill(db, valid.billId) : null;
    let allocatedToBill = 0;
    let previousPaidOnBill = 0;
    let effectiveBillTotal = 0;
    let remainingAfter = 0;
    let treatmentId: number | null = valid.treatmentId ?? null;
    let treatmentName = '';
    let treatmentCode = '';
    let doctorName = settings.doctorName;
    let billNumber = '';

    if (valid.paymentType === 'BillPayment') {
      if (!bill) throw new ValidationError('Selected bill does not exist.');
      if (bill.patientId !== valid.patientId) {
        throw new ValidationError('Selected bill does not belong to this patient.');
      }
      if (valid.amountPaise > bill.outstandingBalancePaise && !valid.allowExcessAsAdvance) {
        throw new ValidationError(
          `Payment amount exceeds the bill's outstanding balance. Enable "Record excess as advance" if you wish to credit the surplus to the patient's advance balance.`
        );
      }

      allocatedToBill = Math.min(valid.amountPaise, bill.outstandingBalancePaise);
      previousPaidOnBill = bill.totalPaidPaise;
      effectiveBillTotal = bill.effectiveBillAmountPaise;
      remainingAfter = Math.max(0, bill.outstandingBalancePaise - allocatedToBill);
      treatmentId = bill.treatmentId;
      treatmentName = bill.treatmentName;
      treatmentCode = bill.treatmentCode;
      doctorName = bill.doctorName || settings.doctorName;
      billNumber = bill.billNumber;
    } else if (treatmentId) {
      const tr = db
        .prepare('SELECT id, treatment_code, treatment_name, doctor_name FROM Treatments WHERE id = ? AND patient_id = ?')
        .get(treatmentId, valid.patientId) as
        | { id: number; treatment_code: string; treatment_name: string; doctor_name: string }
        | undefined;
      if (tr) {
        treatmentCode = tr.treatment_code;
        treatmentName = tr.treatment_name;
        doctorName = tr.doctor_name || settings.doctorName;
      }
    }

    const nextPayNum = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Payments').get() as { nxt: number }).nxt
    );
    const transactionId = `SKDC-TXN-${String(nextPayNum).padStart(4, '0')}`;

    const payRes = db
      .prepare(
        `INSERT INTO Payments (
          transaction_id, patient_id, treatment_id, bill_id, payment_date,
          amount_paise, payment_mode, payment_type, reference_number, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        transactionId,
        valid.patientId,
        treatmentId,
        bill ? bill.id : null,
        valid.paymentDate,
        valid.amountPaise,
        valid.paymentMode,
        valid.paymentType,
        valid.referenceNumber ?? '',
        valid.notes ?? '',
        now
      );
    const newPaymentId = Number(payRes.lastInsertRowid);

    if (bill && allocatedToBill > 0) {
      db.prepare(
        `INSERT INTO PaymentAllocations (
          payment_id, bill_id, patient_id, treatment_id, allocated_amount_paise,
          allocation_date, is_from_advance, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(
        newPaymentId,
        bill.id,
        valid.patientId,
        bill.treatmentId,
        allocatedToBill,
        valid.paymentDate,
        valid.notes ?? '',
        now
      );
    }

    const nextRcpNum = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Receipts').get() as { nxt: number }).nxt
    );
    const receiptNumber = `SKDC-RCP-${String(nextRcpNum).padStart(4, '0')}`;
    const totalPaidOnBillNow = bill ? previousPaidOnBill + allocatedToBill : valid.amountPaise;

    const snapshot: ReceiptSnapshot = {
      clinicName: settings.clinicName,
      clinicAddress: settings.clinicAddress,
      contactNumber: settings.contactNumber,
      emailAddress: settings.emailAddress,
      clinicLogoPath: settings.clinicLogoPath,
      receiptHeaderNote: settings.receiptHeaderNote,
      receiptFooterNote: settings.receiptFooterNote,
      receiptFormat: settings.receiptFormat,
      receiptNumber,
      receiptDate: valid.paymentDate,
      transactionId,
      paymentType: valid.paymentType,
      paymentMode: valid.paymentMode,
      referenceNumber: valid.referenceNumber ?? '',
      patientName: patient.name,
      patientCode: patient.patient_code,
      patientMobile: patient.mobile,
      treatmentName,
      treatmentCode,
      billNumber,
      totalTreatmentBillPaise: effectiveBillTotal,
      previousPaymentPaise: previousPaidOnBill,
      currentPaymentPaise: valid.amountPaise,
      totalAmountPaidPaise: totalPaidOnBillNow,
      remainingOutstandingPaise: remainingAfter,
      doctorName,
      notes: valid.notes ?? '',
    };

    const pdfPath = path.join(receiptsDir, `${receiptNumber}.pdf`);
    const rcpRes = db
      .prepare(
        `INSERT INTO Receipts (
          receipt_number, payment_id, patient_id, treatment_id, bill_id, receipt_date,
          bill_amount_paise, previous_paid_paise, current_payment_paise, total_paid_paise,
          remaining_outstanding_paise, payment_mode, doctor_name, pdf_path, snapshot_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        receiptNumber,
        newPaymentId,
        valid.patientId,
        treatmentId,
        bill ? bill.id : null,
        valid.paymentDate,
        effectiveBillTotal,
        previousPaidOnBill,
        valid.amountPaise,
        totalPaidOnBillNow,
        remainingAfter,
        valid.paymentMode,
        doctorName,
        pdfPath,
        JSON.stringify(snapshot),
        now
      );

    const newReceiptId = Number(rcpRes.lastInsertRowid);
    logAudit(
      db,
      'Payment',
      transactionId,
      'CREATE',
      `Recorded ${valid.paymentType} ${transactionId} (${valid.paymentMode}) of ${valid.amountPaise} paise for ${patient.name}`
    );

    return { paymentId: newPaymentId, receiptId: newReceiptId };
  });

  // Render PDF receipt immediately after commit
  await generateReceiptPdf(db, receiptId, receiptsDir);

  return listPayments(db, { patientId: valid.patientId }).find((p) => p.id === paymentId)!;
}

export function allocateAdvanceToBill(db: DatabaseSync, input: AllocateAdvanceInput): PaymentAllocation {
  const valid = validateAllocateAdvanceInput(input);
  const bill = getBill(db, valid.billId);
  if (!bill) throw new ValidationError('Target bill not found.');

  const payment = listPayments(db, { patientId: bill.patientId }).find((p) => p.id === valid.paymentId);
  if (!payment) {
    throw new ValidationError('Advance payment not found for this patient.');
  }
  if (valid.amountPaise > payment.unallocatedAdvancePaise) {
    throw new ValidationError('Allocation amount exceeds remaining unallocated advance on this payment.');
  }
  if (valid.amountPaise > bill.outstandingBalancePaise) {
    throw new ValidationError('Allocation amount exceeds the bill outstanding balance.');
  }

  const now = new Date().toISOString();
  const allocId = runInTransaction(db, () => {
    const res = db
      .prepare(
        `INSERT INTO PaymentAllocations (
          payment_id, bill_id, patient_id, treatment_id, allocated_amount_paise,
          allocation_date, is_from_advance, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .run(
        payment.id,
        bill.id,
        bill.patientId,
        bill.treatmentId,
        valid.amountPaise,
        valid.allocationDate,
        valid.notes ?? `Advance allocated from ${payment.transactionId}`,
        now
      );
    logAudit(
      db,
      'PaymentAllocation',
      payment.transactionId,
      'ALLOCATE_ADVANCE',
      `Allocated ${valid.amountPaise} paise advance from ${payment.transactionId} to bill ${bill.billNumber}`
    );
    return Number(res.lastInsertRowid);
  });

  return listBillAllocations(db, bill.id).find((a) => a.id === allocId)!;
}

export function listRefunds(
  db: DatabaseSync,
  filters: { patientId?: number; billId?: number; startDate?: string; endDate?: string } = {}
): Refund[] {
  let sql = `
    SELECT rf.*, py.transaction_id as transaction_id, p.name as patient_name, p.patient_code as patient_code,
           b.bill_number as bill_number, t.treatment_name as treatment_name
    FROM Refunds rf
    JOIN Payments py ON py.id = rf.payment_id
    JOIN Patients p ON p.id = rf.patient_id
    LEFT JOIN Bills b ON b.id = rf.bill_id
    LEFT JOIN Treatments t ON t.id = rf.treatment_id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  if (filters.patientId) {
    sql += ' AND rf.patient_id = ?';
    params.push(filters.patientId);
  }
  if (filters.billId) {
    sql += ' AND rf.bill_id = ?';
    params.push(filters.billId);
  }
  if (filters.startDate) {
    sql += ' AND rf.refund_date >= ?';
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    sql += ' AND rf.refund_date <= ?';
    params.push(filters.endDate);
  }
  sql += ' ORDER BY rf.refund_date DESC, rf.id DESC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: Number(r.id),
    refundCode: String(r.refund_code),
    paymentId: Number(r.payment_id),
    transactionId: String(r.transaction_id ?? ''),
    patientId: Number(r.patient_id),
    patientName: String(r.patient_name ?? ''),
    patientCode: String(r.patient_code ?? ''),
    billId: r.bill_id ? Number(r.bill_id) : null,
    billNumber: r.bill_number ? String(r.bill_number) : null,
    treatmentId: r.treatment_id ? Number(r.treatment_id) : null,
    treatmentName: r.treatment_name ? String(r.treatment_name) : null,
    refundDate: String(r.refund_date),
    amountPaise: Number(r.amount_paise),
    refundMode: String(r.refund_mode) as PaymentMode,
    refundSource: String(r.refund_source) as Refund['refundSource'],
    referenceNumber: String(r.reference_number ?? ''),
    reason: String(r.reason),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
  }));
}

export function createRefund(db: DatabaseSync, input: RefundInput): Refund {
  const valid = validateRefundInput(input);
  const paymentRow = db.prepare('SELECT * FROM Payments WHERE id = ?').get(valid.paymentId) as
    | Record<string, unknown>
    | undefined;
  if (!paymentRow) throw new ValidationError('Original payment transaction not found.');

  const payment = listPayments(db, { patientId: Number(paymentRow.patient_id) }).find(
    (p) => p.id === valid.paymentId
  )!;

  let billId: number | null = valid.billId ?? null;
  let treatmentId: number | null = payment.treatmentId;

  if (valid.refundSource === 'AllocatedBillPayment') {
    if (!billId) billId = payment.billId;
    if (!billId) throw new ValidationError('A bill must be specified when refunding an allocated bill payment.');
    const allocatedForBill = Number(
      (
        db
          .prepare('SELECT COALESCE(SUM(allocated_amount_paise), 0) as a FROM PaymentAllocations WHERE payment_id = ? AND bill_id = ?')
          .get(payment.id, billId) as { a: number }
      ).a
    );
    const alreadyRefundedOnBill = Number(
      (
        db
          .prepare(
            "SELECT COALESCE(SUM(amount_paise), 0) as r FROM Refunds WHERE payment_id = ? AND bill_id = ? AND refund_source = 'AllocatedBillPayment'"
          )
          .get(payment.id, billId) as { r: number }
      ).r
    );
    const refundableOnBill = allocatedForBill - alreadyRefundedOnBill;
    if (valid.amountPaise > refundableOnBill) {
      throw new ValidationError('Refund amount exceeds net amount allocated from this payment to the selected bill.');
    }
    const bill = getBill(db, billId);
    if (bill) treatmentId = bill.treatmentId;
  } else {
    billId = null;
    if (valid.amountPaise > payment.unallocatedAdvancePaise) {
      throw new ValidationError('Refund amount exceeds remaining unallocated advance on this payment.');
    }
  }

  const now = new Date().toISOString();
  const refundId = runInTransaction(db, () => {
    const nextNum = Number(
      (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nxt FROM Refunds').get() as { nxt: number }).nxt
    );
    const refundCode = `SKDC-RFD-${String(nextNum).padStart(4, '0')}`;

    const res = db
      .prepare(
        `INSERT INTO Refunds (
          refund_code, payment_id, patient_id, bill_id, treatment_id, refund_date,
          amount_paise, refund_mode, refund_source, reference_number, reason, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        refundCode,
        payment.id,
        payment.patientId,
        billId,
        treatmentId,
        valid.refundDate,
        valid.amountPaise,
        valid.refundMode,
        valid.refundSource,
        valid.referenceNumber ?? '',
        valid.reason,
        valid.notes ?? '',
        now
      );

    logAudit(
      db,
      'Refund',
      refundCode,
      'CREATE',
      `Issued refund ${refundCode} of ${valid.amountPaise} paise against ${payment.transactionId} (${valid.reason})`
    );
    return Number(res.lastInsertRowid);
  });

  return listRefunds(db, { patientId: payment.patientId }).find((r) => r.id === refundId)!;
}
