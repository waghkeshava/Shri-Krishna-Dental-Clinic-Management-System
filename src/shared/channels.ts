export const IPC_CHANNELS = {
  // Dashboard
  DASHBOARD_GET: 'dashboard:get',

  // Patients
  PATIENTS_LIST: 'patients:list',
  PATIENTS_GET: 'patients:get',
  PATIENTS_GET_PROFILE: 'patients:getProfile',
  PATIENTS_CHECK_DUPLICATES: 'patients:checkDuplicates',
  PATIENTS_CREATE: 'patients:create',
  PATIENTS_UPDATE: 'patients:update',
  PATIENTS_ARCHIVE: 'patients:archive',

  // Doctors
  DOCTORS_LIST: 'doctors:list',
  DOCTORS_CREATE: 'doctors:create',

  // Treatments & Visits
  TREATMENTS_LIST: 'treatments:list',
  TREATMENTS_GET: 'treatments:get',
  TREATMENTS_CREATE: 'treatments:create',
  TREATMENTS_UPDATE: 'treatments:update',
  TREATMENTS_ARCHIVE: 'treatments:archive',
  VISITS_LIST: 'visits:list',
  VISITS_CREATE: 'visits:create',
  VISITS_UPDATE: 'visits:update',
  DAILY_RECORDS_LIST: 'dailyRecords:list',

  // Appointments
  APPOINTMENTS_LIST: 'appointments:list',
  APPOINTMENTS_CHECK_CONFLICTS: 'appointments:checkConflicts',
  APPOINTMENTS_CREATE: 'appointments:create',
  APPOINTMENTS_UPDATE_STATUS: 'appointments:updateStatus',
  APPOINTMENTS_RESCHEDULE: 'appointments:reschedule',

  // Billing
  BILLS_LIST: 'bills:list',
  BILLS_GET: 'bills:get',
  BILLS_CREATE: 'bills:create',
  BILLS_UPDATE_NOTES: 'bills:updateNotes',
  ADJUSTMENTS_CREATE: 'adjustments:create',
  ADJUSTMENTS_LIST: 'adjustments:list',

  // Payments & Advances & Refunds
  PAYMENTS_LIST: 'payments:list',
  PAYMENTS_CREATE: 'payments:create',
  PAYMENTS_ALLOCATE_ADVANCE: 'payments:allocateAdvance',
  PAYMENTS_PATIENT_ADVANCES: 'payments:patientAdvances',
  REFUNDS_LIST: 'refunds:list',
  REFUNDS_CREATE: 'refunds:create',

  // Expenses
  EXPENSES_LIST: 'expenses:list',
  EXPENSES_CREATE: 'expenses:create',
  EXPENSES_UPDATE: 'expenses:update',

  // Receipts
  RECEIPTS_LIST: 'receipts:list',
  RECEIPTS_GET_BY_PAYMENT: 'receipts:getByPayment',
  RECEIPTS_GENERATE_PDF: 'receipts:generatePdf',
  RECEIPTS_PRINT: 'receipts:print',
  RECEIPTS_SAVE_AS: 'receipts:saveAs',
  RECEIPTS_OPEN_FOLDER: 'receipts:openFolder',

  // Reports & Exports
  REPORTS_GET: 'reports:get',
  REPORTS_EXPORT_PDF: 'reports:exportPdf',
  REPORTS_EXPORT_XLSX: 'reports:exportXlsx',
  REPORTS_EXPORT_CSV: 'reports:exportCsv',
  REPORTS_PRINT: 'reports:print',
  PAYMENTS_EXPORT_CSV: 'payments:exportCsv',

  // Backup & Restore
  BACKUP_LIST: 'backup:list',
  BACKUP_CREATE: 'backup:create',
  BACKUP_CHOOSE_FOLDER: 'backup:chooseFolder',
  BACKUP_SELECT_FILE: 'backup:selectFile',
  BACKUP_VALIDATE: 'backup:validate',
  BACKUP_RESTORE: 'backup:restore',

  // Settings & System
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_UPLOAD_LOGO: 'settings:uploadLogo',
  SETTINGS_READ_LOGO_DATA_URL: 'settings:readLogoDataUrl',
  AUDIT_LOGS_LIST: 'audit:list',
  SYSTEM_PATHS: 'system:paths',
} as const;
