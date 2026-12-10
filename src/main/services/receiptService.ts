import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import {
  formatDateDisplay,
  formatINR,
  PaymentMode,
  Receipt,
  ReceiptSnapshot,
} from '@shared/types';
import { ValidationError } from '@shared/validation';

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

function mapReceipt(r: Record<string, unknown>): Receipt {
  return {
    id: Number(r.id),
    receiptNumber: String(r.receipt_number),
    paymentId: Number(r.payment_id),
    transactionId: String(r.transaction_id ?? ''),
    patientId: Number(r.patient_id),
    patientName: String(r.patient_name ?? ''),
    patientCode: String(r.patient_code ?? ''),
    treatmentId: r.treatment_id ? Number(r.treatment_id) : null,
    treatmentCode: r.treatment_code ? String(r.treatment_code) : null,
    treatmentName: r.treatment_name ? String(r.treatment_name) : null,
    billId: r.bill_id ? Number(r.bill_id) : null,
    billNumber: r.bill_number ? String(r.bill_number) : null,
    receiptDate: String(r.receipt_date),
    billAmountPaise: Number(r.bill_amount_paise),
    previousPaidPaise: Number(r.previous_paid_paise),
    currentPaymentPaise: Number(r.current_payment_paise),
    totalPaidPaise: Number(r.total_paid_paise),
    remainingOutstandingPaise: Number(r.remaining_outstanding_paise),
    paymentMode: String(r.payment_mode) as PaymentMode,
    doctorName: String(r.doctor_name),
    pdfPath: String(r.pdf_path ?? ''),
    snapshotJson: String(r.snapshot_json),
    createdAt: String(r.created_at),
  };
}

