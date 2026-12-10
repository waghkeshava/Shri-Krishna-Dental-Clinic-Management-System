import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  CreditCard,
  Plus,
  RotateCcw,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Bill,
  ClinicSettings,
  PAYMENT_MODES,
  PatientWithFinancials,
  Payment,
  PaymentMode,
  Receipt,
  RefundInput,
  Treatment,
} from '@shared/types';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatMoney, getLocalTodayISO } from '../utils/format';
import { useToast } from '../components/Toast';

interface PaymentsPageProps {
  settings: ClinicSettings | null;
}

interface SplitRow {
  id: number;
  amountRupees: string;
  paymentMode: PaymentMode;
  referenceNumber: string;
}

export const PaymentsPage: React.FC<PaymentsPageProps> = ({ settings }) => {
  const toast = useToast();
  const [patients, setPatients] = useState<PatientWithFinancials[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);

  // Selected Patient & Tab
  const [selectedPatientId, setSelectedPatientId] = useState<number>(0);
  const [modeTab, setModeTab] = useState<'bill' | 'advance'>('bill');

  // Bill Payment Form (supports Split Payments across multiple modes!)
  const [selectedBillId, setSelectedBillId] = useState<number>(0);
  const [paymentDate, setPaymentDate] = useState(getLocalTodayISO());
  const [paymentNotes, setPaymentNotes] = useState('');
  const [allowExcessAsAdvance, setAllowExcessAsAdvance] = useState(false);
  const [splits, setSplits] = useState<SplitRow[]>([
    { id: 1, amountRupees: '', paymentMode: 'UPI', referenceNumber: '' },
  ]);

  // Advance Payment Form
  const [advTreatmentId, setAdvTreatmentId] = useState<number | ''>('');
  const [advAmountRupees, setAdvAmountRupees] = useState('');
  const [advMode, setAdvMode] = useState<PaymentMode>('Cash');
  const [advRef, setAdvRef] = useState('');
  const [advDate, setAdvDate] = useState(getLocalTodayISO());
  const [advNotes, setAdvNotes] = useState('');

  // Patient Advances
  const [advances, setAdvances] = useState<{
    availablePayments: Payment[];
    summary: {
      originalAdvancePaise: number;
      allocatedAdvancePaise: number;
      refundedAdvancePaise: number;
      remainingAdvancePaise: number;
    };
  } | null>(null);

  // Allocate Advance Modal
  const [allocModalPayment, setAllocModalPayment] = useState<Payment | null>(null);
  const [allocBillId, setAllocBillId] = useState<number>(0);
  const [allocAmountRupees, setAllocAmountRupees] = useState('');
  const [allocDate, setAllocDate] = useState(getLocalTodayISO());

  // Refund Modal
  const [refundOpen, setRefundOpen] = useState(false);
  const [patientPayments, setPatientPayments] = useState<Payment[]>([]);
  const [refundForm, setRefundForm] = useState<RefundInput>({
    paymentId: 0,
    billId: null,
    refundDate: getLocalTodayISO(),
    amountPaise: 0,
    refundMode: 'Cash',
    refundSource: 'AllocatedBillPayment',
    referenceNumber: '',
    reason: '',
    notes: '',
  });
  const [refundRupees, setRefundRupees] = useState('');
  const [confirmRefundOpen, setConfirmRefundOpen] = useState(false);

  // Receipt Preview after payment
  const [latestReceipt, setLatestReceipt] = useState<Receipt | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadBase = useCallback(async () => {
    try {
      const [pts, bls, trs] = await Promise.all([
        window.clinicApi.patients.list(),
        window.clinicApi.bills.list({ onlyOutstanding: false }),
        window.clinicApi.treatments.list(),
      ]);
      setPatients(pts);
      setBills(bls);
      setTreatments(trs);
      if (!selectedPatientId && pts.length > 0) {
        setSelectedPatientId(pts[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load payment workspace');
    }
  }, [selectedPatientId, toast]);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  const loadPatientContext = useCallback(async () => {
    if (!selectedPatientId) {
      setAdvances(null);
      setPatientPayments([]);
      return;
    }
    try {
      const [advData, pays] = await Promise.all([
        window.clinicApi.payments.patientAdvances(selectedPatientId),
        window.clinicApi.payments.list({ patientId: selectedPatientId }),
      ]);
      setAdvances(advData);
      setPatientPayments(pays);

      const ptOutstandingBills = bills.filter(
        (b) => b.patientId === selectedPatientId && b.outstandingBalancePaise > 0
      );
      if (ptOutstandingBills.length > 0) {
        setSelectedBillId((prev) =>
          ptOutstandingBills.some((b) => b.id === prev) ? prev : ptOutstandingBills[0].id
        );
      } else {
        setSelectedBillId(0);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load patient advances');
    }
  }, [selectedPatientId, bills, toast]);

  useEffect(() => {
    loadPatientContext();
  }, [loadPatientContext]);

  const patientBills = bills.filter((b) => b.patientId === selectedPatientId);
  const outstandingBills = patientBills.filter((b) => b.outstandingBalancePaise > 0);
  const activeBill = patientBills.find((b) => b.id === selectedBillId) || null;
  const patientTreatments = treatments.filter((t) => t.patientId === selectedPatientId);

  const totalSplitPaise = splits.reduce(
    (sum, s) => sum + Math.max(0, Math.round(Number(s.amountRupees || 0) * 100)),
    0
  );

  const handleAddSplit = () => {
    setSplits((prev) => [
      ...prev,
      { id: Date.now(), amountRupees: '', paymentMode: 'Cash', referenceNumber: '' },
    ]);
  };

  const handleRemoveSplit = (id: number) => {
    if (splits.length <= 1) return;
    setSplits((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSubmitBillPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBill) {
      toast.error('Select a bill to pay.');
      return;
    }
    const validRows = splits.filter((s) => Number(s.amountRupees) > 0);
    if (validRows.length === 0) {
      toast.error('Enter a valid positive payment amount.');
      return;
    }

    setSubmitting(true);
    try {
      let lastPay: Payment | null = null;
      for (const row of validRows) {
        const amtPaise = Math.round(Number(row.amountRupees) * 100);
        lastPay = await window.clinicApi.payments.create({
          patientId: selectedPatientId,
          billId: activeBill.id,
          treatmentId: activeBill.treatmentId,
          paymentDate,
          amountPaise: amtPaise,
          paymentMode: row.paymentMode,
          paymentType: 'BillPayment',
          referenceNumber: row.referenceNumber,
          notes: paymentNotes,
          allowExcessAsAdvance,
        });
      }

      toast.success(
        `Recorded ${validRows.length} payment transaction(s) totalling ${formatMoney(totalSplitPaise, settings)}`
      );
      setSplits([{ id: Date.now(), amountRupees: '', paymentMode: 'UPI', referenceNumber: '' }]);
      setPaymentNotes('');
      setAllowExcessAsAdvance(false);

      if (lastPay?.receiptId) {
        const rc = await window.clinicApi.receipts.getByPayment(lastPay.id);
        if (rc) setLatestReceipt(rc);
      }

      await loadBase();
      await loadPatientContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) return;
    setSubmitting(true);
    try {
      const amtPaise = Math.round(Number(advAmountRupees) * 100);
      const pay = await window.clinicApi.payments.create({
        patientId: selectedPatientId,
        treatmentId: advTreatmentId ? Number(advTreatmentId) : null,
        paymentDate: advDate,
        amountPaise: amtPaise,
        paymentMode: advMode,
        paymentType: 'Advance',
        referenceNumber: advRef,
        notes: advNotes,
      });
      toast.success(`Recorded Advance Payment ${pay.transactionId}`);
      setAdvAmountRupees('');
      setAdvRef('');
      setAdvNotes('');
      const rc = await window.clinicApi.receipts.getByPayment(pay.id);
      if (rc) setLatestReceipt(rc);
      await loadBase();
      await loadPatientContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record advance payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAllocateAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocModalPayment || !allocBillId) return;
    try {
      await window.clinicApi.payments.allocateAdvance({
        paymentId: allocModalPayment.id,
        billId: allocBillId,
        amountPaise: Math.round(Number(allocAmountRupees) * 100),
        allocationDate: allocDate,
      });
      toast.success('Advance allocated to bill successfully');
      setAllocModalPayment(null);
      await loadBase();
      await loadPatientContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to allocate advance');
    }
  };

  const executeRefund = async () => {
    setConfirmRefundOpen(false);
    try {
      const rf = await window.clinicApi.payments.createRefund({
        ...refundForm,
        amountPaise: Math.round(Number(refundRupees) * 100),
      });
      toast.success(`Issued refund ${rf.refundCode}`);
      setRefundOpen(false);
      await loadBase();
      await loadPatientContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record refund');
    }
  };

  return (
    <div className="space-y-6">
      {/* Patient Selector Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex-1 min-w-[260px] max-w-md">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Select Patient</label>
          <select
            value={selectedPatientId}
            onChange={(e) => setSelectedPatientId(Number(e.target.value))}
            className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white font-medium focus:outline-none focus:border-teal-500"
          >
            <option value={0}>Choose Patient...</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.patientCode}) {p.outstandingBalancePaise > 0 ? `— Due ${formatMoney(p.outstandingBalancePaise, settings)}` : ''}
              </option>
            ))}
          </select>
        </div>

        {advances && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-violet-50 border border-violet-200">
              <div className="text-[11px] font-medium text-violet-700">Available Advance</div>
              <div className="text-base font-bold text-violet-900">
                {formatMoney(advances.summary.remainingAdvancePaise, settings)}
              </div>
            </div>
            <button
              onClick={() => {
                const firstPay = patientPayments[0];
                setRefundForm({
                  paymentId: firstPay?.id || 0,
                  billId: firstPay?.billId || null,
                  refundDate: getLocalTodayISO(),
                  amountPaise: 0,
                  refundMode: firstPay?.paymentMode || 'Cash',
                  refundSource: firstPay?.allocatedAmountPaise ? 'AllocatedBillPayment' : 'UnallocatedAdvance',
                  referenceNumber: '',
                  reason: '',
                  notes: '',
                });
                setRefundRupees('');
                setRefundOpen(true);
              }}
              disabled={patientPayments.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" /> Record Refund
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 cols: Payment Entry Card */}
        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="flex border-b border-slate-200 bg-slate-50/60 px-4 pt-3 gap-2">
            <button
              onClick={() => setModeTab('bill')}
              className={`px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-colors ${
                modeTab === 'bill'
                  ? 'border-teal-600 text-teal-800 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <CreditCard className="h-3.5 w-3.5 inline mr-1.5" />
              Pay Treatment Bill (Single / Split Modes)
            </button>
            <button
              onClick={() => setModeTab('advance')}
              className={`px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-colors ${
                modeTab === 'advance'
                  ? 'border-teal-600 text-teal-800 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Wallet className="h-3.5 w-3.5 inline mr-1.5" />
              Receive Advance Payment
            </button>
          </div>

          <div className="p-6">
            {modeTab === 'bill' ? (
              <form onSubmit={handleSubmitBillPayment} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Select Bill <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={selectedBillId}
                      onChange={(e) => setSelectedBillId(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                    >
                      <option value={0}>
                        {outstandingBills.length === 0 ? 'No outstanding bills' : 'Choose Bill...'}
                      </option>
                      {patientBills.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.billNumber} — {b.treatmentName} (Due: {formatMoney(b.outstandingBalancePaise, settings)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Payment Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      required
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>

                {activeBill && (
                  <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-500">Bill Total:</span>{' '}
                      <span className="font-bold text-slate-900">
                        {formatMoney(activeBill.effectiveBillAmountPaise, settings)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Already Paid:</span>{' '}
                      <span className="font-bold text-emerald-700">
                        {formatMoney(activeBill.totalPaidPaise, settings)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Remaining Outstanding:</span>{' '}
                      <span className="font-bold text-rose-600">
                        {formatMoney(activeBill.outstandingBalancePaise, settings)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Split Payment Rows */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Payment Breakdown (Add Split Modes if Needed)
                    </label>
                    <button
                      type="button"
                      onClick={handleAddSplit}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Split Mode
                    </button>
                  </div>

                  {splits.map((row, idx) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center bg-slate-50/70 p-3 rounded-xl border border-slate-200"
                    >
                      <div className="md:col-span-3">
                        <label className="block text-[11px] text-slate-500 mb-0.5">
                          Amount (₹) #{idx + 1}
                        </label>
                        <input
                          required
                          type="number"
                          min="1"
                          step="0.01"
                          value={row.amountRupees}
                          onChange={(e) =>
                            setSplits((prev) =>
                              prev.map((s) => (s.id === row.id ? { ...s, amountRupees: e.target.value } : s))
                            )
                          }
                          placeholder="0.00"
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Payment Mode</label>
                        <select
                          value={row.paymentMode}
                          onChange={(e) =>
                            setSplits((prev) =>
                              prev.map((s) =>
                                s.id === row.id ? { ...s, paymentMode: e.target.value as PaymentMode } : s
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                        >
                          {PAYMENT_MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-4">
                        <label className="block text-[11px] text-slate-500 mb-0.5">Reference No (UPI / Card)</label>
                        <input
                          type="text"
                          value={row.referenceNumber}
                          onChange={(e) =>
                            setSplits((prev) =>
                              prev.map((s) =>
                                s.id === row.id ? { ...s, referenceNumber: e.target.value } : s
                              )
                            )
                          }
                          placeholder="Optional ref..."
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                      <div className="md:col-span-1 flex justify-end pt-4">
                        <button
                          type="button"
                          disabled={splits.length <= 1}
                          onClick={() => handleRemoveSplit(row.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {activeBill && totalSplitPaise > activeBill.outstandingBalancePaise && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1.5">
                    <div className="font-semibold">
                      Entered amount ({formatMoney(totalSplitPaise, settings)}) exceeds bill outstanding (
                      {formatMoney(activeBill.outstandingBalancePaise, settings)}).
                    </div>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={allowExcessAsAdvance}
                        onChange={(e) => setAllowExcessAsAdvance(e.target.checked)}
                        className="rounded border-amber-400"
                      />
                      Record the excess as Patient Advance Balance
                    </label>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="Optional receipt notes..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <div className="text-sm">
                    Total Paying:{' '}
                    <span className="font-bold text-teal-800">{formatMoney(totalSplitPaise, settings)}</span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !activeBill}
                    className="px-6 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 shadow-sm"
                  >
                    {submitting ? 'Processing...' : 'Record Payment & Generate Receipt'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSubmitAdvance} className="space-y-4">
                <div className="rounded-xl bg-violet-50 border border-violet-200 p-3 text-xs text-violet-900">
                  Advance payments are stored as unallocated patient credit and can be allocated to any treatment bill once generated — without double-counting collection.
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Advance Date *</label>
                    <input
                      required
                      type="date"
                      value={advDate}
                      onChange={(e) => setAdvDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Advance Amount (₹) *</label>
                    <input
                      required
                      type="number"
                      min="1"
                      step="0.01"
                      value={advAmountRupees}
                      onChange={(e) => setAdvAmountRupees(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode *</label>
                    <select
                      value={advMode}
                      onChange={(e) => setAdvMode(e.target.value as PaymentMode)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Reference Number</label>
                    <input
                      type="text"
                      value={advRef}
                      onChange={(e) => setAdvRef(e.target.value)}
                      placeholder="UPI / Card / Bank Ref"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Intended Treatment (Optional)
                    </label>
                    <select
                      value={advTreatmentId}
                      onChange={(e) => setAdvTreatmentId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                    >
                      <option value="">General Patient Advance</option>
                      {patientTreatments.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.treatmentName} ({t.treatmentCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                    <input
                      type="text"
                      value={advNotes}
                      onChange={(e) => setAdvNotes(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={submitting || !selectedPatientId}
                    className="px-6 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700 disabled:opacity-50"
                  >
                    {submitting ? 'Saving...' : 'Receive Advance & Generate Receipt'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right Col: Available Advances & Quick Allocation */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Patient Advance Ledger</h3>
          </div>

          {advances && (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Original Advance</div>
                <div className="font-bold text-slate-900">
                  {formatMoney(advances.summary.originalAdvancePaise, settings)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Allocated</div>
                <div className="font-bold text-teal-700">
                  {formatMoney(advances.summary.allocatedAdvancePaise, settings)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Refunded</div>
                <div className="font-bold text-rose-600">
                  {formatMoney(advances.summary.refundedAdvancePaise, settings)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-violet-50 border border-violet-200">
                <div className="text-violet-700">Remaining</div>
                <div className="font-bold text-violet-900">
                  {formatMoney(advances.summary.remainingAdvancePaise, settings)}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-600 uppercase">Unallocated Balances</h4>
            {!advances || advances.availablePayments.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                No unallocated advance available for this patient.
              </p>
            ) : (
              advances.availablePayments.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl border border-violet-200 bg-violet-50/40 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-violet-800">{p.transactionId}</span>
                    <StatusBadge label={p.paymentMode} />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">{formatDate(p.paymentDate, settings)}</span>
                    <span className="font-bold text-violet-900">
                      Avail: {formatMoney(p.unallocatedAdvancePaise, settings)}
                    </span>
                  </div>
                  <button
                    disabled={outstandingBills.length === 0}
                    onClick={() => {
                      const firstBill = outstandingBills[0];
                      setAllocModalPayment(p);
                      setAllocBillId(firstBill?.id || 0);
                      const maxPaise = Math.min(
                        p.unallocatedAdvancePaise,
                        firstBill?.outstandingBalancePaise || 0
                      );
                      setAllocAmountRupees(String(maxPaise / 100));
                      setAllocDate(getLocalTodayISO());
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 disabled:opacity-40"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Allocate to Bill
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Allocate Advance Modal */}
      <Modal
        open={Boolean(allocModalPayment)}
        title={`Allocate Advance — ${allocModalPayment?.transactionId || ''}`}
        subtitle={`Available Advance: ${formatMoney(allocModalPayment?.unallocatedAdvancePaise || 0, settings)}`}
        onClose={() => setAllocModalPayment(null)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAllocateAdvance} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Target Bill *</label>
            <select
              required
              value={allocBillId}
              onChange={(e) => {
                const bid = Number(e.target.value);
                setAllocBillId(bid);
                const bill = outstandingBills.find((b) => b.id === bid);
                if (bill && allocModalPayment) {
                  setAllocAmountRupees(
                    String(
                      Math.min(allocModalPayment.unallocatedAdvancePaise, bill.outstandingBalancePaise) /
                        100
                    )
                  );
                }
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
            >
              {outstandingBills.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.billNumber} — {b.treatmentName} (Due: {formatMoney(b.outstandingBalancePaise, settings)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Amount to Allocate (₹) *</label>
            <input
              required
              type="number"
              min="1"
              step="0.01"
              value={allocAmountRupees}
              onChange={(e) => setAllocAmountRupees(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Allocation Date *</label>
            <input
              required
              type="date"
              value={allocDate}
              onChange={(e) => setAllocDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAllocModalPayment(null)}
              className="px-4 py-2 rounded-xl border text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold hover:bg-violet-700"
            >
              Allocate Advance
            </button>
          </div>
        </form>
      </Modal>

      {/* Refund Modal */}
      <Modal
        open={refundOpen}
        title="Record Payment Refund"
        subtitle="Refunds are logged as separate audit transactions without overwriting original payments."
        onClose={() => setRefundOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmRefundOpen(true);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Original Payment *</label>
            <select
              required
              value={refundForm.paymentId}
              onChange={(e) => {
                const pid = Number(e.target.value);
                const py = patientPayments.find((p) => p.id === pid);
                setRefundForm({
                  ...refundForm,
                  paymentId: pid,
                  billId: py?.billId || null,
                  refundMode: py?.paymentMode || 'Cash',
                  refundSource:
                    py && py.unallocatedAdvancePaise > 0 && py.allocatedAmountPaise === 0
                      ? 'UnallocatedAdvance'
                      : 'AllocatedBillPayment',
                });
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
            >
              {patientPayments.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.transactionId} — {formatMoney(p.amountPaise, settings)} ({p.paymentMode}) on{' '}
                  {formatDate(p.paymentDate, settings)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Refund Source</label>
              <select
                value={refundForm.refundSource}
                onChange={(e) =>
                  setRefundForm({
                    ...refundForm,
                    refundSource: e.target.value as RefundInput['refundSource'],
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="AllocatedBillPayment">Allocated Bill Payment</option>
                <option value="UnallocatedAdvance">Unallocated Advance</option>
              </select>
            </div>
            {refundForm.refundSource === 'AllocatedBillPayment' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bill *</label>
                <select
                  required
                  value={refundForm.billId ?? ''}
                  onChange={(e) =>
                    setRefundForm({
                      ...refundForm,
                      billId: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
                >
                  <option value="">Select Bill...</option>
                  {patientBills.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.billNumber} — {b.treatmentName}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Refund Date *</label>
              <input
                required
                type="date"
                value={refundForm.refundDate}
                onChange={(e) => setRefundForm({ ...refundForm, refundDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Refund Amount (₹) *</label>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={refundRupees}
                onChange={(e) => setRefundRupees(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Refund Mode *</label>
              <select
                value={refundForm.refundMode}
                onChange={(e) =>
                  setRefundForm({ ...refundForm, refundMode: e.target.value as PaymentMode })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reference No</label>
              <input
                type="text"
                value={refundForm.referenceNumber || ''}
                onChange={(e) => setRefundForm({ ...refundForm, referenceNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
            <input
              required
              type="text"
              value={refundForm.reason}
              onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
              placeholder="e.g. Treatment cancelled by patient"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRefundOpen(false)} className="px-4 py-2 rounded-xl border text-sm">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold">
              Issue Refund
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmRefundOpen}
        title="Confirm Refund Transaction"
        message={`Issue refund of ₹${refundRupees} (${refundForm.refundMode})?\nReason: ${refundForm.reason}`}
        confirmLabel="Confirm Refund"
        variant="danger"
        onConfirm={executeRefund}
        onCancel={() => setConfirmRefundOpen(false)}
      />

      <ReceiptPreviewModal
        receipt={latestReceipt}
        settings={settings}
        onClose={() => setLatestReceipt(null)}
      />
    </div>
  );
};
