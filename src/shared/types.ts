export type TreatmentStatus = 'Planned' | 'In Progress' | 'Completed' | 'On Hold';
export type VisitStatus = 'Planned' | 'In Progress' | 'Completed' | 'On Hold' | 'Cancelled';
export type AppointmentStatus = 'Scheduled' | 'Rescheduled' | 'Completed' | 'Cancelled' | 'No-Show';
export type PaymentMode = 'Cash' | 'UPI' | 'Debit Card' | 'Credit Card' | 'Bank Transfer' | 'Other';
export type PaymentType = 'BillPayment' | 'Advance';
export type ExpenseCategory =
  | 'Maintenance'
  | 'Materials'
  | 'Tools & Equipment'
  | 'Assistant Wages'
  | 'Sweeper Wages'
  | 'Other';
export type AdjustmentType = 'DiscountAdjustment' | 'WriteOff' | 'CorrectionAdd' | 'CorrectionSubtract';
export type RefundSource = 'AllocatedBillPayment' | 'UnallocatedAdvance';

export const TREATMENT_STATUSES: TreatmentStatus[] = ['Planned', 'In Progress', 'Completed', 'On Hold'];
export const VISIT_STATUSES: VisitStatus[] = ['Planned', 'In Progress', 'Completed', 'On Hold', 'Cancelled'];
export const APPOINTMENT_STATUSES: AppointmentStatus[] = ['Scheduled', 'Rescheduled', 'Completed', 'Cancelled', 'No-Show'];
export const PAYMENT_MODES: PaymentMode[] = ['Cash', 'UPI', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other'];
export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Maintenance',
  'Materials',
  'Tools & Equipment',
  'Assistant Wages',
  'Sweeper Wages',
  'Other',
];

export interface ClinicSettings {
  clinicName: string;
  doctorName: string;
  clinicLogoPath: string;
  clinicAddress: string;
  contactNumber: string;
  emailAddress: string;
  currencySymbol: string;
  currencyCode: string;
  dateFormat: 'DD-MM-YYYY' | 'YYYY-MM-DD' | 'MM-DD-YYYY';
  receiptFormat: 'A4' | 'A5';
  receiptHeaderNote: string;
  receiptFooterNote: string;
}

export interface Doctor {
  id: number;
  name: string;
  specialization: string;
  mobile: string;
  email: string;
  registrationNo: string;
  isActive: boolean;
  createdAt: string;
}