export function listReceipts(
  db: DatabaseSync,
  filters: { patientId?: number; billId?: number; search?: string } = {}
): Receipt[] {
  let sql = `
    SELECT rc.*, py.transaction_id as transaction_id, p.name as patient_name, p.patient_code as patient_code,
           t.treatment_code as treatment_code, t.treatment_name as treatment_name, b.bill_number as bill_number
    FROM Receipts rc
    JOIN Payments py ON py.id = rc.payment_id
    JOIN Patients p ON p.id = rc.patient_id
    LEFT JOIN Treatments t ON t.id = rc.treatment_id
    LEFT JOIN Bills b ON b.id = rc.bill_id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  if (filters.patientId) {
    sql += ' AND rc.patient_id = ?';
    params.push(filters.patientId);
  }
  if (filters.billId) {
    sql += ' AND rc.bill_id = ?';
    params.push(filters.billId);
  }
  if (filters.search?.trim()) {
    const like = `%${filters.search.trim()}%`;
    sql += ' AND (rc.receipt_number LIKE ? OR py.transaction_id LIKE ? OR p.name LIKE ? OR p.patient_code LIKE ?)';
    params.push(like, like, like, like);
  }
  sql += ' ORDER BY rc.id DESC';

  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map(mapReceipt);
}

export function getReceiptByPaymentId(db: DatabaseSync, paymentId: number): Receipt | null {
  const row = db
    .prepare(
      `SELECT rc.*, py.transaction_id as transaction_id, p.name as patient_name, p.patient_code as patient_code,
              t.treatment_code as treatment_code, t.treatment_name as treatment_name, b.bill_number as bill_number
       FROM Receipts rc
       JOIN Payments py ON py.id = rc.payment_id
       JOIN Patients p ON p.id = rc.patient_id
       LEFT JOIN Treatments t ON t.id = rc.treatment_id
       LEFT JOIN Bills b ON b.id = rc.bill_id
       WHERE rc.payment_id = ?`
    )
    .get(paymentId) as Record<string, unknown> | undefined;
  return row ? mapReceipt(row) : null;
}

export function getReceiptById(db: DatabaseSync, receiptId: number): Receipt | null {
  const row = db
    .prepare(
      `SELECT rc.*, py.transaction_id as transaction_id, p.name as patient_name, p.patient_code as patient_code,
              t.treatment_code as treatment_code, t.treatment_name as treatment_name, b.bill_number as bill_number
       FROM Receipts rc
       JOIN Payments py ON py.id = rc.payment_id
       JOIN Patients p ON p.id = rc.patient_id
       LEFT JOIN Treatments t ON t.id = rc.treatment_id
       LEFT JOIN Bills b ON b.id = rc.bill_id
       WHERE rc.id = ?`
    )
    .get(receiptId) as Record<string, unknown> | undefined;
  return row ? mapReceipt(row) : null;
}

export async function renderReceiptPdfToFile(
  snapshot: ReceiptSnapshot,
  outputPath: string,
  dateFormat: 'DD-MM-YYYY' | 'YYYY-MM-DD' | 'MM-DD-YYYY' = 'DD-MM-YYYY'
): Promise<string> {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const fonts = resolveFontPaths();

  await new Promise<void>((resolve, reject) => {
    const isA5 = snapshot.receiptFormat === 'A5';
    const doc = new PDFDocument({
      size: isA5 ? 'A5' : 'A4',
      margin: isA5 ? 28 : 44,
    });

    const stream = fs.createWriteStream(outputPath);
    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.on('error', reject);
    doc.pipe(stream);

    if (fonts.regular && fonts.bold) {
      doc.registerFont('ClinicRegular', fonts.regular);
      doc.registerFont('ClinicBold', fonts.bold);
      doc.font('ClinicRegular');
    } else {
      doc.font('Helvetica');
    }

    const useBold = () => doc.font(fonts.bold ? 'ClinicBold' : 'Helvetica-Bold');
    const useRegular = () => doc.font(fonts.regular ? 'ClinicRegular' : 'Helvetica');
    const money = (paise: number) =>
      fonts.regular ? formatINR(paise, '₹') : formatINR(paise, 'Rs. ');

    const pageWidth = doc.page.width;
    const margin = doc.page.margins.left;
    const contentWidth = pageWidth - margin * 2;

    // Header band
    doc.rect(margin, margin, contentWidth, 68).fill('#f0fdfa').strokeColor('#0d9488').lineWidth(1).stroke();

    let textStartX = margin + 14;
    if (snapshot.clinicLogoPath && fs.existsSync(snapshot.clinicLogoPath)) {
      try {
        doc.image(snapshot.clinicLogoPath, margin + 10, margin + 9, { fit: [50, 50] });
        textStartX = margin + 70;
      } catch {
        // Skip invalid image gracefully
      }
    }

    useBold().fillColor('#0f766e').fontSize(isA5 ? 14 : 18);
    doc.text(snapshot.clinicName, textStartX, margin + 11, { width: contentWidth - (textStartX - margin) - 10 });

    useRegular().fillColor('#334155').fontSize(isA5 ? 8 : 9.5);
    const subLines: string[] = [];
    if (snapshot.receiptHeaderNote) subLines.push(snapshot.receiptHeaderNote);
    if (snapshot.clinicAddress) subLines.push(snapshot.clinicAddress);
    const contactParts = [
      snapshot.contactNumber ? `Ph: ${snapshot.contactNumber}` : '',
      snapshot.emailAddress ? `Email: ${snapshot.emailAddress}` : '',
    ].filter(Boolean);
    if (contactParts.length) subLines.push(contactParts.join('  |  '));
    doc.text(subLines.join('\n'), textStartX, margin + 32, {
      width: contentWidth - (textStartX - margin) - 10,
      lineGap: 1.5,
    });

    let y = margin + 84;

    // Receipt title bar
    doc.rect(margin, y, contentWidth, 24).fill('#0284c7');
    useBold().fillColor('#ffffff').fontSize(isA5 ? 10 : 12);
    doc.text('PAYMENT RECEIPT', margin + 12, y + 6);
    doc.text(`Receipt No: ${snapshot.receiptNumber}`, margin, y + 6, {
      width: contentWidth - 12,
      align: 'right',
    });

    y += 34;

    // Two-column metadata block
    const colW = contentWidth / 2 - 8;
    useBold().fillColor('#0f172a').fontSize(9.5);
    doc.text('Patient Details', margin, y);
    doc.text('Receipt & Treatment Details', margin + colW + 16, y);
    y += 14;

    useRegular().fillColor('#334155').fontSize(9);
    const leftBlock = [
      `Patient Name: ${snapshot.patientName}`,
      `Patient ID: ${snapshot.patientCode}`,
      snapshot.patientMobile ? `Mobile: ${snapshot.patientMobile}` : '',
      `Doctor: ${snapshot.doctorName}`,
    ]
      .filter(Boolean)
      .join('\n');

    const rightBlock = [
      `Receipt Date: ${formatDateDisplay(snapshot.receiptDate, dateFormat)}`,
      `Transaction ID: ${snapshot.transactionId}`,
      snapshot.billNumber ? `Bill Number: ${snapshot.billNumber}` : 'Payment Type: Advance Payment',
      snapshot.treatmentName
        ? `Treatment: ${snapshot.treatmentName} (${snapshot.treatmentCode})`
        : 'Treatment: Unallocated Advance',
    ].join('\n');

    doc.text(leftBlock, margin, y, { width: colW, lineGap: 3 });
    doc.text(rightBlock, margin + colW + 16, y, { width: colW, lineGap: 3 });

    y += 66;

    // Financial Summary Table
    const rows: [string, string, boolean?][] = [
      ['Total Treatment Bill', snapshot.billNumber ? money(snapshot.totalTreatmentBillPaise) : '— (Advance)'],
      ['Previous Payments', snapshot.billNumber ? money(snapshot.previousPaymentPaise) : money(0)],
      ['Current Payment Received', money(snapshot.currentPaymentPaise), true],
      ['Payment Mode', `${snapshot.paymentMode}${snapshot.referenceNumber ? ` (Ref: ${snapshot.referenceNumber})` : ''}`],
      ['Total Amount Paid (To Date)', money(snapshot.totalAmountPaidPaise)],
      ['Remaining Outstanding Balance', snapshot.billNumber ? money(snapshot.remainingOutstandingPaise) : money(0), true],
    ];

    doc.rect(margin, y, contentWidth, 22).fill('#e2e8f0');
    useBold().fillColor('#0f172a').fontSize(9.5);
    doc.text('Payment Particulars', margin + 10, y + 6);
    doc.text('Amount / Details', margin, y + 6, { width: contentWidth - 10, align: 'right' });
    y += 22;

    for (let i = 0; i < rows.length; i++) {
      const [label, value, highlight] = rows[i];
      const rowH = 22;
      doc
        .rect(margin, y, contentWidth, rowH)
        .fill(highlight ? '#f0fdfa' : i % 2 === 0 ? '#ffffff' : '#f8fafc')
        .strokeColor('#cbd5e1')
        .lineWidth(0.5)
        .stroke();

      if (highlight) useBold();
      else useRegular();

      doc.fillColor(highlight ? '#0f766e' : '#1e293b').fontSize(9.5);
      doc.text(label, margin + 10, y + 6);
      doc.text(value, margin, y + 6, { width: contentWidth - 10, align: 'right' });
      y += rowH;
    }

    if (snapshot.notes) {
      y += 12;
      useBold().fillColor('#334155').fontSize(8.5).text('Notes:', margin, y);
      useRegular().fillColor('#475569').fontSize(8.5).text(snapshot.notes, margin + 38, y, {
        width: contentWidth - 38,
      });
      y += 18;
    }

    // Signature Area
    const sigY = Math.max(y + 34, doc.page.height - margin - 95);
    useRegular().fillColor('#475569').fontSize(8.5);
    doc.text(`Issued on ${formatDateDisplay(snapshot.receiptDate, dateFormat)}`, margin, sigY + 28);

    doc.moveTo(pageWidth - margin - 170, sigY + 22).lineTo(pageWidth - margin, sigY + 22).strokeColor('#64748b').stroke();
    useBold().fillColor('#0f172a').fontSize(9);
    doc.text(snapshot.doctorName, pageWidth - margin - 170, sigY + 27, { width: 170, align: 'center' });
    useRegular().fillColor('#64748b').fontSize(8);
    doc.text('Authorized Signature', pageWidth - margin - 170, sigY + 39, { width: 170, align: 'center' });

    if (snapshot.receiptFooterNote) {
      doc
        .fillColor('#64748b')
        .fontSize(8)
        .text(snapshot.receiptFooterNote, margin, doc.page.height - margin - 20, {
          width: contentWidth,
          align: 'center',
        });
    }

    doc.end();
  });

  return outputPath;
}

export async function generateReceiptPdf(
  db: DatabaseSync,
  receiptId: number,
  receiptsDir: string,
  customOutputPath?: string
): Promise<string> {
  const receipt = getReceiptById(db, receiptId);
  if (!receipt) throw new ValidationError('Receipt not found.');

  const snapshot = JSON.parse(receipt.snapshotJson) as ReceiptSnapshot;
  const targetPath =
    customOutputPath || receipt.pdfPath || path.join(receiptsDir, `${receipt.receiptNumber}.pdf`);

  const settingsRow = db.prepare("SELECT value FROM Settings WHERE key = 'dateFormat'").get() as
    | { value?: string }
    | undefined;
  const dateFormat = (settingsRow?.value as 'DD-MM-YYYY' | 'YYYY-MM-DD' | 'MM-DD-YYYY') || 'DD-MM-YYYY';

  await renderReceiptPdfToFile(snapshot, targetPath, dateFormat);

  if (!customOutputPath && receipt.pdfPath !== targetPath) {
    db.prepare('UPDATE Receipts SET pdf_path = ? WHERE id = ?').run(targetPath, receiptId);
  }
  return targetPath;
}
