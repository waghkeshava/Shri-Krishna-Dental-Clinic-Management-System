import {
  AdjustmentInput,
  AllocateAdvanceInput,
  APPOINTMENT_STATUSES,
  AppointmentInput,
  BillInput,
  ClinicSettings,
  EXPENSE_CATEGORIES,
  ExpenseInput,
  PAYMENT_MODES,
  PatientInput,
  PaymentInput,
  RefundInput,
  TREATMENT_STATUSES,
  TreatmentInput,
  TreatmentVisitInput,
  VISIT_STATUSES,
} from './types';

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function cleanString(val: unknown, maxLen = 1000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function assertIsoDate(val: unknown, label: string): string {
  const s = cleanString(val, 20);
  if (!ISO_DATE_RE.test(s)) {
    throw new ValidationError(`${label} must be a valid date (YYYY-MM-DD).`);
  }
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    throw new ValidationError(`${label} is not a valid calendar date.`);
  }
  return s;
}

export function assertOptionalIsoDate(val: unknown, label: string): string {
  const s = cleanString(val, 20);
  if (!s) return '';
  return assertIsoDate(s, label);
}

export function assertTime(val: unknown, label: string): string {
  const s = cleanString(val, 10);
  if (!TIME_RE.test(s)) {
    throw new ValidationError(`${label} must be in HH:MM (24-hour) format.`);
  }
  return s;
}

export function assertPositiveInt(val: unknown, label: string): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ValidationError(`${label} must be a positive whole amount.`);
  }
  return num;
}

export function assertNonNegativeInt(val: unknown, label: string): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isInteger(num) || num < 0) {
    throw new ValidationError(`${label} must be zero or a positive amount.`);
  }
  return num;
}

export function validatePatientInput(input: PatientInput): PatientInput {
  const name = cleanString(input.name, 120);
  if (name.length < 2) {
    throw new ValidationError('Patient name is required (minimum 2 characters).');
  }
  const mobile = cleanString(input.mobile, 20);
  if (mobile && !/^[0-9+\-\s]{7,20}$/.test(mobile)) {
    throw new ValidationError('Mobile number contains invalid characters.');
  }
  let age: number | null = null;
  if (input.age !== undefined && input.age !== null && String(input.age) !== '') {
    const parsed = Number(input.age);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 130) {
      throw new ValidationError('Age must be between 0 and 130.');
    }
    age = parsed;
  }
  const dob = assertOptionalIsoDate(input.dob, 'Date of Birth');
  const email = cleanString(input.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError('Email address format is invalid.');
  }
  return {
    name,
    mobile,
    age,
    dob,
    gender: cleanString(input.gender, 20),
    address: cleanString(input.address, 400),
    email,
    medicalHistory: cleanString(input.medicalHistory, 2000),
    allergies: cleanString(input.allergies, 1000),
    notes: cleanString(input.notes, 2000),
  };
}

export function validateTreatmentInput(input: TreatmentInput): TreatmentInput {
  const patientId = assertPositiveInt(input.patientId, 'Patient');
  const treatmentName = cleanString(input.treatmentName, 160);
  if (!treatmentName) {
    throw new ValidationError('Treatment name is required.');
  }
  if (!TREATMENT_STATUSES.includes(input.status)) {
    throw new ValidationError('Invalid treatment status.');
  }
  const appointmentTime = cleanString(input.appointmentTime, 10);
  if (appointmentTime) {
    assertTime(appointmentTime, 'Appointment time');
  }
  return {
    patientId,
    doctorId: input.doctorId ? assertPositiveInt(input.doctorId, 'Doctor') : null,
    doctorName: cleanString(input.doctorName, 120),
    treatmentName,
    description: cleanString(input.description, 2000),
    visitDate: assertOptionalIsoDate(input.visitDate, 'Visit date'),
    procedureDate: assertOptionalIsoDate(input.procedureDate, 'Procedure date'),
    appointmentDate: assertOptionalIsoDate(input.appointmentDate, 'Appointment date'),
    appointmentTime,
    status: input.status,
    notes: cleanString(input.notes, 2000),
  };
}

export function validateTreatmentVisitInput(input: TreatmentVisitInput): TreatmentVisitInput {
  const treatmentId = assertPositiveInt(input.treatmentId, 'Treatment');
  const visitDate = assertIsoDate(input.visitDate, 'Visit date');
  const procedureDetails = cleanString(input.procedureDetails, 2000);
  if (!procedureDetails) {
    throw new ValidationError('Procedure details are required for a visit.');
  }
  if (!VISIT_STATUSES.includes(input.status)) {
    throw new ValidationError('Invalid visit status.');
  }
  return {
    treatmentId,
    visitDate,
    procedureDetails,
    doctorId: input.doctorId ? assertPositiveInt(input.doctorId, 'Doctor') : null,
    doctorName: cleanString(input.doctorName, 120),
    status: input.status,
    notes: cleanString(input.notes, 2000),
  };
}

