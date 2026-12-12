import type {
  Adjustment,
  AdjustmentInput,
  AllocateAdvanceInput,
  Appointment,
  AppointmentConflict,
  AppointmentInput,
  AppointmentStatus,
  AuditLog,
  BackupFileInfo,
  BackupRestoreResult,
  BackupValidationResult,
  Bill,
  BillInput,
  ClinicSettings,
  DailyTreatmentRecord,
  DashboardData,
  Doctor,
  DuplicatePatientMatch,
  Expense,
  ExpenseFilters,
  ExpenseInput,
  PatientInput,
  PatientWithFinancials,
  Payment,
  PaymentAllocation,
  PaymentInput,
  Receipt,
  Refund,
  RefundInput,
  ReportSummary,
  Treatment,
  TreatmentInput,
  TreatmentVisit,
  TreatmentVisitInput,
} from '@shared/types';

export interface PatientProfileData {
  patient: PatientWithFinancials;
  treatments: Treatment[];
  visitsByTreatment: Record<number, TreatmentVisit[]>;
  appointments: Appointment[];
  bills: Bill[];
  payments: Payment[];
  refunds: Refund[];
  adjustments: Adjustment[];
  receipts: Receipt[];
  advances: {
    availablePayments: Payment[];
    summary: {
      originalAdvancePaise: number;
      allocatedAdvancePaise: number;
      refundedAdvancePaise: number;
      remainingAdvancePaise: number;
    };
  };
}

export interface BillDetailData {
  bill: Bill;
  allocations: PaymentAllocation[];
  adjustments: Adjustment[];
  refunds: Refund[];
  payments: Payment[];
}

export interface TreatmentDetailData {
  treatment: Treatment;
  visits: TreatmentVisit[];
  bill: Bill | null;
}

