import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {
  ClinicSettings,
  formatDateDisplay,
  formatINR,
  paiseToRupees,
  Payment,
  ReportSummary,
} from '@shared/types';

function resolveFontPaths(): { regular: string | null; bold: string | null } {
  const candidates = [
    path.join(process.cwd(), 'resources', 'fonts'),
    path.join(process.resourcesPath || '', 'fonts'),
    'C:\\Windows\\Fonts',
  ];
  for (const dir of candidates) {
    if (!dir) continue;
    const reg = path.join(dir, 'arial.ttf');
    const bold = path.join(dir, 'arialbd.ttf');
    if (fs.existsSync(reg) && fs.existsSync(bold)) {
      return { regular: reg, bold };
    }
  }
  return { regular: null, bold: null };
}

function escapeCsv(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportReportCsv(
  report: ReportSummary,
  settings: ClinicSettings,
  outputPath: string
): string {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const lines: string[] = [];
  lines.push(`Clinic,${escapeCsv(settings.clinicName)}`);
  lines.push(`Doctor,${escapeCsv(settings.doctorName)}`);
  lines.push(
    `Period,${escapeCsv(formatDateDisplay(report.startDate, settings.dateFormat))} to ${escapeCsv(
      formatDateDisplay(report.endDate, settings.dateFormat)
    )}`
  );
  lines.push('');
  lines.push('SUMMARY METRIC,VALUE');
  lines.push(`Total Bills Generated,${report.totalBillsGenerated}`);
  lines.push(`Total Amount Billed (INR),${paiseToRupees(report.totalAmountBilledPaise).toFixed(2)}`);
  lines.push(`Total Gross Payments Collected (INR),${paiseToRupees(report.totalPaymentsCollectedPaise).toFixed(2)}`);
  lines.push(`Total Refunds (INR),${paiseToRupees(report.totalRefundsPaise).toFixed(2)}`);
  lines.push(`Net Collection (INR),${paiseToRupees(report.netCollectionPaise).toFixed(2)}`);
  lines.push(`Clinic Outstanding Balance (INR),${paiseToRupees(report.totalOutstandingPaise).toFixed(2)}`);
  lines.push(`Patients Treated,${report.patientsTreatedCount}`);
  lines.push('');
  lines.push('PAYMENT MODE,TRANSACTIONS,GROSS (INR),REFUNDED (INR),NET (INR)');
  for (const m of report.modeBreakdown) {
    lines.push(
      `${escapeCsv(m.mode)},${m.count},${paiseToRupees(m.grossPaise).toFixed(2)},${paiseToRupees(m.refundedPaise).toFixed(2)},${paiseToRupees(m.netPaise).toFixed(2)}`
    );
  }
  lines.push('');
  lines.push('DATE,BILLS COUNT,BILLED (INR),COLLECTED (INR),REFUNDS (INR),NET COLLECTION (INR)');
  for (const d of report.dailyBreakdown) {
    lines.push(
      `${escapeCsv(formatDateDisplay(d.date, settings.dateFormat))},${d.billsCount},${paiseToRupees(d.billedPaise).toFixed(2)},${paiseToRupees(d.collectedPaise).toFixed(2)},${paiseToRupees(d.refundsPaise).toFixed(2)},${paiseToRupees(d.netCollectionPaise).toFixed(2)}`
    );
  }
  lines.push('');
  lines.push('TREATMENT,COUNT,BILLED IN PERIOD (INR),COLLECTED IN PERIOD (INR),CURRENT OUTSTANDING (INR)');
  for (const t of report.treatmentWiseRevenue) {
    lines.push(
      `${escapeCsv(t.treatmentName)},${t.treatmentCount},${paiseToRupees(t.billedPaise).toFixed(2)},${paiseToRupees(t.collectedPaise).toFixed(2)},${paiseToRupees(t.outstandingPaise).toFixed(2)}`
    );
  }

  fs.writeFileSync(outputPath, '\uFEFF' + lines.join('\r\n'), 'utf8');
  return outputPath;
}

export async function exportReportExcel(
  report: ReportSummary,
  settings: ClinicSettings,
  outputPath: string
): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const wb = new ExcelJS.Workbook();
  wb.creator = settings.clinicName;
  wb.created = new Date();

  const summarySheet = wb.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 38 },
    { header: 'Value', key: 'value', width: 24 },
  ];
  summarySheet.addRow({ metric: 'Clinic Name', value: settings.clinicName });
  summarySheet.addRow({ metric: 'Doctor', value: settings.doctorName });
  summarySheet.addRow({
    metric: 'Report Period',
    value: `${formatDateDisplay(report.startDate, settings.dateFormat)} to ${formatDateDisplay(report.endDate, settings.dateFormat)}`,
  });
  summarySheet.addRow({ metric: 'Total Bills Generated', value: report.totalBillsGenerated });
  summarySheet.addRow({ metric: 'Total Amount Billed (INR)', value: paiseToRupees(report.totalAmountBilledPaise) });
  summarySheet.addRow({ metric: 'Gross Payments Collected (INR)', value: paiseToRupees(report.totalPaymentsCollectedPaise) });
  summarySheet.addRow({ metric: 'Refunds Issued (INR)', value: paiseToRupees(report.totalRefundsPaise) });
  summarySheet.addRow({ metric: 'Net Collection (INR)', value: paiseToRupees(report.netCollectionPaise) });
  summarySheet.addRow({ metric: 'Total Clinic Outstanding (INR)', value: paiseToRupees(report.totalOutstandingPaise) });
  summarySheet.addRow({ metric: 'Patients Treated', value: report.patientsTreatedCount });
  summarySheet.getRow(1).font = { bold: true };

  const modeSheet = wb.addWorksheet('Payment Modes');
  modeSheet.columns = [
    { header: 'Payment Mode', key: 'mode', width: 20 },
    { header: 'Transactions', key: 'count', width: 15 },
    { header: 'Gross (INR)', key: 'gross', width: 18 },
    { header: 'Refunded (INR)', key: 'refunded', width: 18 },
    { header: 'Net Collection (INR)', key: 'net', width: 20 },
  ];
  for (const m of report.modeBreakdown) {
    modeSheet.addRow({
      mode: m.mode,
      count: m.count,
      gross: paiseToRupees(m.grossPaise),
      refunded: paiseToRupees(m.refundedPaise),
      net: paiseToRupees(m.netPaise),
    });
  }
  modeSheet.getRow(1).font = { bold: true };

  const dailySheet = wb.addWorksheet('Daily Breakdown');
  dailySheet.columns = [
    { header: 'Date', key: 'date', width: 16 },
    { header: 'Bills Generated', key: 'billsCount', width: 16 },
    { header: 'Amount Billed (INR)', key: 'billed', width: 20 },
    { header: 'Collected (INR)', key: 'collected', width: 20 },
    { header: 'Refunds (INR)', key: 'refunds', width: 18 },
    { header: 'Net Collection (INR)', key: 'net', width: 20 },
  ];
  for (const d of report.dailyBreakdown) {
    dailySheet.addRow({
      date: formatDateDisplay(d.date, settings.dateFormat),
      billsCount: d.billsCount,
      billed: paiseToRupees(d.billedPaise),
      collected: paiseToRupees(d.collectedPaise),
      refunds: paiseToRupees(d.refundsPaise),
      net: paiseToRupees(d.netCollectionPaise),
    });
  }
  dailySheet.getRow(1).font = { bold: true };

  const trSheet = wb.addWorksheet('Treatment Revenue');
  trSheet.columns = [
    { header: 'Treatment Name', key: 'name', width: 32 },
    { header: 'Count', key: 'count', width: 12 },
    { header: 'Billed (INR)', key: 'billed', width: 18 },
    { header: 'Collected (INR)', key: 'collected', width: 18 },
    { header: 'Outstanding (INR)', key: 'outstanding', width: 18 },
  ];
  for (const t of report.treatmentWiseRevenue) {
    trSheet.addRow({
      name: t.treatmentName,
      count: t.treatmentCount,
      billed: paiseToRupees(t.billedPaise),
      collected: paiseToRupees(t.collectedPaise),
      outstanding: paiseToRupees(t.outstandingPaise),
    });
  }
  trSheet.getRow(1).font = { bold: true };

  const ptSheet = wb.addWorksheet('Patient Summary');
  ptSheet.columns = [
    { header: 'Patient ID', key: 'code', width: 16 },
    { header: 'Patient Name', key: 'name', width: 28 },
    { header: 'Mobile', key: 'mobile', width: 16 },
    { header: 'Billed in Period (INR)', key: 'billed', width: 20 },
    { header: 'Collected in Period (INR)', key: 'collected', width: 22 },
    { header: 'Total Outstanding (INR)', key: 'outstanding', width: 22 },
    { header: 'Available Advance (INR)', key: 'advance', width: 22 },
  ];
  for (const p of report.patientWiseSummary) {
    ptSheet.addRow({
      code: p.patientCode,
      name: p.patientName,
      mobile: p.mobile,
      billed: paiseToRupees(p.billedPaise),
      collected: paiseToRupees(p.collectedPaise),
      outstanding: paiseToRupees(p.outstandingPaise),
      advance: paiseToRupees(p.advancePaise),
    });
  }
  ptSheet.getRow(1).font = { bold: true };

  await wb.xlsx.writeFile(outputPath);
  return outputPath;
}

