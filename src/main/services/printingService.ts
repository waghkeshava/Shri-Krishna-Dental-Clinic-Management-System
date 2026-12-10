import { BrowserWindow } from 'electron';
import {
  ClinicSettings,
  formatDateDisplay,
  formatINR,
  ReceiptSnapshot,
  ReportSummary,
} from '@shared/types';
import { readLogoAsDataUrl } from './settingsService';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function printHtmlDocument(html: string, parent?: BrowserWindow): Promise<void> {
  const win = new BrowserWindow({
    show: false,
    parent,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await new Promise<void>((resolve, reject) => {
      win.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
        if (!success && failureReason && failureReason !== 'cancelled') {
          reject(new Error(failureReason));
        } else {
          resolve();
        }
      });
    });
  } finally {
    if (!win.isDestroyed()) {
      win.close();
    }
  }
}

export function buildReceiptPrintHtml(
  snapshot: ReceiptSnapshot,
  dateFormat: ClinicSettings['dateFormat']
): string {
  const logoUrl = readLogoAsDataUrl(snapshot.clinicLogoPath);
  const sym = '₹';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt ${escapeHtml(snapshot.receiptNumber)}</title>
<style>
  @page { size: ${snapshot.receiptFormat}; margin: 14mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; font-size: 12px; }
  .header { display: flex; align-items: center; gap: 14px; background: #f0fdfa; border: 1.5px solid #0d9488; border-radius: 8px; padding: 14px; }
  .logo { max-height: 56px; max-width: 80px; object-fit: contain; }
  .clinic-name { font-size: 20px; font-weight: 700; color: #0f766e; margin: 0 0 3px 0; }
  .clinic-meta { color: #334155; font-size: 11px; line-height: 1.45; }
  .title-bar { background: #0284c7; color: #fff; padding: 8px 14px; border-radius: 6px; margin: 14px 0; display: flex; justify-content: space-between; font-weight: 700; font-size: 13px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
  .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; }
  .box h4 { margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.4px; color: #0f766e; }
  .box p { margin: 3px 0; color: #334155; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background: #e2e8f0; text-align: left; padding: 8px 10px; font-size: 12px; border: 1px solid #cbd5e1; }
  td { padding: 8px 10px; border: 1px solid #cbd5e1; }
  .right { text-align: right; }
  .highlight { background: #f0fdfa; font-weight: 700; color: #0f766e; }
  .footer { margin-top: 42px; display: flex; justify-content: space-between; align-items: flex-end; }
  .sig { text-align: center; width: 200px; border-top: 1px solid #64748b; padding-top: 6px; }
  .note { margin-top: 22px; text-align: center; color: #64748b; font-size: 11px; }
</style>
</head>
<body>
  <div class="header">
    ${logoUrl ? `<img class="logo" src="${logoUrl}" />` : ''}
    <div>
      <div class="clinic-name">${escapeHtml(snapshot.clinicName)}</div>
      <div class="clinic-meta">
        ${snapshot.receiptHeaderNote ? `<div>${escapeHtml(snapshot.receiptHeaderNote)}</div>` : ''}
        ${snapshot.clinicAddress ? `<div>${escapeHtml(snapshot.clinicAddress)}</div>` : ''}
        <div>${[snapshot.contactNumber ? `Ph: ${escapeHtml(snapshot.contactNumber)}` : '', snapshot.emailAddress ? `Email: ${escapeHtml(snapshot.emailAddress)}` : ''].filter(Boolean).join(' &nbsp;|&nbsp; ')}</div>
      </div>
    </div>
  </div>

  <div class="title-bar">
    <span>PAYMENT RECEIPT</span>
    <span>Receipt No: ${escapeHtml(snapshot.receiptNumber)}</span>
  </div>

  <div class="grid">
    <div class="box">
      <h4>Patient Information</h4>
      <p><strong>Name:</strong> ${escapeHtml(snapshot.patientName)}</p>
      <p><strong>Patient ID:</strong> ${escapeHtml(snapshot.patientCode)}</p>
      ${snapshot.patientMobile ? `<p><strong>Mobile:</strong> ${escapeHtml(snapshot.patientMobile)}</p>` : ''}
      <p><strong>Doctor:</strong> ${escapeHtml(snapshot.doctorName)}</p>
    </div>
    <div class="box">
      <h4>Receipt &amp; Treatment</h4>
      <p><strong>Receipt Date:</strong> ${escapeHtml(formatDateDisplay(snapshot.receiptDate, dateFormat))}</p>
      <p><strong>Transaction ID:</strong> ${escapeHtml(snapshot.transactionId)}</p>
      <p><strong>Bill Number:</strong> ${snapshot.billNumber ? escapeHtml(snapshot.billNumber) : 'Advance Payment'}</p>
      <p><strong>Treatment:</strong> ${snapshot.treatmentName ? `${escapeHtml(snapshot.treatmentName)} (${escapeHtml(snapshot.treatmentCode)})` : 'Unallocated Advance'}</p>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Payment Particulars</th>
        <th class="right">Amount / Details</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>Total Treatment Bill</td><td class="right">${snapshot.billNumber ? formatINR(snapshot.totalTreatmentBillPaise, sym) : '— (Advance)'}</td></tr>
      <tr><td>Previous Payments</td><td class="right">${snapshot.billNumber ? formatINR(snapshot.previousPaymentPaise, sym) : formatINR(0, sym)}</td></tr>
      <tr class="highlight"><td>Current Payment Received</td><td class="right">${formatINR(snapshot.currentPaymentPaise, sym)}</td></tr>
      <tr><td>Payment Mode</td><td class="right">${escapeHtml(snapshot.paymentMode)}${snapshot.referenceNumber ? ` (Ref: ${escapeHtml(snapshot.referenceNumber)})` : ''}</td></tr>
      <tr><td>Total Amount Paid (To Date)</td><td class="right">${formatINR(snapshot.totalAmountPaidPaise, sym)}</td></tr>
      <tr class="highlight"><td>Remaining Outstanding Balance</td><td class="right">${snapshot.billNumber ? formatINR(snapshot.remainingOutstandingPaise, sym) : formatINR(0, sym)}</td></tr>
    </tbody>
  </table>

  ${snapshot.notes ? `<p style="margin-top:12px;"><strong>Notes:</strong> ${escapeHtml(snapshot.notes)}</p>` : ''}

  <div class="footer">
    <div style="color:#475569;font-size:11px;">Issued on ${escapeHtml(formatDateDisplay(snapshot.receiptDate, dateFormat))}</div>
    <div class="sig">
      <strong>${escapeHtml(snapshot.doctorName)}</strong><br/>
      <span style="color:#64748b;font-size:11px;">Authorized Signature</span>
    </div>
  </div>

  ${snapshot.receiptFooterNote ? `<div class="note">${escapeHtml(snapshot.receiptFooterNote)}</div>` : ''}
</body>
</html>`;
}

export function buildReportPrintHtml(report: ReportSummary, settings: ClinicSettings): string {
  const sym = settings.currencySymbol || '₹';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Clinic Financial Report</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 11px; }
  h1 { color: #0f766e; margin: 0 0 4px 0; font-size: 18px; }
  h3 { color: #0284c7; margin: 16px 0 6px 0; font-size: 13px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; }
  .right { text-align: right; }
</style>
</head>
<body>
  <h1>${escapeHtml(settings.clinicName)} — Financial Report</h1>
  <div>${escapeHtml(settings.doctorName)} | Period: ${escapeHtml(formatDateDisplay(report.startDate, settings.dateFormat))} to ${escapeHtml(formatDateDisplay(report.endDate, settings.dateFormat))}</div>

  <h3>Summary</h3>
  <table>
    <tr><td>Total Bills Generated</td><td class="right">${report.totalBillsGenerated}</td></tr>
    <tr><td>Total Amount Billed</td><td class="right">${formatINR(report.totalAmountBilledPaise, sym)}</td></tr>
    <tr><td>Gross Payments Collected</td><td class="right">${formatINR(report.totalPaymentsCollectedPaise, sym)}</td></tr>
    <tr><td>Refunds Issued</td><td class="right">${formatINR(report.totalRefundsPaise, sym)}</td></tr>
    <tr><td><strong>Net Collection</strong></td><td class="right"><strong>${formatINR(report.netCollectionPaise, sym)}</strong></td></tr>
    <tr><td>Total Clinic Outstanding Balance</td><td class="right">${formatINR(report.totalOutstandingPaise, sym)}</td></tr>
    <tr><td>Patients Treated</td><td class="right">${report.patientsTreatedCount}</td></tr>
  </table>

  <h3>Payment Mode Distribution</h3>
  <table>
    <thead><tr><th>Mode</th><th class="right">Txns</th><th class="right">Gross</th><th class="right">Refunded</th><th class="right">Net</th></tr></thead>
    <tbody>
      ${report.modeBreakdown
        .map(
          (m) =>
            `<tr><td>${escapeHtml(m.mode)}</td><td class="right">${m.count}</td><td class="right">${formatINR(m.grossPaise, sym)}</td><td class="right">${formatINR(m.refundedPaise, sym)}</td><td class="right">${formatINR(m.netPaise, sym)}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <h3>Treatment-Wise Revenue</h3>
  <table>
    <thead><tr><th>Treatment</th><th class="right">Count</th><th class="right">Billed</th><th class="right">Collected</th><th class="right">Outstanding</th></tr></thead>
    <tbody>
      ${report.treatmentWiseRevenue
        .map(
          (t) =>
            `<tr><td>${escapeHtml(t.treatmentName)}</td><td class="right">${t.treatmentCount}</td><td class="right">${formatINR(t.billedPaise, sym)}</td><td class="right">${formatINR(t.collectedPaise, sym)}</td><td class="right">${formatINR(t.outstandingPaise, sym)}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>
</body>
</html>`;
}