export function validateAppointmentInput(input: AppointmentInput): AppointmentInput {
  const patientId = assertPositiveInt(input.patientId, 'Patient');
  const doctorName = cleanString(input.doctorName, 120);
  if (!doctorName) {
    throw new ValidationError('Doctor name is required.');
  }
  const appointmentDate = assertIsoDate(input.appointmentDate, 'Appointment date');
  const appointmentTime = assertTime(input.appointmentTime, 'Appointment time');
  const durationMinutes = input.durationMinutes ? assertPositiveInt(input.durationMinutes, 'Duration') : 30;
  if (durationMinutes < 5 || durationMinutes > 480) {
    throw new ValidationError('Duration must be between 5 and 480 minutes.');
  }
  return {
    patientId,
    treatmentId: input.treatmentId ? assertPositiveInt(input.treatmentId, 'Treatment') : null,
    doctorId: input.doctorId ? assertPositiveInt(input.doctorId, 'Doctor') : null,
    doctorName,
    appointmentDate,
    appointmentTime,
    durationMinutes,
    notes: cleanString(input.notes, 1000),
  };
}

export function validateAppointmentStatus(status: string): void {
  if (!APPOINTMENT_STATUSES.includes(status as never)) {
    throw new ValidationError('Invalid appointment status.');
  }
}

export function validateBillInput(input: BillInput): BillInput {
  const patientId = assertPositiveInt(input.patientId, 'Patient');
  const treatmentId = assertPositiveInt(input.treatmentId, 'Treatment');
  const billDate = assertIsoDate(input.billDate, 'Bill date');
  const treatmentAmountPaise = assertPositiveInt(input.treatmentAmountPaise, 'Treatment amount');
  const discountPaise = assertNonNegativeInt(input.discountPaise ?? 0, 'Discount');
  if (discountPaise > treatmentAmountPaise) {
    throw new ValidationError('Discount cannot exceed treatment amount.');
  }
  return {
    patientId,
    treatmentId,
    billDate,
    treatmentAmountPaise,
    discountPaise,
    notes: cleanString(input.notes, 1000),
  };
}

export function validatePaymentInput(input: PaymentInput): PaymentInput {
  const patientId = assertPositiveInt(input.patientId, 'Patient');
  const paymentDate = assertIsoDate(input.paymentDate, 'Payment date');
  const amountPaise = assertPositiveInt(input.amountPaise, 'Payment amount');
  if (!PAYMENT_MODES.includes(input.paymentMode)) {
    throw new ValidationError('Invalid payment mode.');
  }
  if (input.paymentType !== 'BillPayment' && input.paymentType !== 'Advance') {
    throw new ValidationError('Invalid payment type.');
  }
  if (input.paymentType === 'BillPayment' && !input.billId) {
    throw new ValidationError('A bill must be selected for a bill payment.');
  }
  return {
    patientId,
    billId: input.billId ? assertPositiveInt(input.billId, 'Bill') : null,
    treatmentId: input.treatmentId ? assertPositiveInt(input.treatmentId, 'Treatment') : null,
    paymentDate,
    amountPaise,
    paymentMode: input.paymentMode,
    paymentType: input.paymentType,
    referenceNumber: cleanString(input.referenceNumber, 120),
    notes: cleanString(input.notes, 1000),
    allowExcessAsAdvance: Boolean(input.allowExcessAsAdvance),
  };
}

export function validateAllocateAdvanceInput(input: AllocateAdvanceInput): AllocateAdvanceInput {
  return {
    paymentId: assertPositiveInt(input.paymentId, 'Advance payment'),
    billId: assertPositiveInt(input.billId, 'Bill'),
    amountPaise: assertPositiveInt(input.amountPaise, 'Allocation amount'),
    allocationDate: assertIsoDate(input.allocationDate, 'Allocation date'),
    notes: cleanString(input.notes, 1000),
  };
}

export function validateAdjustmentInput(input: AdjustmentInput): AdjustmentInput {
  const validTypes = ['DiscountAdjustment', 'WriteOff', 'CorrectionAdd', 'CorrectionSubtract'];
  if (!validTypes.includes(input.adjustmentType)) {
    throw new ValidationError('Invalid adjustment type.');
  }
  const reason = cleanString(input.reason, 400);
  if (!reason) {
    throw new ValidationError('Adjustment reason is required.');
  }
  return {
    billId: assertPositiveInt(input.billId, 'Bill'),
    adjustmentDate: assertIsoDate(input.adjustmentDate, 'Adjustment date'),
    adjustmentType: input.adjustmentType,
    amountPaise: assertPositiveInt(input.amountPaise, 'Adjustment amount'),
    reason,
    notes: cleanString(input.notes, 1000),
  };
}

