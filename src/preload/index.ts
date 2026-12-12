import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '@shared/channels';
import type {
  AdjustmentInput,
  AllocateAdvanceInput,
  AppointmentInput,
  AppointmentStatus,
  BillInput,
  ClinicSettings,
  Expense,
  ExpenseFilters,
  ExpenseInput,
  PatientInput,
  PaymentInput,
  RefundInput,
  TreatmentInput,
  TreatmentVisitInput,
} from '@shared/types';

type IpcEnvelope<T> = { ok: true; data: T } | { ok: false; error: string };

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const res = (await ipcRenderer.invoke(channel, ...args)) as IpcEnvelope<T>;
  if (!res || !res.ok) {
    throw new Error(res?.error || `Operation failed (${channel})`);
  }
  return res.data;
}

export const clinicApi = {
  dashboard: {
    get: (referenceDate?: string) => invoke(IPC_CHANNELS.DASHBOARD_GET, referenceDate),
  },
  patients: {
    list: (options?: { search?: string; includeArchived?: boolean }) =>
      invoke(IPC_CHANNELS.PATIENTS_LIST, options),
    get: (id: number) => invoke(IPC_CHANNELS.PATIENTS_GET, id),
    getProfile: (id: number) => invoke(IPC_CHANNELS.PATIENTS_GET_PROFILE, id),
    checkDuplicates: (
      input: { name?: string; mobile?: string; dob?: string; email?: string },
      excludeId?: number
    ) => invoke(IPC_CHANNELS.PATIENTS_CHECK_DUPLICATES, input, excludeId),
    create: (input: PatientInput, options?: { allowDuplicate?: boolean }) =>
      invoke(IPC_CHANNELS.PATIENTS_CREATE, input, options),
    update: (id: number, input: PatientInput) => invoke(IPC_CHANNELS.PATIENTS_UPDATE, id, input),
    archive: (id: number, archived: boolean) => invoke(IPC_CHANNELS.PATIENTS_ARCHIVE, id, archived),
  },
  doctors: {
    list: () => invoke(IPC_CHANNELS.DOCTORS_LIST),
    create: (input: { name: string; specialization?: string; mobile?: string; email?: string; registrationNo?: string }) =>
      invoke(IPC_CHANNELS.DOCTORS_CREATE, input),
  },
  treatments: {
    list: (filters?: { patientId?: number; status?: string; search?: string; includeArchived?: boolean }) =>
      invoke(IPC_CHANNELS.TREATMENTS_LIST, filters),
    get: (id: number) => invoke(IPC_CHANNELS.TREATMENTS_GET, id),
    create: (input: TreatmentInput) => invoke(IPC_CHANNELS.TREATMENTS_CREATE, input),
    update: (id: number, input: TreatmentInput) => invoke(IPC_CHANNELS.TREATMENTS_UPDATE, id, input),
    archive: (id: number, archived: boolean) => invoke(IPC_CHANNELS.TREATMENTS_ARCHIVE, id, archived),
    listVisits: (treatmentId: number) => invoke(IPC_CHANNELS.VISITS_LIST, treatmentId),
    createVisit: (input: TreatmentVisitInput) => invoke(IPC_CHANNELS.VISITS_CREATE, input),
    updateVisit: (visitId: number, input: Omit<TreatmentVisitInput, 'treatmentId'>) =>
      invoke(IPC_CHANNELS.VISITS_UPDATE, visitId, input),
    listDailyRecords: (filters?: {
      date?: string;
      patientQuery?: string;
      treatmentQuery?: string;
      doctorName?: string;
      treatmentStatus?: string;
      paymentStatus?: string;
    }) => invoke(IPC_CHANNELS.DAILY_RECORDS_LIST, filters),
  },
  appointments: {
    list: (filters?: { startDate?: string; endDate?: string; date?: string; patientId?: number; status?: string }) =>
      invoke(IPC_CHANNELS.APPOINTMENTS_LIST, filters),
    checkConflicts: (
      params: { appointmentDate: string; appointmentTime: string; durationMinutes?: number; doctorName: string },
      excludeId?: number
    ) => invoke(IPC_CHANNELS.APPOINTMENTS_CHECK_CONFLICTS, params, excludeId),
    create: (input: AppointmentInput, options?: { allowConflict?: boolean }) =>
      invoke(IPC_CHANNELS.APPOINTMENTS_CREATE, input, options),
    updateStatus: (id: number, status: AppointmentStatus, cancelReason?: string) =>
      invoke(IPC_CHANNELS.APPOINTMENTS_UPDATE_STATUS, id, status, cancelReason),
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
    ) => invoke(IPC_CHANNELS.APPOINTMENTS_RESCHEDULE, id, params),
  },
  bills: {
    list: (filters?: { patientId?: number; treatmentId?: number; search?: string; onlyOutstanding?: boolean }) =>
      invoke(IPC_CHANNELS.BILLS_LIST, filters),
    get: (billId: number) => invoke(IPC_CHANNELS.BILLS_GET, billId),
    create: (input: BillInput) => invoke(IPC_CHANNELS.BILLS_CREATE, input),
    updateNotes: (billId: number, notes: string) => invoke(IPC_CHANNELS.BILLS_UPDATE_NOTES, billId, notes),
    listAdjustments: (filters?: { billId?: number; patientId?: number }) =>
      invoke(IPC_CHANNELS.ADJUSTMENTS_LIST, filters),
    createAdjustment: (input: AdjustmentInput) => invoke(IPC_CHANNELS.ADJUSTMENTS_CREATE, input),
  },
  payments: {
    list: (filters?: {
      patientId?: number;
      billId?: number;
      startDate?: string;
      endDate?: string;
      paymentMode?: string;
      search?: string;
    }) => invoke(IPC_CHANNELS.PAYMENTS_LIST, filters),
    create: (input: PaymentInput) => invoke(IPC_CHANNELS.PAYMENTS_CREATE, input),
    allocateAdvance: (input: AllocateAdvanceInput) => invoke(IPC_CHANNELS.PAYMENTS_ALLOCATE_ADVANCE, input),
    patientAdvances: (patientId: number) => invoke(IPC_CHANNELS.PAYMENTS_PATIENT_ADVANCES, patientId),
    listRefunds: (filters?: { patientId?: number; billId?: number; startDate?: string; endDate?: string }) =>
      invoke(IPC_CHANNELS.REFUNDS_LIST, filters),
    createRefund: (input: RefundInput) => invoke(IPC_CHANNELS.REFUNDS_CREATE, input),
    exportCsv: (filters?: {
      patientId?: number;
      startDate?: string;
      endDate?: string;
      paymentMode?: string;
      search?: string;
    }) => invoke<string | null>(IPC_CHANNELS.PAYMENTS_EXPORT_CSV, filters),
  },
  expenses: {
    list: (filters?: ExpenseFilters) => invoke<Expense[]>(IPC_CHANNELS.EXPENSES_LIST, filters),
    create: (input: ExpenseInput) => invoke<Expense>(IPC_CHANNELS.EXPENSES_CREATE, input),
    update: (id: number, input: ExpenseInput) =>
      invoke<Expense>(IPC_CHANNELS.EXPENSES_UPDATE, id, input),
  },
  receipts: {
    list: (filters?: { patientId?: number; billId?: number; search?: string }) =>
      invoke(IPC_CHANNELS.RECEIPTS_LIST, filters),
    getByPayment: (paymentId: number) => invoke(IPC_CHANNELS.RECEIPTS_GET_BY_PAYMENT, paymentId),
    generateAndOpenPdf: (receiptId: number) => invoke<string>(IPC_CHANNELS.RECEIPTS_GENERATE_PDF, receiptId),
    saveAsPdf: (receiptId: number) => invoke<string | null>(IPC_CHANNELS.RECEIPTS_SAVE_AS, receiptId),
    print: (receiptId: number) => invoke<boolean>(IPC_CHANNELS.RECEIPTS_PRINT, receiptId),
    openFolder: () => invoke<string>(IPC_CHANNELS.RECEIPTS_OPEN_FOLDER),
  },
  reports: {
    get: (startDate: string, endDate: string) => invoke(IPC_CHANNELS.REPORTS_GET, startDate, endDate),
    exportPdf: (startDate: string, endDate: string) =>
      invoke<string | null>(IPC_CHANNELS.REPORTS_EXPORT_PDF, startDate, endDate),
    exportXlsx: (startDate: string, endDate: string) =>
      invoke<string | null>(IPC_CHANNELS.REPORTS_EXPORT_XLSX, startDate, endDate),
    exportCsv: (startDate: string, endDate: string) =>
      invoke<string | null>(IPC_CHANNELS.REPORTS_EXPORT_CSV, startDate, endDate),
    print: (startDate: string, endDate: string) => invoke<boolean>(IPC_CHANNELS.REPORTS_PRINT, startDate, endDate),
  },
  backup: {
    list: () => invoke(IPC_CHANNELS.BACKUP_LIST),
    create: (destinationDir?: string) => invoke(IPC_CHANNELS.BACKUP_CREATE, destinationDir),
    chooseFolder: () => invoke<string | null>(IPC_CHANNELS.BACKUP_CHOOSE_FOLDER),
    selectFile: () => invoke<string | null>(IPC_CHANNELS.BACKUP_SELECT_FILE),
    validate: (filePath: string) => invoke(IPC_CHANNELS.BACKUP_VALIDATE, filePath),
    restore: (filePath: string) => invoke(IPC_CHANNELS.BACKUP_RESTORE, filePath),
  },
  settings: {
    get: () => invoke<ClinicSettings>(IPC_CHANNELS.SETTINGS_GET),
    update: (input: Partial<ClinicSettings>) => invoke<ClinicSettings>(IPC_CHANNELS.SETTINGS_UPDATE, input),
    uploadLogo: () => invoke<ClinicSettings | null>(IPC_CHANNELS.SETTINGS_UPLOAD_LOGO),
    readLogoDataUrl: (logoPath: string) => invoke<string | null>(IPC_CHANNELS.SETTINGS_READ_LOGO_DATA_URL, logoPath),
    listAuditLogs: (limit?: number) => invoke(IPC_CHANNELS.AUDIT_LOGS_LIST, limit),
    getSystemPaths: () => invoke(IPC_CHANNELS.SYSTEM_PATHS),
  },
};

contextBridge.exposeInMainWorld('clinicApi', clinicApi);
