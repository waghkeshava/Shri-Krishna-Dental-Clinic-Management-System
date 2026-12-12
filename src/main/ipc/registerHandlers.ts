import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { IPC_CHANNELS } from '@shared/channels';
import {
  AdjustmentInput,
  AllocateAdvanceInput,
  AppointmentInput,
  AppointmentStatus,
  BillInput,
  ClinicSettings,
  PatientInput,
  PaymentInput,
  ReceiptSnapshot,
  RefundInput,
  TreatmentInput,
  TreatmentVisitInput,
} from '@shared/types';
import { ClinicPaths } from '../paths';
import { ClinicLogger } from '../logger';
import { getDashboardData } from '../services/dashboardService';
import {
  archivePatient,
  checkDuplicatePatients,
  createPatient,
  getPatient,
  listPatients,
  updatePatient,
} from '../services/patientService';
import {
  archiveTreatment,
  createTreatment,
  createVisit,
  getTreatment,
  listDailyRecords,
  listTreatments,
  listVisits,
  updateTreatment,
  updateVisit,
} from '../services/treatmentService';
import {
  checkAppointmentConflicts,
  createAppointment,
  listAppointments,
  rescheduleAppointment,
  updateAppointmentStatus,
} from '../services/appointmentService';
import {
  createAdjustment,
  createBill,
  getBill,
  listAdjustments,
  listBills,
  updateBillNotes,
} from '../services/billingService';
import {
  allocateAdvanceToBill,
  createPayment,
  createRefund,
  getPatientAdvances,
  listBillAllocations,
  listPayments,
  listRefunds,
} from '../services/paymentService';
import { createExpense, listExpenses, updateExpense } from '../services/expenseService';
import {
  generateReceiptPdf,
  getReceiptById,
  getReceiptByPaymentId,
  listReceipts,
} from '../services/receiptService';
import { generateReportSummary } from '../services/reportService';
import {
  exportPaymentsCsv,
  exportReportCsv,
  exportReportExcel,
  exportReportPdf,
} from '../services/exportService';
import {
  createBackup,
  listBackups,
  restoreBackup,
  validateBackupFile,
} from '../services/backupService';
import {
  createDoctor,
  getSettings,
  listDoctors,
  readLogoAsDataUrl,
  saveClinicLogo,
  updateSettings,
} from '../services/settingsService';
import { listAuditLogs } from '../services/auditService';
import {
  buildReceiptPrintHtml,
  buildReportPrintHtml,
  printHtmlDocument,
} from '../services/printingService';

export interface AppRuntimeContext {
  getDb: () => DatabaseSync;
  setDb: (db: DatabaseSync) => void;
  paths: ClinicPaths;
  logger: ClinicLogger;
  getMainWindow: () => BrowserWindow | undefined;
}

