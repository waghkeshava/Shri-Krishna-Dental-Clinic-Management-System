import fs from 'node:fs';
import path from 'node:path';

export class ClinicLogger {
  private logFilePath: string | null = null;

  constructor(logsDir?: string) {
    if (logsDir) {
      fs.mkdirSync(logsDir, { recursive: true });
      const datePart = new Date().toISOString().slice(0, 10);
      this.logFilePath = path.join(logsDir, `clinic-${datePart}.log`);
    }
  }

  private write(level: 'INFO' | 'WARN' | 'ERROR', message: string, meta?: unknown): void {
    const ts = new Date().toISOString();
    const metaStr = meta !== undefined ? ` | ${this.serializeMeta(meta)}` : '';
    const line = `[${ts}] [${level}] ${message}${metaStr}\n`;
    if (level === 'ERROR') {
      console.error(line.trimEnd());
    } else if (level === 'WARN') {
      console.warn(line.trimEnd());
    }
    if (this.logFilePath) {
      try {
        fs.appendFileSync(this.logFilePath, line, 'utf8');
      } catch {
        // Ignore filesystem write errors during logging
      }
    }
  }

  private serializeMeta(meta: unknown): string {
    if (meta instanceof Error) {
      return `${meta.name}: ${meta.message}${meta.stack ? `\n${meta.stack}` : ''}`;
    }
    try {
      return JSON.stringify(meta);
    } catch {
      return String(meta);
    }
  }

  info(message: string, meta?: unknown): void {
    this.write('INFO', message, meta);
  }

  warn(message: string, meta?: unknown): void {
    this.write('WARN', message, meta);
  }

  error(message: string, meta?: unknown): void {
    this.write('ERROR', message, meta);
  }
}