export async function exportReportPdf(
  report: ReportSummary,
  settings: ClinicSettings,
  outputPath: string
): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const fonts = resolveFontPaths();

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const stream = fs.createWriteStream(outputPath);
    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.on('error', reject);
    doc.pipe(stream);

    if (fonts.regular && fonts.bold) {
      doc.registerFont('ClinicRegular', fonts.regular);
      doc.registerFont('ClinicBold', fonts.bold);
    }
    const useBold = () => doc.font(fonts.bold ? 'ClinicBold' : 'Helvetica-Bold');
    const useReg = () => doc.font(fonts.regular ? 'ClinicRegular' : 'Helvetica');
    const money = (p: number) => (fonts.regular ? formatINR(p, '₹') : formatINR(p, 'Rs. '));

    useBold().fillColor('#0f766e').fontSize(17).text(settings.clinicName);
    useReg().fillColor('#475569').fontSize(10).text(`${settings.doctorName}  |  Financial & Clinical Report`);
    doc.text(
      `Period: ${formatDateDisplay(report.startDate, settings.dateFormat)} to ${formatDateDisplay(
        report.endDate,
        settings.dateFormat
      )}`
    );
    doc.moveDown(1);

    useBold().fillColor('#0f172a').fontSize(12).text('Financial Summary (Collection by Payment Date)');
    doc.moveDown(0.4);
    useReg().fontSize(10).fillColor('#1e293b');
    const summaryPairs: [string, string][] = [
      ['Total Bills Generated', String(report.totalBillsGenerated)],
      ['Total Amount Billed', money(report.totalAmountBilledPaise)],
      ['Gross Payments Collected', money(report.totalPaymentsCollectedPaise)],
      ['Refunds Issued', money(report.totalRefundsPaise)],
      ['Net Collection', money(report.netCollectionPaise)],
      ['Total Clinic Outstanding Balance', money(report.totalOutstandingPaise)],
      ['Patients Treated', String(report.patientsTreatedCount)],
    ];
    for (const [k, v] of summaryPairs) {
      doc.text(`${k}: ${v}`);
    }

    doc.moveDown(1);
    useBold().fillColor('#0f172a').fontSize(12).text('Payment Mode Distribution');
    doc.moveDown(0.4);
    useReg().fontSize(9.5);
    for (const m of report.modeBreakdown) {
      doc.text(
        `${m.mode}: ${m.count} txn(s) | Gross ${money(m.grossPaise)} | Refunded ${money(m.refundedPaise)} | Net ${money(m.netPaise)}`
      );
    }

    if (report.treatmentWiseRevenue.length > 0) {
      doc.moveDown(1);
      useBold().fillColor('#0f172a').fontSize(12).text('Treatment-Wise Revenue');
      doc.moveDown(0.4);
      useReg().fontSize(9.5);
      for (const t of report.treatmentWiseRevenue) {
        doc.text(
          `${t.treatmentName} (${t.treatmentCount}) — Billed: ${money(t.billedPaise)} | Collected: ${money(
            t.collectedPaise
          )} | Outstanding: ${money(t.outstandingPaise)}`
        );
      }
    }

    doc.end();
  });

  return outputPath;
}

export function exportPaymentsCsv(
  payments: Payment[],
  settings: ClinicSettings,
  outputPath: string
): string {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const header = 'Transaction ID,Date,Patient ID,Patient Name,Treatment,Bill Number,Type,Mode,Amount (INR),Allocated (INR),Unallocated Advance (INR),Reference,Notes';
  const rows = payments.map((p) =>
    [
      escapeCsv(p.transactionId),
      escapeCsv(formatDateDisplay(p.paymentDate, settings.dateFormat)),
      escapeCsv(p.patientCode),
      escapeCsv(p.patientName),
      escapeCsv(p.treatmentName || 'Advance'),
      escapeCsv(p.billNumber || '—'),
      escapeCsv(p.paymentType),
      escapeCsv(p.paymentMode),
      paiseToRupees(p.amountPaise).toFixed(2),
      paiseToRupees(p.allocatedAmountPaise).toFixed(2),
      paiseToRupees(p.unallocatedAdvancePaise).toFixed(2),
      escapeCsv(p.referenceNumber),
      escapeCsv(p.notes),
    ].join(',')
  );
  fs.writeFileSync(outputPath, '\uFEFF' + [header, ...rows].join('\r\n'), 'utf8');
  return outputPath;
}