export function registerIpcHandlers(ctx: AppRuntimeContext): void {
  const handle = <TArgs extends unknown[], TRes>(
    channel: string,
    fn: (...args: TArgs) => TRes | Promise<TRes>
  ) => {
    ipcMain.handle(channel, async (_event, ...args: unknown[]) => {
      try {
        const data = await fn(...(args as TArgs));
        return { ok: true, data };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
        ctx.logger.error(`IPC error on ${channel}`, err);
        return { ok: false, error: message };
      }
    });
  };

  // Dashboard
  handle(IPC_CHANNELS.DASHBOARD_GET, (referenceDate?: string) =>
    getDashboardData(ctx.getDb(), { referenceDate })
  );

  // Patients
  handle(IPC_CHANNELS.PATIENTS_LIST, (options?: { search?: string; includeArchived?: boolean }) =>
    listPatients(ctx.getDb(), options)
  );
  handle(IPC_CHANNELS.PATIENTS_GET, (id: number) => getPatient(ctx.getDb(), id));
  handle(IPC_CHANNELS.PATIENTS_GET_PROFILE, (id: number) => {
    const db = ctx.getDb();
    const patient = getPatient(db, id);
    if (!patient) return null;
    const treatments = listTreatments(db, { patientId: id, includeArchived: true });
    const visitsByTreatment: Record<number, ReturnType<typeof listVisits>> = {};
    for (const t of treatments) {
      visitsByTreatment[t.id] = listVisits(db, t.id);
    }
    return {
      patient,
      treatments,
      visitsByTreatment,
      appointments: listAppointments(db, { patientId: id }),
      bills: listBills(db, { patientId: id }),
      payments: listPayments(db, { patientId: id }),
      refunds: listRefunds(db, { patientId: id }),
      adjustments: listAdjustments(db, { patientId: id }),
      receipts: listReceipts(db, { patientId: id }),
      advances: getPatientAdvances(db, id),
    };
  });
  handle(
    IPC_CHANNELS.PATIENTS_CHECK_DUPLICATES,
    (input: { name?: string; mobile?: string; dob?: string; email?: string }, excludeId?: number) =>
      checkDuplicatePatients(ctx.getDb(), input, excludeId)
  );
  handle(
    IPC_CHANNELS.PATIENTS_CREATE,
    (input: PatientInput, options?: { allowDuplicate?: boolean }) =>
      createPatient(ctx.getDb(), input, options)
  );
  handle(IPC_CHANNELS.PATIENTS_UPDATE, (id: number, input: PatientInput) =>
    updatePatient(ctx.getDb(), id, input)
  );
  handle(IPC_CHANNELS.PATIENTS_ARCHIVE, (id: number, archived: boolean) =>
    archivePatient(ctx.getDb(), id, archived)
  );

  // Doctors
  handle(IPC_CHANNELS.DOCTORS_LIST, () => listDoctors(ctx.getDb()));
  handle(
    IPC_CHANNELS.DOCTORS_CREATE,
    (input: { name: string; specialization?: string; mobile?: string; email?: string; registrationNo?: string }) =>
      createDoctor(ctx.getDb(), input)
  );

  // Treatments & Visits
  handle(
    IPC_CHANNELS.TREATMENTS_LIST,
    (filters?: { patientId?: number; status?: string; search?: string; includeArchived?: boolean }) =>
      listTreatments(ctx.getDb(), filters)
  );
  handle(IPC_CHANNELS.TREATMENTS_GET, (id: number) => {
    const db = ctx.getDb();
    const treatment = getTreatment(db, id);
    if (!treatment) return null;
    return {
      treatment,
      visits: listVisits(db, id),
      bill: treatment.billId ? getBill(db, treatment.billId) : null,
    };
  });
  handle(IPC_CHANNELS.TREATMENTS_CREATE, (input: TreatmentInput) =>
    createTreatment(ctx.getDb(), input)
  );
  handle(IPC_CHANNELS.TREATMENTS_UPDATE, (id: number, input: TreatmentInput) =>
    updateTreatment(ctx.getDb(), id, input)
  );
  handle(IPC_CHANNELS.TREATMENTS_ARCHIVE, (id: number, archived: boolean) =>
    archiveTreatment(ctx.getDb(), id, archived)
  );
  handle(IPC_CHANNELS.VISITS_LIST, (treatmentId: number) => listVisits(ctx.getDb(), treatmentId));
  handle(IPC_CHANNELS.VISITS_CREATE, (input: TreatmentVisitInput) => createVisit(ctx.getDb(), input));
  handle(
    IPC_CHANNELS.VISITS_UPDATE,
    (visitId: number, input: Omit<TreatmentVisitInput, 'treatmentId'>) =>
      updateVisit(ctx.getDb(), visitId, input)
  );
  handle(
    IPC_CHANNELS.DAILY_RECORDS_LIST,
    (filters?: {
      date?: string;
      patientQuery?: string;
      treatmentQuery?: string;
      doctorName?: string;
      treatmentStatus?: string;
      paymentStatus?: string;
    }) => listDailyRecords(ctx.getDb(), filters)
  );

  // Appointments
  handle(
    IPC_CHANNELS.APPOINTMENTS_LIST,
    (filters?: { startDate?: string; endDate?: string; date?: string; patientId?: number; status?: string }) =>
      listAppointments(ctx.getDb(), filters)
  );
  handle(
    IPC_CHANNELS.APPOINTMENTS_CHECK_CONFLICTS,
    (
      params: { appointmentDate: string; appointmentTime: string; durationMinutes?: number; doctorName: string },
      excludeId?: number
    ) => checkAppointmentConflicts(ctx.getDb(), params, excludeId)
  );
  handle(
    IPC_CHANNELS.APPOINTMENTS_CREATE,
    (input: AppointmentInput, options?: { allowConflict?: boolean }) =>
      createAppointment(ctx.getDb(), input, options)
  );
  handle(
    IPC_CHANNELS.APPOINTMENTS_UPDATE_STATUS,
    (id: number, status: AppointmentStatus, cancelReason?: string) =>
      updateAppointmentStatus(ctx.getDb(), id, status, cancelReason)
  );
  handle(
    IPC_CHANNELS.APPOINTMENTS_RESCHEDULE,
    (
      id: number,
      params: {
        appointmentDate: string;
        appointmentTime: string;
        durationMinutes?: number;
        doctorName?: string;
        notes?: string;
        allowConflict?: boolean;
      }
    ) => rescheduleAppointment(ctx.getDb(), id, params)
  );

  // Billing & Adjustments
  handle(
    IPC_CHANNELS.BILLS_LIST,
    (filters?: { patientId?: number; treatmentId?: number; search?: string; onlyOutstanding?: boolean }) =>
      listBills(ctx.getDb(), filters)
  );
  handle(IPC_CHANNELS.BILLS_GET, (billId: number) => {
    const db = ctx.getDb();
    const bill = getBill(db, billId);
    if (!bill) return null;
    return {
      bill,
      allocations: listBillAllocations(db, billId),
      adjustments: listAdjustments(db, { billId }),
      refunds: listRefunds(db, { billId }),
      payments: listPayments(db, { billId }),
    };
  });
  handle(IPC_CHANNELS.BILLS_CREATE, (input: BillInput) => createBill(ctx.getDb(), input));
  handle(IPC_CHANNELS.BILLS_UPDATE_NOTES, (billId: number, notes: string) =>
    updateBillNotes(ctx.getDb(), billId, notes)
  );
  handle(IPC_CHANNELS.ADJUSTMENTS_LIST, (filters?: { billId?: number; patientId?: number }) =>
    listAdjustments(ctx.getDb(), filters)
  );
  handle(IPC_CHANNELS.ADJUSTMENTS_CREATE, (input: AdjustmentInput) =>
    createAdjustment(ctx.getDb(), input)
  );

  // Payments, Advances, Refunds
  handle(
    IPC_CHANNELS.PAYMENTS_LIST,
    (filters?: {
      patientId?: number;
      billId?: number;
      startDate?: string;
      endDate?: string;
      paymentMode?: string;
      search?: string;
    }) => listPayments(ctx.getDb(), filters)
  );
  handle(IPC_CHANNELS.PAYMENTS_CREATE, (input: PaymentInput) =>
    createPayment(ctx.getDb(), input, ctx.paths.receiptsDir)
  );
  handle(IPC_CHANNELS.PAYMENTS_ALLOCATE_ADVANCE, (input: AllocateAdvanceInput) =>
    allocateAdvanceToBill(ctx.getDb(), input)
  );
  handle(IPC_CHANNELS.PAYMENTS_PATIENT_ADVANCES, (patientId: number) =>
    getPatientAdvances(ctx.getDb(), patientId)
  );
  handle(
    IPC_CHANNELS.REFUNDS_LIST,
    (filters?: { patientId?: number; billId?: number; startDate?: string; endDate?: string }) =>
      listRefunds(ctx.getDb(), filters)
  );
  handle(IPC_CHANNELS.REFUNDS_CREATE, (input: RefundInput) => createRefund(ctx.getDb(), input));

  // Receipts
  handle(
    IPC_CHANNELS.RECEIPTS_LIST,
    (filters?: { patientId?: number; billId?: number; search?: string }) =>
      listReceipts(ctx.getDb(), filters)
  );
  handle(IPC_CHANNELS.RECEIPTS_GET_BY_PAYMENT, (paymentId: number) =>
    getReceiptByPaymentId(ctx.getDb(), paymentId)
  );
  handle(IPC_CHANNELS.RECEIPTS_GENERATE_PDF, async (receiptId: number) => {
    const filePath = await generateReceiptPdf(ctx.getDb(), receiptId, ctx.paths.receiptsDir);
    await shell.openPath(filePath);
    return filePath;
  });
  handle(IPC_CHANNELS.RECEIPTS_SAVE_AS, async (receiptId: number) => {
    const receipt = getReceiptById(ctx.getDb(), receiptId);
    if (!receipt) throw new Error('Receipt not found.');
    const win = ctx.getMainWindow();
    const res = await dialog.showSaveDialog(win!, {
      title: 'Save Receipt PDF',
      defaultPath: path.join(ctx.paths.receiptsDir, `${receipt.receiptNumber}.pdf`),
      filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
    });
    if (res.canceled || !res.filePath) return null;
    await generateReceiptPdf(ctx.getDb(), receiptId, ctx.paths.receiptsDir, res.filePath);
    return res.filePath;
  });
  handle(IPC_CHANNELS.RECEIPTS_PRINT, async (receiptId: number) => {
    const db = ctx.getDb();
    const receipt = getReceiptById(db, receiptId);
    if (!receipt) throw new Error('Receipt not found.');
    const settings = getSettings(db);
    const snapshot = JSON.parse(receipt.snapshotJson) as ReceiptSnapshot;
    const html = buildReceiptPrintHtml(snapshot, settings.dateFormat);
    await printHtmlDocument(html, ctx.getMainWindow());
    return true;
  });
  handle(IPC_CHANNELS.RECEIPTS_OPEN_FOLDER, async () => {
    await shell.openPath(ctx.paths.receiptsDir);
    return ctx.paths.receiptsDir;
  });

  // Reports & Exports
  handle(IPC_CHANNELS.REPORTS_GET, (startDate: string, endDate: string) =>
    generateReportSummary(ctx.getDb(), startDate, endDate)
  );
  handle(IPC_CHANNELS.REPORTS_EXPORT_PDF, async (startDate: string, endDate: string) => {
    const db = ctx.getDb();
    const report = generateReportSummary(db, startDate, endDate);
    const settings = getSettings(db);
    const res = await dialog.showSaveDialog(ctx.getMainWindow()!, {
      title: 'Export Report as PDF',
      defaultPath: path.join(ctx.paths.exportsDir, `Clinic-Report-${startDate}-to-${endDate}.pdf`),
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });
    if (res.canceled || !res.filePath) return null;
    await exportReportPdf(report, settings, res.filePath);
    return res.filePath;
  });
  handle(IPC_CHANNELS.REPORTS_EXPORT_XLSX, async (startDate: string, endDate: string) => {
    const db = ctx.getDb();
    const report = generateReportSummary(db, startDate, endDate);
    const settings = getSettings(db);
    const res = await dialog.showSaveDialog(ctx.getMainWindow()!, {
      title: 'Export Report as Excel',
      defaultPath: path.join(ctx.paths.exportsDir, `Clinic-Report-${startDate}-to-${endDate}.xlsx`),
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }],
    });
    if (res.canceled || !res.filePath) return null;
    await exportReportExcel(report, settings, res.filePath);
    return res.filePath;
  });
  handle(IPC_CHANNELS.REPORTS_EXPORT_CSV, async (startDate: string, endDate: string) => {
    const db = ctx.getDb();
    const report = generateReportSummary(db, startDate, endDate);
    const settings = getSettings(db);
    const res = await dialog.showSaveDialog(ctx.getMainWindow()!, {
      title: 'Export Report as CSV',
      defaultPath: path.join(ctx.paths.exportsDir, `Clinic-Report-${startDate}-to-${endDate}.csv`),
      filters: [{ name: 'CSV File', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return null;
    return exportReportCsv(report, settings, res.filePath);
  });
  handle(IPC_CHANNELS.REPORTS_PRINT, async (startDate: string, endDate: string) => {
    const db = ctx.getDb();
    const report = generateReportSummary(db, startDate, endDate);
    const settings = getSettings(db);
    const html = buildReportPrintHtml(report, settings);
    await printHtmlDocument(html, ctx.getMainWindow());
    return true;
  });
  handle(
    IPC_CHANNELS.PAYMENTS_EXPORT_CSV,
    async (filters?: {
      patientId?: number;
      startDate?: string;
      endDate?: string;
      paymentMode?: string;
      search?: string;
    }) => {
      const db = ctx.getDb();
      const payments = listPayments(db, filters);
      const settings = getSettings(db);
      const res = await dialog.showSaveDialog(ctx.getMainWindow()!, {
        title: 'Export Payment History CSV',
        defaultPath: path.join(ctx.paths.exportsDir, `Payment-History-${Date.now()}.csv`),
        filters: [{ name: 'CSV File', extensions: ['csv'] }],
      });
      if (res.canceled || !res.filePath) return null;
      return exportPaymentsCsv(payments, settings, res.filePath);
    }
  );

  // Expenses
  handle(IPC_CHANNELS.EXPENSES_LIST, (filters?: Parameters<typeof listExpenses>[1]) =>
    listExpenses(ctx.getDb(), filters)
  );
  handle(IPC_CHANNELS.EXPENSES_CREATE, (input: Parameters<typeof createExpense>[1]) =>
    createExpense(ctx.getDb(), input)
  );
  handle(
    IPC_CHANNELS.EXPENSES_UPDATE,
    (id: number, input: Parameters<typeof updateExpense>[2]) => updateExpense(ctx.getDb(), id, input)
  );

  // Backup & Restore
  handle(IPC_CHANNELS.BACKUP_LIST, () => listBackups(ctx.paths.backupsDir));
  handle(IPC_CHANNELS.BACKUP_CREATE, (destinationDir?: string) =>
    createBackup(ctx.getDb(), ctx.paths.backupsDir, destinationDir)
  );
  handle(IPC_CHANNELS.BACKUP_CHOOSE_FOLDER, async () => {
    const res = await dialog.showOpenDialog(ctx.getMainWindow()!, {
      title: 'Select Backup Destination Folder (Local or USB Drive)',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });
  handle(IPC_CHANNELS.BACKUP_SELECT_FILE, async () => {
    const res = await dialog.showOpenDialog(ctx.getMainWindow()!, {
      title: 'Select SQLite Backup File to Restore',
      defaultPath: ctx.paths.backupsDir,
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['db', 'sqlite'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });
  handle(IPC_CHANNELS.BACKUP_VALIDATE, (filePath: string) => validateBackupFile(filePath));
  handle(IPC_CHANNELS.BACKUP_RESTORE, (filePath: string) =>
    restoreBackup({
      getDb: ctx.getDb,
      setDb: ctx.setDb,
      databaseFile: ctx.paths.databaseFile,
      backupsDir: ctx.paths.backupsDir,
      backupFilePath: filePath,
    })
  );

  // Settings & System
  handle(IPC_CHANNELS.SETTINGS_GET, () => getSettings(ctx.getDb()));
  handle(IPC_CHANNELS.SETTINGS_UPDATE, (input: Partial<ClinicSettings>) =>
    updateSettings(ctx.getDb(), input)
  );
  handle(IPC_CHANNELS.SETTINGS_UPLOAD_LOGO, async () => {
    const res = await dialog.showOpenDialog(ctx.getMainWindow()!, {
      title: 'Select Clinic Logo (PNG or JPG)',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return saveClinicLogo(ctx.getDb(), res.filePaths[0], ctx.paths.assetsDir);
  });
  handle(IPC_CHANNELS.SETTINGS_READ_LOGO_DATA_URL, (logoPath: string) => readLogoAsDataUrl(logoPath));
  handle(IPC_CHANNELS.AUDIT_LOGS_LIST, (limit?: number) => listAuditLogs(ctx.getDb(), limit));
  handle(IPC_CHANNELS.SYSTEM_PATHS, () => ctx.paths);
}
