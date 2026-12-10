import React, { useEffect, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { ClinicSettings, Receipt, ReceiptSnapshot } from '@shared/types';
import { Modal } from './Modal';
import { formatDate, formatMoney } from '../utils/format';
import { useToast } from './Toast';

interface ReceiptPreviewModalProps {
  receipt: Receipt | null;
  settings: ClinicSettings | null;
  onClose: () => void;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  receipt,
  settings,
  onClose,
}) => {
  const toast = useToast();
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const snapshot: ReceiptSnapshot | null = receipt
    ? (JSON.parse(receipt.snapshotJson) as ReceiptSnapshot)
    : null;

  useEffect(() => {
    if (snapshot?.clinicLogoPath) {
      window.clinicApi.settings
        .readLogoDataUrl(snapshot.clinicLogoPath)
        .then(setLogoUrl)
        .catch(() => setLogoUrl(null));
    } else {
      setLogoUrl(null);
    }
  }, [snapshot?.clinicLogoPath]);

  if (!receipt || !snapshot) return null;

  const handleOpenPdf = async () => {
    setBusy(true);
    try {
      await window.clinicApi.receipts.generateAndOpenPdf(receipt.id);
      toast.success(`Opened PDF for ${receipt.receiptNumber}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to open receipt PDF');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAs = async () => {
    setBusy(true);
    try {
      const saved = await window.clinicApi.receipts.saveAsPdf(receipt.id);
      if (saved) toast.success(`Saved receipt PDF to ${saved}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save receipt PDF');
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = async () => {
    setBusy(true);
    try {
      await window.clinicApi.receipts.print(receipt.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to print receipt');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(receipt)}
      title={`Payment Receipt — ${receipt.receiptNumber}`}
      subtitle={`Linked Transaction: ${receipt.transactionId}`}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
    >
      <div className="flex flex-wrap gap-2 mb-5 pb-4 border-b border-slate-100">
        <button
          disabled={busy}
          onClick={handlePrint}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 disabled:opacity-50"
        >
          <Printer className="h-4 w-4" />
          Print Receipt
        </button>
        <button
          disabled={busy}
          onClick={handleOpenPdf}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-700 disabled:opacity-50"
        >
          <FileText className="h-4 w-4" />
          Open PDF
        </button>
        <button
          disabled={busy}
          onClick={handleSaveAs}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          Save PDF As...
        </button>
      </div>

      {/* Visual Receipt Sheet */}
      <div className="border border-slate-200 rounded-xl p-6 bg-white shadow-inner space-y-5">
        <div className="flex items-center gap-4 bg-teal-50/70 border border-teal-200 rounded-xl p-4">
          {logoUrl && (
            <img src={logoUrl} alt="Clinic Logo" className="h-14 w-14 object-contain rounded-lg bg-white p-1 border border-teal-100" />
          )}
          <div>
            <h2 className="text-xl font-bold text-teal-800">{snapshot.clinicName}</h2>
            {snapshot.receiptHeaderNote && (
              <p className="text-xs text-slate-600">{snapshot.receiptHeaderNote}</p>
            )}
            {snapshot.clinicAddress && (
              <p className="text-xs text-slate-600 mt-0.5">{snapshot.clinicAddress}</p>
            )}
            <p className="text-xs text-slate-500 mt-0.5">
              {[snapshot.contactNumber && `Ph: ${snapshot.contactNumber}`, snapshot.emailAddress && `Email: ${snapshot.emailAddress}`]
                .filter(Boolean)
                .join('  |  ')}
            </p>
          </div>
        </div>

        <div className="flex justify-between items-center bg-sky-600 text-white px-4 py-2 rounded-lg text-sm font-semibold">
          <span>PAYMENT RECEIPT</span>
          <span>Receipt No: {snapshot.receiptNumber}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700 mb-1">
              Patient Details
            </div>
            <div><span className="text-slate-500">Name:</span> <span className="font-semibold">{snapshot.patientName}</span></div>
            <div><span className="text-slate-500">Patient ID:</span> {snapshot.patientCode}</div>
            {snapshot.patientMobile && <div><span className="text-slate-500">Mobile:</span> {snapshot.patientMobile}</div>}
            <div><span className="text-slate-500">Doctor:</span> {snapshot.doctorName}</div>
          </div>

          <div className="border border-slate-200 rounded-lg p-3.5 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700 mb-1">
              Receipt &amp; Treatment
            </div>
            <div><span className="text-slate-500">Receipt Date:</span> {formatDate(snapshot.receiptDate, settings)}</div>
            <div><span className="text-slate-500">Transaction ID:</span> {snapshot.transactionId}</div>
            <div>
              <span className="text-slate-500">Bill Number:</span>{' '}
              {snapshot.billNumber || 'Advance Payment'}
            </div>
            <div>
              <span className="text-slate-500">Treatment:</span>{' '}
              {snapshot.treatmentName
                ? `${snapshot.treatmentName} (${snapshot.treatmentCode})`
                : 'Unallocated Advance'}
            </div>
          </div>
        </div>

        <table className="w-full text-sm border-collapse border border-slate-200 rounded-lg overflow-hidden">
          <thead>
            <tr className="bg-slate-100 text-slate-700">
              <th className="text-left px-4 py-2.5 border border-slate-200 font-semibold">Payment Particulars</th>
              <th className="text-right px-4 py-2.5 border border-slate-200 font-semibold">Amount / Details</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-4 py-2 border border-slate-200">Total Treatment Bill</td>
              <td className="px-4 py-2 border border-slate-200 text-right">
                {snapshot.billNumber ? formatMoney(snapshot.totalTreatmentBillPaise, settings) : '— (Advance)'}
              </td>
            </tr>
            <tr>
              <td className="px-4 py-2 border border-slate-200">Previous Payments</td>
              <td className="px-4 py-2 border border-slate-200 text-right">
                {snapshot.billNumber ? formatMoney(snapshot.previousPaymentPaise, settings) : formatMoney(0, settings)}
              </td>
            </tr>
            <tr className="bg-teal-50/70 font-semibold text-teal-900">
              <td className="px-4 py-2 border border-slate-200">Current Payment Received</td>
              <td className="px-4 py-2 border border-slate-200 text-right">
                {formatMoney(snapshot.currentPaymentPaise, settings)}
              </td>
            </tr>
            <tr>
              <td className="px-4 py-2 border border-slate-200">Payment Mode</td>
              <td className="px-4 py-2 border border-slate-200 text-right">
                {snapshot.paymentMode}
                {snapshot.referenceNumber ? ` (Ref: ${snapshot.referenceNumber})` : ''}
              </td>
            </tr>
            <tr>
              <td className="px-4 py-2 border border-slate-200">Total Amount Paid (To Date)</td>
              <td className="px-4 py-2 border border-slate-200 text-right">
                {formatMoney(snapshot.totalAmountPaidPaise, settings)}
              </td>
            </tr>
            <tr className="bg-teal-50/70 font-semibold text-teal-900">
              <td className="px-4 py-2 border border-slate-200">Remaining Outstanding Balance</td>
              <td className="px-4 py-2 border border-slate-200 text-right">
                {snapshot.billNumber ? formatMoney(snapshot.remainingOutstandingPaise, settings) : formatMoney(0, settings)}
              </td>
            </tr>
          </tbody>
        </table>

        {snapshot.notes && (
          <p className="text-xs text-slate-600">
            <span className="font-semibold">Notes:</span> {snapshot.notes}
          </p>
        )}

        <div className="flex justify-between items-end pt-6">
          <span className="text-xs text-slate-500">
            Issued on {formatDate(snapshot.receiptDate, settings)}
          </span>
          <div className="text-center border-t border-slate-400 pt-1.5 w-48">
            <div className="text-xs font-semibold text-slate-800">{snapshot.doctorName}</div>
            <div className="text-[11px] text-slate-500">Authorized Signature</div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
