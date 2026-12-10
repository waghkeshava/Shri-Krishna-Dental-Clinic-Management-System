import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Filter, RotateCcw } from 'lucide-react';
import {
  ClinicSettings,
  DailyTreatmentRecord,
  Doctor,
  TREATMENT_STATUSES,
} from '@shared/types';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatMoney, getLocalTodayISO } from '../utils/format';
import { NavKey } from '../components/Sidebar';
import { useToast } from '../components/Toast';

interface DailyRecordsPageProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
  onNavigate: (page: NavKey) => void;
}

export const DailyRecordsPage: React.FC<DailyRecordsPageProps> = ({
  settings,
  onOpenPatient,
  onNavigate,
}) => {
  const toast = useToast();
  const [records, setRecords] = useState<DailyTreatmentRecord[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);

  const [date, setDate] = useState(getLocalTodayISO());
  const [patientQuery, setPatientQuery] = useState('');
  const [treatmentQuery, setTreatmentQuery] = useState('');
  const [doctorName, setDoctorName] = useState('All');
  const [treatmentStatus, setTreatmentStatus] = useState('All');
  const [paymentStatus, setPaymentStatus] = useState('All');

  const load = useCallback(async () => {
    try {
      const [rows, docs] = await Promise.all([
        window.clinicApi.treatments.listDailyRecords({
          date: date || undefined,
          patientQuery: patientQuery || undefined,
          treatmentQuery: treatmentQuery || undefined,
          doctorName,
          treatmentStatus,
          paymentStatus,
        }),
        window.clinicApi.doctors.list(),
      ]);
      setRecords(rows);
      setDoctors(docs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load daily treatment records');
    }
  }, [date, patientQuery, treatmentQuery, doctorName, treatmentStatus, paymentStatus, toast]);

  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load]);

  const resetFilters = () => {
    setDate('');
    setPatientQuery('');
    setTreatmentQuery('');
    setDoctorName('All');
    setTreatmentStatus('All');
    setPaymentStatus('All');
  };

  return (
    <div className="space-y-5">
      {/* Multi-Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
            <Filter className="h-4 w-4 text-teal-600" />
            Filter Daily Clinic Activities
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDate(getLocalTodayISO())}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Today Only
            </button>
            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Show All Dates
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Visit Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Patient Name / ID</label>
            <input
              type="text"
              value={patientQuery}
              onChange={(e) => setPatientQuery(e.target.value)}
              placeholder="Name or SKDC-P-..."
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Treatment</label>
            <input
              type="text"
              value={treatmentQuery}
              onChange={(e) => setTreatmentQuery(e.target.value)}
              placeholder="Name or ID..."
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Doctor</label>
            <select
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value="All">All Doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Treatment Status</label>
            <select
              value={treatmentStatus}
              onChange={(e) => setTreatmentStatus(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value="All">All</option>
              {TREATMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Payment Status</label>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white"
            >
              <option value="All">All</option>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Unbilled">Unbilled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Consolidated Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                <th className="text-left px-4 py-3 font-semibold">Patient</th>
                <th className="text-left px-4 py-3 font-semibold">Treatment ID</th>
                <th className="text-left px-4 py-3 font-semibold">Treatment Name</th>
                <th className="text-left px-4 py-3 font-semibold">Visit Date</th>
                <th className="text-left px-4 py-3 font-semibold">Doctor</th>
                <th className="text-left px-4 py-3 font-semibold">Status</th>
                <th className="text-right px-4 py-3 font-semibold">Bill Amount</th>
                <th className="text-right px-4 py-3 font-semibold">Paid Amount</th>
                <th className="text-right px-4 py-3 font-semibold">Outstanding</th>
                <th className="text-right px-4 py-3 font-semibold">Quick Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center text-slate-400">
                    No treatment records match the selected filters.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.treatmentId} className="hover:bg-teal-50/30">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onOpenPatient(r.patientId)}
                        className="font-semibold text-slate-900 hover:text-teal-700 text-left"
                      >
                        {r.patientName}
                      </button>
                      <div className="text-xs font-mono text-slate-400">{r.patientCode}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">
                      {r.treatmentCode}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{r.treatmentName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{formatDate(r.visitDate, settings)}</td>
                    <td className="px-4 py-3 text-slate-600">{r.doctorName}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge label={r.treatmentStatus} />
                        <StatusBadge label={r.paymentStatus} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {r.billId ? formatMoney(r.billAmountPaise, settings) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-emerald-700">
                      {r.billId ? formatMoney(r.paidAmountPaise, settings) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-rose-600">
                      {r.billId ? formatMoney(r.outstandingAmountPaise, settings) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onOpenPatient(r.patientId)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
                          title="Open Patient Profile"
                        >
                          Profile <ExternalLink className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => onNavigate(r.billId ? 'payments' : 'billing')}
                          className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-xs font-medium text-teal-700"
                        >
                          {r.billId ? 'Pay' : 'Bill'}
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
    </div>
  );
};