export function validateRefundInput(input: RefundInput): RefundInput {
  if (!PAYMENT_MODES.includes(input.refundMode)) {
    throw new ValidationError('Invalid refund mode.');
  }
  if (input.refundSource !== 'AllocatedBillPayment' && input.refundSource !== 'UnallocatedAdvance') {
    throw new ValidationError('Invalid refund source.');
  }
  const reason = cleanString(input.reason, 400);
  if (!reason) {
    throw new ValidationError('Refund reason is required.');
  }
  return {
    paymentId: assertPositiveInt(input.paymentId, 'Payment'),
    billId: input.billId ? assertPositiveInt(input.billId, 'Bill') : null,
    refundDate: assertIsoDate(input.refundDate, 'Refund date'),
    amountPaise: assertPositiveInt(input.amountPaise, 'Refund amount'),
    refundMode: input.refundMode,
    refundSource: input.refundSource,
    referenceNumber: cleanString(input.referenceNumber, 120),
    reason,
    notes: cleanString(input.notes, 1000),
  };
}

export function validateExpenseInput(input: ExpenseInput): ExpenseInput {
  if (!EXPENSE_CATEGORIES.includes(input.category)) {
    throw new ValidationError('Invalid expense category.');
  }
  if (!PAYMENT_MODES.includes(input.paymentMode)) {
    throw new ValidationError('Invalid expense payment mode.');
  }

  const description = cleanString(input.description, 240);
  if (!description) {
    throw new ValidationError('Expense description is required.');
  }

  const payee = cleanString(input.payee, 160);
  if (
    (input.category === 'Assistant Wages' || input.category === 'Sweeper Wages') &&
    !payee
  ) {
    throw new ValidationError('Enter the staff member name for wage expenses.');
  }

  return {
    category: input.category,
    description,
    payee,
    expenseDate: assertIsoDate(input.expenseDate, 'Expense date'),
    amountPaise: assertPositiveInt(input.amountPaise, 'Expense amount'),
    paymentMode: input.paymentMode,
    referenceNumber: cleanString(input.referenceNumber, 120),
    notes: cleanString(input.notes, 1000),
  };
}

export function validateSettingsInput(input: Partial<ClinicSettings>): Partial<ClinicSettings> {
  const out: Partial<ClinicSettings> = {};
  if (input.clinicName !== undefined) {
    const v = cleanString(input.clinicName, 160);
    if (!v) throw new ValidationError('Clinic Name cannot be empty.');
    out.clinicName = v;
  }
  if (input.doctorName !== undefined) {
    const v = cleanString(input.doctorName, 160);
    if (!v) throw new ValidationError('Doctor Name cannot be empty.');
    out.doctorName = v;
  }
  if (input.clinicLogoPath !== undefined) out.clinicLogoPath = cleanString(input.clinicLogoPath, 500);
  if (input.clinicAddress !== undefined) out.clinicAddress = cleanString(input.clinicAddress, 500);
  if (input.contactNumber !== undefined) out.contactNumber = cleanString(input.contactNumber, 60);
  if (input.emailAddress !== undefined) {
    const email = cleanString(input.emailAddress, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ValidationError('Clinic email format is invalid.');
    }
    out.emailAddress = email;
  }
  if (input.currencySymbol !== undefined) out.currencySymbol = cleanString(input.currencySymbol, 10) || '₹';
  if (input.currencyCode !== undefined) out.currencyCode = cleanString(input.currencyCode, 10) || 'INR';
  if (input.dateFormat !== undefined) {
    if (!['DD-MM-YYYY', 'YYYY-MM-DD', 'MM-DD-YYYY'].includes(input.dateFormat)) {
      throw new ValidationError('Invalid date format.');
    }
    out.dateFormat = input.dateFormat;
  }
  if (input.receiptFormat !== undefined) {
    if (!['A4', 'A5'].includes(input.receiptFormat)) {
      throw new ValidationError('Invalid receipt format.');
    }
    out.receiptFormat = input.receiptFormat;
  }
  if (input.receiptHeaderNote !== undefined) out.receiptHeaderNote = cleanString(input.receiptHeaderNote, 400);
  if (input.receiptFooterNote !== undefined) out.receiptFooterNote = cleanString(input.receiptFooterNote, 400);
  return out;
}
