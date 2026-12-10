import React, { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  FilePlus2,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AdjustmentInput,
  Bill,
  ClinicSettings,
  PatientWithFinancials,
  Treatment,
} from '@shared/types';
import { BillDetailData } from '../global';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatMoney, getLocalTodayISO } from '../utils/format';
import { useToast } from '../components/Toast';
import { NavKey } from '../components/Sidebar';

interface BillingPageProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
  onNavigate: (page: NavKey) => void;
}

export const BillingPage: React.FC<BillingPageProps> = ({
  settings,
  onOpenPatient,
  onNavigate,
}) => {
  const toast = useToast();
  const [bills, setBills] = useState<Bill[]>([]);
  const [patients, setPatients] = useState<PatientWithFinancials[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [search, setSearch] = useState('');
  const [onlyOutstanding, setOnlyOutstanding] = useState(false);

  // Create Bill Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [patientId, setPatientId] = useState(0);
  const [treatmentId, setTreatmentId] = useState(0);
  const [billDate, setBillDate] = useState(getLocalTodayISO());
  const [amountRupees, setAmountRupees] = useState('');
  const [discountRupees, setDiscountRupees] = useState('0');
  const [notes, setNotes] = useState('');

  // Bill Detail Modal
  const [detail, setDetail] = useState<BillDetailData | null>(null);

  // Adjustment Modal
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjType, setAdjType] = useState<AdjustmentInput['adjustmentType']>('DiscountAdjustment');
  const [adjAmountRupees, setAdjAmountRupees] = useState('');
  const [adjDate, setAdjDate] = useState(getLocalTodayISO());
  const [adjReason, setAdjReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [billList, ptList, trList] = await Promise.all([
        window.clinicApi.bills.list({ search, onlyOutstanding }),
        window.clinicApi.patients.list(),
        window.clinicApi.treatments.list(),
      ]);
      setBills(billList);
      setPatients(ptList);
      setTreatments(trList);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load bills');
    }
  }, [search, onlyOutstanding, toast]);

  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load]);

  const unbilledTreatments = treatments.filter(
    (t) => t.patientId === patientId && !t.billId
  );

  const openCreate = () => {
    const firstPt = patients[0]?.id || 0;
    setPatientId(firstPt);
    const firstUnbilled = treatments.find((t) => t.patientId === firstPt && !t.billId);
    setTreatmentId(firstUnbilled?.id || 0);
    setBillDate(getLocalTodayISO());
    setAmountRupees('');
    setDiscountRupees('0');
    setNotes('');
    setCreateOpen(true);
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await window.clinicApi.bills.create({
        patientId,
        treatmentId,
        billDate,
        treatmentAmountPaise: Math.round(Number(amountRupees) * 100),
        discountPaise: Math.round(Number(discountRupees || 0) * 100),
        notes,
      });
      toast.success(`Generated Bill ${created.billNumber}`);
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate bill');
    }
  };

  const openDetail = async (billId: number) => {
    try {
      const d = await window.clinicApi.bills.get(billId);
      setDetail(d);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load bill details');
    }
  };

  const handleCreateAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    try {
      await window.clinicApi.bills.createAdjustment({
        billId: detail.bill.id,
        adjustmentDate: adjDate,
        adjustmentType: adjType,
        amountPaise: Math.round(Number(adjAmountRupees) * 100),
        reason: adjReason,
      });
      toast.success('Adjustment recorded successfully');
      setAdjOpen(false);
      await openDetail(detail.bill.id);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record adjustment');
    }
  };

  const finalPreviewPaise = Math.max(
    0,
    Math.round((Number(amountRupees || 0) - Number(discountRupees || 0)) * 100)
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bill number, patient, or treatment..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-500"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyOutstanding}
              onChange={(e) => setOnlyOutstanding(e.target.checked)}
              className="rounded border-slate-300 text-teal-600"
            />
            Outstanding Bills Only
          </label>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 shadow-sm"
        >
          <FilePlus2 className="h-4 w-4" />
          Generate Treatment Bill
        </button>
      </div>

      {/* Bills Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                <th className="text-left px-4 py-3 font-semibold">Bill No</th>
                <th className="text-left px-4 py-3 font-semibold">Bill Date</th>
                <th className="text-left px-4 py-3 font-semibold">Patient</th>
                <th className="text-left px-4 py-3 font-semibold">Treatment</th>
                <th className="text-right px-4 py-3 font-semibold">Amount</th>
                <th className="text-right px-4 py-3 font-semibold">Discount</th>
                <th className="text-right px-4 py-3 font-semibold">Final Bill</th>
                <th className="text-right px-4 py-3 font-semibold">Paid</th>
                <th className="text-right px-4 py-3 font-semibold">Outstanding</th>
                <th className="text-right px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                    No bills found. Each treatment gets its own independent bill.
                  </td>
                </tr>
              ) : (
                bills.map((b) => (
                  <tr key={b.id} className="hover:bg-teal-50/30">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">
                      {b.billNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDate(b.billDate, settings)}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onOpenPatient(b.patientId)}
                        className="font-semibold text-slate-900 hover:text-teal-700 text-left"
                      >
                        {b.patientName}
                      </button>
                      <div className="text-xs font-mono text-slate-400">{b.patientCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{b.treatmentName}</div>
                      <div className="text-xs font-mono text-slate-400">{b.treatmentCode}</div>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      {formatMoney(b.treatmentAmountPaise, settings)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-500">
                      {formatMoney(b.discountPaise, settings)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatMoney(b.effectiveBillAmountPaise, settings)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-emerald-700">
                      {formatMoney(b.totalPaidPaise, settings)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      <span className={b.outstandingBalancePaise > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                        {formatMoney(b.outstandingBalancePaise, settings)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openDetail(b.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 text-xs font-semibold hover:bg-sky-100"
                        >
                          <Eye className="h-3.5 w-3.5" /> Details
                        </button>
                        {b.outstandingBalancePaise > 0 && (
                          <button
                            onClick={() => onNavigate('payments')}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
                          >
                            Collect
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Bill Modal */}
      <Modal
        open={createOpen}
        title="Generate Separate Treatment Bill"
        subtitle="Each treatment has one independent bill. Previous treatment balances are never merged."
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateBill} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Patient *</label>
            <select
              required
              value={patientId}
              onChange={(e) => {
                const pid = Number(e.target.value);
                setPatientId(pid);
                const firstUnbilled = treatments.find((t) => t.patientId === pid && !t.billId);
                setTreatmentId(firstUnbilled?.id || 0);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value={0}>Select Patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.patientCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Unbilled Treatment *</label>
            <select
              required
              value={treatmentId}
              onChange={(e) => setTreatmentId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value={0}>
                {unbilledTreatments.length === 0
                  ? 'No unbilled treatments for this patient'
                  : 'Select Treatment...'}
              </option>
              {unbilledTreatments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.treatmentName} ({t.treatmentCode})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bill Date *</label>
              <input
                required
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Treatment Amount (₹) *</label>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="e.g. 8000"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Discount (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discountRupees}
                onChange={(e) => setDiscountRupees(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div className="rounded-xl bg-teal-50 border border-teal-200 px-3 py-2 flex flex-col justify-center">
              <span className="text-[11px] font-semibold text-teal-700">Final Bill</span>
              <span className="text-base font-bold text-teal-900">
                {formatMoney(finalPreviewPaise, settings)}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!treatmentId}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Generate Bill
            </button>
          </div>
        </form>
      </Modal>

      {/* Bill Detail Modal */}
      <Modal
        open={Boolean(detail)}
        title={`Bill Details — ${detail?.bill.billNumber || ''}`}
        subtitle={`${detail?.bill.patientName || ''} • ${detail?.bill.treatmentName || ''} (${detail?.bill.treatmentCode || ''})`}
        onClose={() => setDetail(null)}
        maxWidthClass="max-w-3xl"
      >
        {detail && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Treatment Fee</div>
                <div className="text-sm font-bold text-slate-900">
                  {formatMoney(detail.bill.treatmentAmountPaise, settings)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Discount</div>
                <div className="text-sm font-bold text-slate-900">
                  {formatMoney(detail.bill.discountPaise, settings)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
                <div className="text-[11px] text-sky-700">Effective Final Bill</div>
                <div className="text-sm font-bold text-sky-900">
                  {formatMoney(detail.bill.effectiveBillAmountPaise, settings)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-[11px] text-emerald-700">Net Paid</div>
                <div className="text-sm font-bold text-emerald-900">
                  {formatMoney(detail.bill.totalPaidPaise, settings)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                <div className="text-[11px] text-rose-700">Outstanding</div>
                <div className="text-sm font-bold text-rose-700">
                  {formatMoney(detail.bill.outstandingBalancePaise, settings)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Allocated Payments ({detail.allocations.length})
              </h4>
              <button
                onClick={() => {
                  setAdjType('DiscountAdjustment');
                  setAdjAmountRupees('');
                  setAdjDate(getLocalTodayISO());
                  setAdjReason('');
                  setAdjOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" /> Record Adjustment
              </button>
            </div>

            {detail.allocations.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                No payments allocated to this bill yet.
              </p>
            ) : (
              <table className="w-full text-sm border border-slate-200 rounded-xl overflow-hidden">
                <thead>
                  <tr className="bg-slate-50 text-xs text-slate-600">
                    <th className="text-left px-3 py-2">Transaction ID</th>
                    <th className="text-left px-3 py-2">Date</th>
                    <th className="text-left px-3 py-2">Source</th>
                    <th className="text-right px-3 py-2">Allocated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detail.allocations.map((a) => (
                    <tr key={a.id}>
                      <td className="px-3 py-2 font-mono text-xs text-teal-700">{a.transactionId}</td>
                      <td className="px-3 py-2 text-xs">{formatDate(a.allocationDate, settings)}</td>
                      <td className="px-3 py-2">
                        <StatusBadge label={a.isFromAdvance ? 'Advance' : 'BillPayment'} />
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                        {formatMoney(a.allocatedAmountPaise, settings)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {detail.adjustments.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Adjustments ({detail.adjustments.length})
                </h4>
                <div className="space-y-1.5">
                  {detail.adjustments.map((adj) => (
                    <div
                      key={adj.id}
                      className="px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200 text-xs flex items-center justify-between"
                    >
                      <div>
                        <span className="font-mono font-semibold">{adj.adjustmentCode}</span> &bull;{' '}
                        <span className="font-semibold">{adj.adjustmentType}</span> &bull; {adj.reason} (
                        {formatDate(adj.adjustmentDate, settings)})
                      </div>
                      <span className="font-bold">
                        {adj.adjustmentType === 'CorrectionAdd' ? '+' : '-'}
                        {formatMoney(adj.amountPaise, settings)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail.refunds.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-rose-600 mb-2">
                  Refunds ({detail.refunds.length})
                </h4>
                <div className="space-y-1.5">
                  {detail.refunds.map((rf) => (
                    <div
                      key={rf.id}
                      className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs flex items-center justify-between"
                    >
                      <div>
                        <span className="font-mono font-semibold">{rf.refundCode}</span> &bull; {rf.refundMode} &bull;{' '}
                        {rf.reason} ({formatDate(rf.refundDate, settings)})
                      </div>
                      <span className="font-bold text-rose-700">
                        -{formatMoney(rf.amountPaise, settings)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Record Adjustment Modal */}
      <Modal
        open={adjOpen}
        title={`Record Bill Adjustment — ${detail?.bill.billNumber || ''}`}
        subtitle="Adjustments are logged separately without altering original historical bill amounts."
        onClose={() => setAdjOpen(false)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateAdjustment} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Adjustment Type</label>
            <select
              value={adjType}
              onChange={(e) => setAdjType(e.target.value as AdjustmentInput['adjustmentType'])}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value="DiscountAdjustment">Additional Discount (-)</option>
              <option value="WriteOff">Write-Off (-)</option>
              <option value="CorrectionSubtract">Correction Subtract (-)</option>
              <option value="CorrectionAdd">Additional Charge / Correction (+)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
            <input
              required
              type="date"
              value={adjDate}
              onChange={(e) => setAdjDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
            <input
              required
              type="number"
              min="1"
              step="0.01"
              value={adjAmountRupees}
              onChange={(e) => setAdjAmountRupees(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
            <input
              required
              type="text"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="e.g. Senior citizen courtesy discount"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAdjOpen(false)} className="px-4 py-2 rounded-xl border text-sm">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold">
              Save Adjustment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
