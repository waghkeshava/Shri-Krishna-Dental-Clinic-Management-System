import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileText, Printer, Search } from 'lucide-react';
import {
  Adjustment,
  ClinicSettings,
  PAYMENT_MODES,
  PatientWithFinancials,
  Payment,
  Receipt,
  Refund,
} from '@shared/types';
import { StatusBadge } from '../components/StatusBadge';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';
import { formatDate, formatMoney } from '../utils/format';
import { useToast } from '../components/Toast';

interface PaymentHistoryPageProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
}

export const PaymentHistoryPage: React.FC<PaymentHistoryPageProps> = ({
  settings,
  onOpenPatient,
}) => {
  const toast = useToast();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [patients, setPatients] = useState<PatientWithFinancials[]>([]);

  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [patientId, setPatientId] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState('All');

  const [previewReceipt, setPreviewReceipt] = useState<Receipt | null>(null);

  const load = useCallback(async () => {
    try {
      const [pays, rfs, adjs, pts] = await Promise.all([
        window.clinicApi.payments.list({
          search: search || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          patientId: patientId || undefined,
          paymentMode,
        }),
        window.clinicApi.payments.listRefunds({
          patientId: patientId || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        window.clinicApi.bills.listAdjustments({ patientId: patientId || undefined }),
        window.clinicApi.patients.list(),
      ]);
      setPayments(pays);
      setRefunds(rfs);
      setAdjustments(adjs);
      setPatients(pts);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load payment history');
    }
  }, [search, startDate, endDate, patientId, paymentMode, toast]);

  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load]);

  const openReceipt = async (paymentId: number) => {
    try {
      const rc = await window.clinicApi.receipts.getByPayment(paymentId);
      if (!rc) {
        toast.warning('No receipt linked to this payment.');
        return;
      }
      setPreviewReceipt(rc);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load receipt');
    }
  };

  const printReceipt = async (paymentId: number) => {
    try {
      const rc = await window.clinicApi.receipts.getByPayment(paymentId);
      if (!rc) return;
      await window.clinicApi.receipts.print(rc.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to print receipt');
    }
  };

  const handleExportCsv = async () => {
    try {
      const saved = await window.clinicApi.payments.exportCsv({
        search: search || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        patientId: patientId || undefined,
        paymentMode,
      });
      if (saved) toast.success(`Exported payment history to ${saved}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export CSV');
    }
  };

  const totalCollectedPaise = payments.reduce((s, p) => s + p.amountPaise, 0);
  const totalRefundedPaise = refunds.reduce((s, r) => s + r.amountPaise, 0);

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Transaction ID, Reference, Patient, Bill..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="text-xs text-slate-600">
              Total: <span className="font-bold text-emerald-700">{formatMoney(totalCollectedPaise, settings)}</span>
              {totalRefundedPaise > 0 && (
                <span className="ml-2 text-rose-600 font-semibold">
                  (Refunds: -{formatMoney(totalRefundedPaise, settings)})
                </span>
              )}
            </div>
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-teal-600" /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Patient</label>
            <select
              value={patientId}
              onChange={(e) => setPatientId(Number(e.target.value))}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value={0}>All Patients</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.patientCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Payment Mode</label>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value="All">All Modes</option>
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Payment Transactions Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/60 text-xs font-bold uppercase tracking-wider text-slate-600">
          Payment Transactions ({payments.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                <th className="text-left px-4 py-3 font-semibold">Transaction ID</th>
                <th className="text-left px-4 py-3 font-semibold">Payment Date</th>
                <th className="text-left px-4 py-3 font-semibold">Patient</th>
                <th className="text-left px-4 py-3 font-semibold">Treatment</th>
                <th className="text-left px-4 py-3 font-semibold">Bill No</th>
                <th className="text-right px-4 py-3 font-semibold">Amount</th>
                <th className="text-left px-4 py-3 font-semibold">Mode</th>
                <th className="text-left px-4 py-3 font-semibold">Reference</th>
                <th className="text-right px-4 py-3 font-semibold">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No payment transactions found.
                  </td>
                </tr>
              ) : (
                payments.map((py) => (
                  <tr key={py.id} className="hover:bg-teal-50/30">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">
                      {py.transactionId}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {formatDate(py.paymentDate, settings)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onOpenPatient(py.patientId)}
                        className="font-semibold text-slate-900 hover:text-teal-700 text-left"
                      >
                        {py.patientName}
                      </button>
                      <div className="text-xs font-mono text-slate-400">{py.patientCode}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {py.treatmentName || <span className="text-violet-700 font-medium">Advance Credit</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {py.billNumber || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {formatMoney(py.amountPaise, settings)}
                      {py.unallocatedAdvancePaise > 0 && (
                        <div className="text-[10px] font-medium text-violet-700">
                          Adv Avail: {formatMoney(py.unallocatedAdvancePaise, settings)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <StatusBadge label={py.paymentMode} />
                        {py.paymentType === 'Advance' && <StatusBadge label="Advance" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 font-mono">
                      {py.referenceNumber || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          onClick={() => openReceipt(py.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 text-xs font-semibold hover:bg-sky-100"
                          title="View / Download Receipt"
                        >
                          <FileText className="h-3.5 w-3.5" /> View
                        </button>
                        <button
                          onClick={() => printReceipt(py.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 text-xs font-semibold hover:bg-teal-100"
                          title="Print Receipt"
                        >
                          <Printer className="h-3.5 w-3.5" /> Print
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refunds & Adjustments Ledger */}
      {(refunds.length > 0 || adjustments.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {refunds.length > 0 && (
            <div className="bg-white rounded-2xl border border-rose-200/80 shadow-sm overflow-hidden">
              <div className="px-5 py-3 border-b border-rose-100 bg-rose-50/70 text-xs font-bold uppercase tracking-wider text-rose-800">
                Refund Transactions ({refunds.length})
              </div>
              <div className="divide-y divide-slate-100">
                {refunds.map((rf) => (
                  <div key={rf.id} className="px-5 py-3 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-semibold text-slate-900">
                        <span className="font-mono text-xs text-rose-700 mr-2">{rf.refundCode}</span>
                        {rf.patientName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatDate(rf.refundDate, settings)} &bull; Against {rf.transactionId}{' '}
                        {rf.billNumber ? `(${rf.billNumber})` : '(Advance)'} &bull; {rf.reason}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-rose-700">-{formatMoney(rf.amountPaise, settings)}</div>
                      <StatusBadge label={rf.refundMode} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {adjustments.length > 0 && (
            <div className="bg-white rounded-2xl border border-amber-200/80 shadow-sm overflow-hidden">
              <div className="px-5 py-3 border-b border-amber-100 bg-amber-50/70 text-xs font-bold uppercase tracking-wider text-amber-900">
                Bill Adjustments ({adjustments.length})
              </div>
              <div className="divide-y divide-slate-100">
                {adjustments.map((adj) => (
                  <div key={adj.id} className="px-5 py-3 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-semibold text-slate-900">
                        <span className="font-mono text-xs text-amber-700 mr-2">{adj.adjustmentCode}</span>
                        {adj.patientName} ({adj.billNumber})
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatDate(adj.adjustmentDate, settings)} &bull; {adj.adjustmentType} &bull; {adj.reason}
                      </div>
                    </div>
                    <div className="font-bold text-amber-800 shrink-0">
                      {adj.adjustmentType === 'CorrectionAdd' ? '+' : '-'}
                      {formatMoney(adj.amountPaise, settings)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <ReceiptPreviewModal
        receipt={previewReceipt}
        settings={settings}
        onClose={() => setPreviewReceipt(null)}
      />
    </div>
  );
};