export interface Patient {
  id: number;
  patientCode: string;
  name: string;
  mobile: string;
  age: number | null;
  dob: string;
  gender: string;
  address: string;
  email: string;
  medicalHistory: string;
  allergies: string;
  notes: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PatientWithFinancials extends Patient {
  totalBilledPaise: number;
  totalPaidPaise: number;
  totalAllocatedPaise: number;
  availableAdvancePaise: number;
  outstandingBalancePaise: number;
  treatmentCount: number;
  lastVisitDate: string | null;
}

export interface PatientInput {
  name: string;
  mobile?: string;
  age?: number | null;
  dob?: string;
  gender?: string;
  address?: string;
  email?: string;
  medicalHistory?: string;
  allergies?: string;
  notes?: string;
}

export interface DuplicatePatientMatch {
  patient: Patient;
  matchReason: string;
}

export interface Treatment {
  id: number;
  treatmentCode: string;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  doctorId: number | null;
  doctorName: string;
  treatmentName: string;
  description: string;
  visitDate: string;
  procedureDate: string;
  appointmentDate: string;
  appointmentTime: string;
  status: TreatmentStatus;
  notes: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  visitCount?: number;
  billId?: number | null;
  billNumber?: string | null;
  finalAmountPaise?: number;
  paidAmountPaise?: number;
  outstandingPaise?: number;
}

export interface TreatmentInput {
  patientId: number;
  doctorId?: number | null;
  doctorName?: string;
  treatmentName: string;
  description?: string;
  visitDate?: string;
  procedureDate?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  status: TreatmentStatus;
  notes?: string;
}

export interface TreatmentVisit {
  id: number;
  visitCode: string;
  treatmentId: number;
  patientId: number;
  visitNumber: number;
  visitDate: string;
  procedureDetails: string;
  doctorId: number | null;
  doctorName: string;
  status: VisitStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TreatmentVisitInput {
  treatmentId: number;
  visitDate: string;
  procedureDetails: string;
  doctorId?: number | null;
  doctorName?: string;
  status: VisitStatus;
  notes?: string;
}

export interface Appointment {
  id: number;
  appointmentCode: string;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  patientMobile?: string;
  treatmentId: number | null;
  treatmentName?: string;
  treatmentCode?: string;
  doctorId: number | null;
  doctorName: string;
  appointmentDate: string;
  appointmentTime: string;
  durationMinutes: number;
  status: AppointmentStatus;
  rescheduledFromId: number | null;
  cancelReason: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentInput {
  patientId: number;
  treatmentId?: number | null;
  doctorId?: number | null;
  doctorName: string;
  appointmentDate: string;
  appointmentTime: string;
  durationMinutes?: number;
  notes?: string;
}

export interface AppointmentConflict {
  conflictingAppointment: Appointment;
  reason: string;
}

export interface Bill {
  id: number;
  billNumber: string;
  patientId: number;
  patientName: string;
  patientCode: string;
  patientMobile: string;
  treatmentId: number;
  treatmentCode: string;
  treatmentName: string;
  doctorName: string;
  billDate: string;
  treatmentAmountPaise: number;
  discountPaise: number;
  finalAmountPaise: number;
  adjustmentDeltaPaise: number;
  effectiveBillAmountPaise: number;
  grossAllocatedPaise: number;
  refundedPaise: number;
  totalPaidPaise: number;
  outstandingBalancePaise: number;
  notes: string;
  isVoid: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BillInput {
  patientId: number;
  treatmentId: number;
  billDate: string;
  treatmentAmountPaise: number;
  discountPaise?: number;
  notes?: string;
}

export interface Payment {
  id: number;
  transactionId: string;
  patientId: number;
  patientName: string;
  patientCode: string;
  treatmentId: number | null;
  treatmentCode: string | null;
  treatmentName: string | null;
  billId: number | null;
  billNumber: string | null;
  paymentDate: string;
  amountPaise: number;
  allocatedAmountPaise: number;
  refundedFromAdvancePaise: number;
  refundedFromBillPaise: number;
  unallocatedAdvancePaise: number;
  paymentMode: PaymentMode;
  paymentType: PaymentType;
  referenceNumber: string;
  notes: string;
  receiptId: number | null;
  receiptNumber: string | null;
  createdAt: string;
}

export interface PaymentInput {
  patientId: number;
  billId?: number | null;
  treatmentId?: number | null;
  paymentDate: string;
  amountPaise: number;
  paymentMode: PaymentMode;
  paymentType: PaymentType;
  referenceNumber?: string;
  notes?: string;
  allowExcessAsAdvance?: boolean;
}

export interface PaymentAllocation {
  id: number;
  paymentId: number;
  transactionId: string;
  billId: number;
  billNumber: string;
  patientId: number;
  treatmentId: number;
  treatmentName: string;
  allocatedAmountPaise: number;
  allocationDate: string;
  isFromAdvance: boolean;
  notes: string;
  createdAt: string;
}

export interface AllocateAdvanceInput {
  paymentId: number;
  billId: number;
  amountPaise: number;
  allocationDate: string;
  notes?: string;
}

export interface Adjustment {
  id: number;
  adjustmentCode: string;
  patientId: number;
  patientName?: string;
  billId: number;
  billNumber?: string;
  treatmentId: number;
  treatmentName?: string;
  adjustmentDate: string;
  adjustmentType: AdjustmentType;
  amountPaise: number;
  reason: string;
  notes: string;
  createdAt: string;
}

export interface AdjustmentInput {
  billId: number;
  adjustmentDate: string;
  adjustmentType: AdjustmentType;
  amountPaise: number;
  reason: string;
  notes?: string;
}

export interface Refund {
  id: number;
  refundCode: string;
  paymentId: number;
  transactionId?: string;
  patientId: number;
  patientName?: string;
  patientCode?: string;
  billId: number | null;
  billNumber?: string | null;
  treatmentId: number | null;
  treatmentName?: string | null;
  refundDate: string;
  amountPaise: number;
  refundMode: PaymentMode;
  refundSource: RefundSource;
  referenceNumber: string;
  reason: string;
  notes: string;
  createdAt: string;
}

export interface RefundInput {
  paymentId: number;
  billId?: number | null;
  refundDate: string;
  amountPaise: number;
  refundMode: PaymentMode;
  refundSource: RefundSource;
  referenceNumber?: string;
  reason: string;
  notes?: string;
}

export interface Expense {
  id: number;
  expenseCode: string;
  category: ExpenseCategory;
  description: string;
  payee: string;
  expenseDate: string;
  amountPaise: number;
  paymentMode: PaymentMode;
  referenceNumber: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseInput {
  category: ExpenseCategory;
  description: string;
  payee?: string;
  expenseDate: string;
  amountPaise: number;
  paymentMode: PaymentMode;
  referenceNumber?: string;
  notes?: string;
}

export interface ExpenseFilters {
  startDate?: string;
  endDate?: string;
  category?: ExpenseCategory | 'All';
  search?: string;
}

export interface Receipt {
  id: number;
  receiptNumber: string;
  paymentId: number;
  transactionId: string;
  patientId: number;
  patientName: string;
  patientCode: string;
  treatmentId: number | null;
  treatmentCode: string | null;
  treatmentName: string | null;
  billId: number | null;
  billNumber: string | null;
  receiptDate: string;
  billAmountPaise: number;
  previousPaidPaise: number;
  currentPaymentPaise: number;
  totalPaidPaise: number;
  remainingOutstandingPaise: number;
  paymentMode: PaymentMode;
  doctorName: string;
  pdfPath: string;
  snapshotJson: string;
  createdAt: string;
}

export interface ReceiptSnapshot {
  clinicName: string;
  clinicAddress: string;
  contactNumber: string;
  emailAddress: string;
  clinicLogoPath: string;
  receiptHeaderNote: string;
  receiptFooterNote: string;
  receiptFormat: 'A4' | 'A5';
  receiptNumber: string;
  receiptDate: string;
  transactionId: string;
  paymentType: PaymentType;
  paymentMode: PaymentMode;
  referenceNumber: string;
  patientName: string;
  patientCode: string;
  patientMobile: string;
  treatmentName: string;
  treatmentCode: string;
  billNumber: string;
  totalTreatmentBillPaise: number;
  previousPaymentPaise: number;
  currentPaymentPaise: number;
  totalAmountPaidPaise: number;
  remainingOutstandingPaise: number;
  doctorName: string;
  notes: string;
}

export interface AuditLog {
  id: number;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  detailsJson: string;
  createdAt: string;
}

export interface DailyTreatmentRecord {
  treatmentId: number;
  treatmentCode: string;
  treatmentName: string;
  patientId: number;
  patientCode: string;
  patientName: string;
  patientMobile: string;
  visitDate: string;
  doctorName: string;
  treatmentStatus: TreatmentStatus;
  billId: number | null;
  billNumber: string | null;
  billAmountPaise: number;
  paidAmountPaise: number;
  outstandingAmountPaise: number;
  paymentStatus: 'Unbilled' | 'Paid' | 'Partial' | 'Unpaid';
}

export interface DashboardData {
  stats: {
    totalPatients: number;
    totalTreatments: number;
    todaysAppointments: number;
    completedTreatments: number;
    pendingTreatments: number;
    todaysBillingPaise: number;
    todaysCollectionPaise: number;
    totalOutstandingPaise: number;
    monthlyCollectionPaise: number;
    monthlyBillingPaise: number;
  };
  recentPatients: PatientWithFinancials[];
  recentPayments: Payment[];
  upcomingAppointments: Appointment[];
  todaysTreatments: DailyTreatmentRecord[];
  dailyCollectionChart: { date: string; label: string; collection: number; billing: number }[];
  monthlyCollectionChart: { month: string; label: string; collection: number; billing: number }[];
  paymentModeChart: { mode: string; amount: number; count: number }[];
  treatmentStatusChart: { status: string; count: number }[];
}

export interface ReportSummary {
  startDate: string;
  endDate: string;
  totalBillsGenerated: number;
  totalAmountBilledPaise: number;
  totalPaymentsCollectedPaise: number;
  totalRefundsPaise: number;
  netCollectionPaise: number;
  totalOutstandingPaise: number;
  patientsTreatedCount: number;
  totalTreatmentsCount: number;
  modeBreakdown: { mode: PaymentMode; grossPaise: number; refundedPaise: number; netPaise: number; count: number }[];
  treatmentWiseRevenue: { treatmentName: string; treatmentCount: number; billedPaise: number; collectedPaise: number; outstandingPaise: number }[];
  patientWiseSummary: { patientId: number; patientCode: string; patientName: string; mobile: string; billedPaise: number; collectedPaise: number; outstandingPaise: number; advancePaise: number }[];
  dailyBreakdown: { date: string; billsCount: number; billedPaise: number; collectedPaise: number; refundsPaise: number; netCollectionPaise: number }[];
}

export interface BackupFileInfo {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  createdAt: string;
}

export interface BackupValidationResult {
  valid: boolean;
  schemaVersion: string | null;
  integrityOk: boolean;
  patientCount: number;
  billCount: number;
  paymentCount: number;
  error?: string;
}

export interface BackupRestoreResult {
  restoredFrom: string;
  safetyBackupPath: string;
  validation: BackupValidationResult;
}

// ---------- Money & Date Helpers ----------

export function rupeesToPaise(rupees: number | string): number {
  const num = typeof rupees === 'string' ? Number(rupees) : rupees;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatINR(paise: number, symbol = '₹'): string {
  const safe = Number.isFinite(paise) ? paise : 0;
  const negative = safe < 0;
  const absRupees = Math.abs(safe) / 100;
  const formatted = absRupees.toLocaleString('en-IN', {
    minimumFractionDigits: absRupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${negative ? '-' : ''}${symbol}${formatted}`;
}

export function getLocalTodayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalMonthPrefix(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatDateDisplay(
  isoDate: string | null | undefined,
  dateFormat: 'DD-MM-YYYY' | 'YYYY-MM-DD' | 'MM-DD-YYYY' = 'DD-MM-YYYY'
): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, yyyy, mm, dd] = match;
  if (dateFormat === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
  if (dateFormat === 'MM-DD-YYYY') return `${mm}-${dd}-${yyyy}`;
  return `${dd}-${mm}-${yyyy}`;
}
