import { app, BrowserWindow, Menu } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ensureClinicPaths } from './paths';
import { ClinicLogger } from './logger';
import { openClinicDatabase } from './database/connection';
import { registerIpcHandlers } from './ipc/registerHandlers';

let mainWindow: BrowserWindow | undefined;
let db: DatabaseSync | undefined;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function resolveAppIcon(): string | undefined {
  const candidates = [
    path.join(process.cwd(), 'build', 'icon.ico'),
    path.join(process.resourcesPath || '', 'build', 'icon.ico'),
    path.join(__dirname, '../../build/icon.ico'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return undefined;
}

function createWindow(): void {
  const preloadPath = path.join(__dirname, '../preload/index.js');
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1120,
    minHeight: 720,
    title: 'Shri Krishna Dental Clinic Management System',
    backgroundColor: '#f8fafc',
    icon: resolveAppIcon(),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  Menu.setApplicationMenu(null);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = undefined;
  });
}

app.whenReady().then(() => {
  const paths = ensureClinicPaths();
  const logger = new ClinicLogger(paths.logsDir);

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception in main process', err);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection in main process', reason);
  });

  logger.info('Starting Shri Krishna Dental Clinic Management System', {
    databaseFile: paths.databaseFile,
  });

  db = openClinicDatabase(paths.databaseFile);

  registerIpcHandlers({
    getDb: () => {
      if (!db) throw new Error('Database connection is closed.');
      return db;
    },
    setDb: (nextDb) => {
      db = nextDb;
    },
    paths,
    logger,
    getMainWindow: () => mainWindow,
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

function closeDatabaseSafely(): void {
  if (db) {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // ignore
    }
    try {
      db.close();
    } catch {
      // ignore
    }
    db = undefined;
  }
}

app.on('before-quit', () => {
  closeDatabaseSafely();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    closeDatabaseSafely();
    app.quit();
  }
});
