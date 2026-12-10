import {
  ClinicSettings,
  formatDateDisplay,
  formatINR,
  getLocalTodayISO,
  paiseToRupees,
  rupeesToPaise,
} from '@shared/types';

export { formatDateDisplay, formatINR, getLocalTodayISO, paiseToRupees, rupeesToPaise };

export function formatTime12h(hhmm: string): string {
  if (!hhmm) return '—';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  if (!Number.isFinite(h)) return hhmm;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${ampm}`;
}

export function formatMoney(paise: number, settings?: ClinicSettings | null): string {
  return formatINR(paise, settings?.currencySymbol || '₹');
}

export function formatDate(iso: string | null | undefined, settings?: ClinicSettings | null): string {
  return formatDateDisplay(iso, settings?.dateFormat || 'DD-MM-YYYY');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
