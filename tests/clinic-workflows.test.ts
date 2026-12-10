import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { rupeesToPaise } from '../src/shared/types';
import {
  archivePatient,
  checkDuplicatePatients,
  createPatient,
  getPatient,
  listPatients,
  updatePatient,
} from '../src/main/services/patientService';
import {
  createTreatment,
  createVisit,
  listDailyRecords,
  listTreatments,
  listVisits,
  updateTreatment,
  updateVisit,
} from '../src/main/services/treatmentService';
import {
  checkAppointmentConflicts,
  createAppointment,
  listAppointments,
  rescheduleAppointment,
  updateAppointmentStatus,
} from '../src/main/services/appointmentService';
import { createAdjustment, createBill, getBill, listBills } from '../src/main/services/billingService';
import {
  allocateAdvanceToBill,
  createPayment,
  createRefund,
  getPatientAdvances,
  listBillAllocations,
  listPayments,
} from '../src/main/services/paymentService';
import { createTestClinicEnv, TestClinicEnv } from './helpers';

describe('Clinic Core & Financial Workflows', () => {
  let env: TestClinicEnv;

  beforeEach(() => {
    env = createTestClinicEnv();
  });

  afterEach(() => {
    env.cleanup();
  });

  it('handles patient registration, editing, search, duplicate detection, and archive safeguards', () => {
    const p1 = createPatient(env.db, {
      name: 'Ramesh Kulkarni',
      mobile: '9822011223',
      age: 42,
      gender: 'Male',
      allergies: 'Penicillin',
    });
    expect(p1.patientCode).toBe('SKDC-P-0001');

    const updated = updatePatient(env.db, p1.id, {
      name: 'Ramesh S. Kulkarni',
      mobile: '9822011223',
      age: 43,
      gender: 'Male',
      allergies: 'Penicillin',
    });
    expect(updated.name).toBe('Ramesh S. Kulkarni');
    expect(updated.age).toBe(43);

    // Search by Name, Mobile, Patient ID
    expect(listPatients(env.db, { search: 'Kulkarni' })).toHaveLength(1);
    expect(listPatients(env.db, { search: '9822011223' })).toHaveLength(1);
    expect(listPatients(env.db, { search: 'SKDC-P-0001' })).toHaveLength(1);

    // Duplicate detection on matching mobile
    const dups = checkDuplicatePatients(env.db, { name: 'Someone Else', mobile: '+91 98220 11223' });
    expect(dups).toHaveLength(1);
    expect(dups[0].patient.id).toBe(p1.id);

    expect(() =>
      createPatient(env.db, { name: 'Duplicate Test', mobile: '9822011223' })
    ).toThrow(/duplicate/i);

    // Explicit override creates second patient (e.g. family member)
    const p2 = createPatient(
      env.db,
      { name: 'Sunita Kulkarni', mobile: '9822011223', gender: 'Female' },
      { allowDuplicate: true }
    );
    expect(p2.patientCode).toBe('SKDC-P-0002');

    // Archive and restore
    const archived = archivePatient(env.db, p2.id, true);
    expect(archived.isArchived).toBe(true);
    expect(listPatients(env.db, { includeArchived: false })).toHaveLength(1);
    expect(listPatients(env.db, { includeArchived: true })).toHaveLength(2);
  });

  it('supports multiple treatments per patient and preserves multi-visit history', () => {
    const pt = createPatient(env.db, { name: 'Asha Deshmukh', mobile: '9765001122' });

    const rct = createTreatment(env.db, {
      patientId: pt.id,
      treatmentName: 'Root Canal Treatment',
      description: 'Tooth #36',
      visitDate: '2026-11-01',
      status: 'In Progress',
    });
    const crown = createTreatment(env.db, {
      patientId: pt.id,
      treatmentName: 'Dental Crown',
      description: 'Zirconia crown #36',
      visitDate: '2026-11-15',
      status: 'Planned',
    });

    expect(listTreatments(env.db, { patientId: pt.id })).toHaveLength(2);
    // Initial visit #1 auto-created when visitDate provided
    expect(listVisits(env.db, rct.id)).toHaveLength(1);

    const v2 = createVisit(env.db, {
      treatmentId: rct.id,
      visitDate: '2026-11-05',
      procedureDetails: 'BMP & working length complete',
      status: 'Completed',
    });
    const v3 = createVisit(env.db, {
      treatmentId: rct.id,
      visitDate: '2026-11-12',
      procedureDetails: 'Obturation planned',
      status: 'Planned',
    });

    expect(v2.visitNumber).toBe(2);
    expect(v3.visitNumber).toBe(3);

    // Updating visit 3 never overwrites visit 1 or visit 2
    updateVisit(env.db, v3.id, {
      visitDate: '2026-11-12',
      procedureDetails: 'Obturation & post-op X-ray completed',
      status: 'Completed',
    });
    updateTreatment(env.db, rct.id, {
      patientId: pt.id,
      treatmentName: 'Root Canal Treatment',
      description: 'Tooth #36',
      visitDate: '2026-11-01',
      status: 'Completed',
    });

    const visits = listVisits(env.db, rct.id);
    expect(visits).toHaveLength(3);
    expect(visits[0].visitDate).toBe('2026-11-01');
    expect(visits[1].procedureDetails).toBe('BMP & working length complete');
    expect(visits[2].status).toBe('Completed');

    // Daily records shows visit on 2026-11-05 via multi-visit lookup
    const daily = listDailyRecords(env.db, { date: '2026-11-05' });
    expect(daily.some((d) => d.treatmentId === rct.id)).toBe(true);
    expect(crown.treatmentCode).toBe('SKDC-T-0002');
  });

  it('enforces independent bills, partial/split payments, adjustments, advances, and refunds', async () => {
    const pt = createPatient(env.db, { name: 'Vikram Joshi', mobile: '9911223344' });
    const rct = createTreatment(env.db, {
      patientId: pt.id,
      treatmentName: 'Root Canal Treatment',
      visitDate: '2026-11-01',
      status: 'Completed',
    });
    const crown = createTreatment(env.db, {
      patientId: pt.id,
      treatmentName: 'Dental Crown',
      visitDate: '2026-11-10',
      status: 'Planned',
    });

    // Bill 1: ₹8,000 - ₹500 = ₹7,500
    const bill1 = createBill(env.db, {
      patientId: pt.id,
      treatmentId: rct.id,
      billDate: '2026-11-01',
      treatmentAmountPaise: rupeesToPaise(8000),
      discountPaise: rupeesToPaise(500),
    });
    expect(bill1.finalAmountPaise).toBe(rupeesToPaise(7500));
    expect(bill1.outstandingBalancePaise).toBe(rupeesToPaise(7500));

    // Cannot create duplicate bill for same treatment
    expect(() =>
      createBill(env.db, {
        patientId: pt.id,
        treatmentId: rct.id,
        billDate: '2026-11-02',
        treatmentAmountPaise: rupeesToPaise(1000),
      })
    ).toThrow(/already has bill/i);

    // Payment 1: ₹3,000 (UPI), Payment 2: ₹2,000 (Cash) => Paid ₹5,000, Outstanding ₹2,500
    const pay1 = await createPayment(
      env.db,
      {
        patientId: pt.id,
        billId: bill1.id,
        paymentDate: '2026-11-01',
        amountPaise: rupeesToPaise(3000),
        paymentMode: 'UPI',
        paymentType: 'BillPayment',
        referenceNumber: 'UPI-001',
      },
      env.paths.receiptsDir
    );
    const pay2 = await createPayment(
      env.db,
      {
        patientId: pt.id,
        billId: bill1.id,
        paymentDate: '2026-11-05',
        amountPaise: rupeesToPaise(2000),
        paymentMode: 'Cash',
        paymentType: 'BillPayment',
      },
      env.paths.receiptsDir
    );
    expect(pay1.transactionId).toBe('SKDC-TXN-0001');
    expect(pay2.transactionId).toBe('SKDC-TXN-0002');

    const bill1After = getBill(env.db, bill1.id)!;
    expect(bill1After.totalPaidPaise).toBe(rupeesToPaise(5000));
    expect(bill1After.outstandingBalancePaise).toBe(rupeesToPaise(2500));

    // Prevent overpayment without explicit advance flag
    await expect(
      createPayment(
        env.db,
        {
          patientId: pt.id,
          billId: bill1.id,
          paymentDate: '2026-11-06',
          amountPaise: rupeesToPaise(4000),
          paymentMode: 'Debit Card',
          paymentType: 'BillPayment',
        },
        env.paths.receiptsDir
      )
    ).rejects.toThrow(/exceeds/i);

    // Bill 2 for Crown: ₹10,000 (does NOT merge Bill 1's ₹2,500 outstanding!)
    const bill2 = createBill(env.db, {
      patientId: pt.id,
      treatmentId: crown.id,
      billDate: '2026-11-10',
      treatmentAmountPaise: rupeesToPaise(10000),
      discountPaise: 0,
    });
    expect(bill2.finalAmountPaise).toBe(rupeesToPaise(10000));
    expect(bill2.outstandingBalancePaise).toBe(rupeesToPaise(10000));

    // Cannot archive patient with outstanding balance
    expect(() => archivePatient(env.db, pt.id, true)).toThrow(/outstanding/i);

    // Advance payment of ₹4,000 before allocating
    const advPay = await createPayment(
      env.db,
      {
        patientId: pt.id,
        paymentDate: '2026-11-11',
        amountPaise: rupeesToPaise(4000),
        paymentMode: 'Bank Transfer',
        paymentType: 'Advance',
        referenceNumber: 'NEFT-99',
      },
      env.paths.receiptsDir
    );
    expect(advPay.unallocatedAdvancePaise).toBe(rupeesToPaise(4000));

    // Allocate ₹3,000 from advance to Bill 2 -> Bill 2 outstanding = ₹7,000, remaining advance = ₹1,000
    allocateAdvanceToBill(env.db, {
      paymentId: advPay.id,
      billId: bill2.id,
      amountPaise: rupeesToPaise(3000),
      allocationDate: '2026-11-12',
    });

    const advSummary = getPatientAdvances(env.db, pt.id);
    expect(advSummary.summary.originalAdvancePaise).toBe(rupeesToPaise(4000));
    expect(advSummary.summary.allocatedAdvancePaise).toBe(rupeesToPaise(3000));
    expect(advSummary.summary.remainingAdvancePaise).toBe(rupeesToPaise(1000));

    const bill2AfterAlloc = getBill(env.db, bill2.id)!;
    expect(bill2AfterAlloc.totalPaidPaise).toBe(rupeesToPaise(3000));
    expect(bill2AfterAlloc.outstandingBalancePaise).toBe(rupeesToPaise(7000));

    // Adjustment: Write-off ₹500 on Bill 1 -> Bill 1 effective = ₹7,000, outstanding = ₹2,000
    createAdjustment(env.db, {
      billId: bill1.id,
      adjustmentDate: '2026-11-13',
      adjustmentType: 'WriteOff',
      amountPaise: rupeesToPaise(500),
      reason: 'Courtesy write-off',
    });
    expect(getBill(env.db, bill1.id)!.outstandingBalancePaise).toBe(rupeesToPaise(2000));

    // Refund ₹500 of unallocated advance -> remaining advance = ₹500
    createRefund(env.db, {
      paymentId: advPay.id,
      refundDate: '2026-11-14',
      amountPaise: rupeesToPaise(500),
      refundMode: 'Cash',
      refundSource: 'UnallocatedAdvance',
      reason: 'Patient requested partial advance refund',
    });
    expect(getPatientAdvances(env.db, pt.id).summary.remainingAdvancePaise).toBe(rupeesToPaise(500));

    // Patient totals check:
    // Billed = 7000 + 10000 = 17000
    // Gross Payments = 3000 + 2000 + 4000 = 9000; Refunds = 500 -> Net Paid = 8500
    // Outstanding = 2000 + 7000 = 9000; Available Advance = 500
    const ptFresh = getPatient(env.db, pt.id)!;
    expect(ptFresh.totalBilledPaise).toBe(rupeesToPaise(17000));
    expect(ptFresh.totalPaidPaise).toBe(rupeesToPaise(8500));
    expect(ptFresh.outstandingBalancePaise).toBe(rupeesToPaise(9000));
    expect(ptFresh.availableAdvancePaise).toBe(rupeesToPaise(500));
    expect(listBills(env.db, { patientId: pt.id })).toHaveLength(2);
    expect(listBillAllocations(env.db, bill1.id)).toHaveLength(2);
    expect(listPayments(env.db, { patientId: pt.id })).toHaveLength(3);
  });

  it('handles appointments, conflict detection, and non-destructive rescheduling', () => {
    const p1 = createPatient(env.db, { name: 'Sneha Patil', mobile: '9890001111' });
    const p2 = createPatient(env.db, { name: 'Amit Shah', mobile: '9890002222' });

    const a1 = createAppointment(env.db, {
      patientId: p1.id,
      doctorName: 'Dr. Shanand Suresh Wagh',
      appointmentDate: '2026-12-01',
      appointmentTime: '10:00',
      durationMinutes: 30,
    });

    // Overlapping slot for same doctor at 10:15
    const conflicts = checkAppointmentConflicts(env.db, {
      appointmentDate: '2026-12-01',
      appointmentTime: '10:15',
      durationMinutes: 30,
      doctorName: 'Dr. Shanand Suresh Wagh',
    });
    expect(conflicts).toHaveLength(1);

    expect(() =>
      createAppointment(env.db, {
        patientId: p2.id,
        doctorName: 'Dr. Shanand Suresh Wagh',
        appointmentDate: '2026-12-01',
        appointmentTime: '10:15',
        durationMinutes: 30,
      })
    ).toThrow(/conflict/i);

    // Non-overlapping slot at 10:30 succeeds
    const a2 = createAppointment(env.db, {
      patientId: p2.id,
      doctorName: 'Dr. Shanand Suresh Wagh',
      appointmentDate: '2026-12-01',
      appointmentTime: '10:30',
      durationMinutes: 30,
    });

    // Reschedule a1 -> preserves a1 as Rescheduled, creates a3
    const a3 = rescheduleAppointment(env.db, a1.id, {
      appointmentDate: '2026-12-02',
      appointmentTime: '11:00',
    });
    expect(a3.rescheduledFromId).toBe(a1.id);

    const all = listAppointments(env.db, { patientId: p1.id });
    expect(all).toHaveLength(2);
    expect(all.find((a) => a.id === a1.id)?.status).toBe('Rescheduled');
    expect(all.find((a) => a.id === a3.id)?.status).toBe('Scheduled');

    updateAppointmentStatus(env.db, a2.id, 'Completed');
    updateAppointmentStatus(env.db, a3.id, 'No-Show');

    const dec2 = listAppointments(env.db, { date: '2026-12-02' });
    expect(dec2[0].status).toBe('No-Show');
  });
});