export interface ClinicApi {
  dashboard: {
    get: (referenceDate?: string) => Promise<DashboardData>;
  };
  patients: {
    list: (options?: { search?: string; includeArchived?: boolean }) => Promise<PatientWithFinancials[]>;
    get: (id: number) => Promise<PatientWithFinancials | null>;
    getProfile: (id: number) => Promise<PatientProfileData | null>;
    checkDuplicates: (
      input: { name?: string; mobile?: string; dob?: string; email?: string },
      excludeId?: number
    ) => Promise<DuplicatePatientMatch[]>;
    create: (input: PatientInput, options?: { allowDuplicate?: boolean }) => Promise<PatientWithFinancials>;
    update: (id: number, input: PatientInput) => Promise<PatientWithFinancials>;
    archive: (id: number, archived: boolean) => Promise<PatientWithFinancials>;
  };
  doctors: {
    list: () => Promise<Doctor[]>;
    create: (input: {
      name: string;
      specialization?: string;
      mobile?: string;
      email?: string;
      registrationNo?: string;
    }) => Promise<Doctor>;
  };
  treatments: {
    list: (filters?: {
      patientId?: number;
      status?: string;
      search?: string;
      includeArchived?: boolean;
    }) => Promise<Treatment[]>;
    get: (id: number) => Promise<TreatmentDetailData | null>;
    create: (input: TreatmentInput) => Promise<Treatment>;
    update: (id: number, input: TreatmentInput) => Promise<Treatment>;
    archive: (id: number, archived: boolean) => Promise<Treatment>;
    listVisits: (treatmentId: number) => Promise<TreatmentVisit[]>;
    createVisit: (input: TreatmentVisitInput) => Promise<TreatmentVisit>;
    updateVisit: (visitId: number, input: Omit<TreatmentVisitInput, 'treatmentId'>) => Promise<TreatmentVisit>;
    listDailyRecords: (filters?: {
      date?: string;
      patientQuery?: string;
      treatmentQuery?: string;
      doctorName?: string;
      treatmentStatus?: string;
      paymentStatus?: string;
    }) => Promise<DailyTreatmentRecord[]>;
  };
  appointments: {
    list: (filters?: {
      startDate?: string;
      endDate?: string;
      date?: string;
      patientId?: number;
      status?: string;
    }) => Promise<Appointment[]>;
    checkConflicts: (
      params: { appointmentDate: string; appointmentTime: string; durationMinutes?: number; doctorName: string },
      excludeId?: number
    ) => Promise<AppointmentConflict[]>;
    create: (input: AppointmentInput, options?: { allowConflict?: boolean }) => Promise<Appointment>;
    updateStatus: (id: number, status: AppointmentStatus, cancelReason?: string) => Promise<Appointment>;
    reschedule: (
      id: number,
      params: {
        appointmentDate: string;
        appointmentTime: string;
        durationMinutes?: number;
        doctorName?: string;
        notes?: string;
        allowConflict?: boolean;
      }
    ) => Promise<Appointment>;
  };
  bills: {
    list: (filters?: {
      patientId?: number;
      treatmentId?: number;
      search?: string;
      onlyOutstanding?: boolean;
    }) => Promise<Bill[]>;
    get: (billId: number) => Promise<BillDetailData | null>;
    create: (input: BillInput) => Promise<Bill>;
    updateNotes: (billId: number, notes: string) => Promise<Bill>;
    listAdjustments: (filters?: { billId?: number; patientId?: number }) => Promise<Adjustment[]>;
    createAdjustment: (input: AdjustmentInput) => Promise<Adjustment>;
  };
  payments: {
    list: (filters?: {
      patientId?: number;
      billId?: number;
      startDate?: string;
      endDate?: string;
      paymentMode?: string;
      search?: string;
    }) => Promise<Payment[]>;
    create: (input: PaymentInput) => Promise<Payment>;
    allocateAdvance: (input: AllocateAdvanceInput) => Promise<PaymentAllocation>;
    patientAdvances: (patientId: number) => Promise<{
      availablePayments: Payment[];
      summary: {
        originalAdvancePaise: number;
        allocatedAdvancePaise: number;
        refundedAdvancePaise: number;
        remainingAdvancePaise: number;
      };
    }>;
    listRefunds: (filters?: {
      patientId?: number;
      billId?: number;
      startDate?: string;
      endDate?: string;
    }) => Promise<Refund[]>;
    createRefund: (input: RefundInput) => Promise<Refund>;
    exportCsv: (filters?: {
      patientId?: number;
      startDate?: string;
      endDate?: string;
      paymentMode?: string;
      search?: string;
    }) => Promise<string | null>;
  };
  expenses: {
    list: (filters?: ExpenseFilters) => Promise<Expense[]>;
    create: (input: ExpenseInput) => Promise<Expense>;
    update: (id: number, input: ExpenseInput) => Promise<Expense>;
  };
  receipts: {
    list: (filters?: { patientId?: number; billId?: number; search?: string }) => Promise<Receipt[]>;
    getByPayment: (paymentId: number) => Promise<Receipt | null>;
    generateAndOpenPdf: (receiptId: number) => Promise<string>;
    saveAsPdf: (receiptId: number) => Promise<string | null>;
    print: (receiptId: number) => Promise<boolean>;
    openFolder: () => Promise<string>;
  };
  reports: {
    get: (startDate: string, endDate: string) => Promise<ReportSummary>;
    exportPdf: (startDate: string, endDate: string) => Promise<string | null>;
    exportXlsx: (startDate: string, endDate: string) => Promise<string | null>;
    exportCsv: (startDate: string, endDate: string) => Promise<string | null>;
    print: (startDate: string, endDate: string) => Promise<boolean>;
  };
  backup: {
    list: () => Promise<BackupFileInfo[]>;
    create: (destinationDir?: string) => Promise<BackupFileInfo>;
    chooseFolder: () => Promise<string | null>;
    selectFile: () => Promise<string | null>;
    validate: (filePath: string) => Promise<BackupValidationResult>;
    restore: (filePath: string) => Promise<BackupRestoreResult>;
  };
  settings: {
    get: () => Promise<ClinicSettings>;
    update: (input: Partial<ClinicSettings>) => Promise<ClinicSettings>;
    uploadLogo: () => Promise<ClinicSettings | null>;
    readLogoDataUrl: (logoPath: string) => Promise<string | null>;
    listAuditLogs: (limit?: number) => Promise<AuditLog[]>;
    getSystemPaths: () => Promise<{
      rootDir: string;
      databaseDir: string;
      databaseFile: string;
      backupsDir: string;
      receiptsDir: string;
      exportsDir: string;
      logsDir: string;
      assetsDir: string;
    }>;
  };
}

declare global {
  interface Window {
    clinicApi: ClinicApi;
  }
}

export {};
