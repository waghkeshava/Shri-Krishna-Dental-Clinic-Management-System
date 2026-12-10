import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus,
  Edit3,
  FilePlus2,
  ListChecks,
  Plus,
  Search,
  Stethoscope,
} from 'lucide-react';
import {
  ClinicSettings,
  Doctor,
  PatientWithFinancials,
  TREATMENT_STATUSES,
  Treatment,
  TreatmentInput,
  TreatmentStatus,
  TreatmentVisit,
  TreatmentVisitInput,
  VISIT_STATUSES,
} from '@shared/types';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatMoney, getLocalTodayISO } from '../utils/format';
import { useToast } from '../components/Toast';
import { NavKey } from '../components/Sidebar';

interface TreatmentsPageProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
  onNavigate: (page: NavKey) => void;
}

const COMMON_PROCEDURES = [
  'Root Canal Treatment',
  'Dental Cleaning (Scaling & Polishing)',
  'Tooth Extraction',
  'Dental Crown / Cap',
  'Composite Filling',
  'Dental Implant',
  'Orthodontic Consultation / Braces',
  'Denture / Prosthesis',
  'Consultation & X-Ray',
];

export const TreatmentsPage: React.FC<TreatmentsPageProps> = ({
  settings,
  onOpenPatient,
  onNavigate,
}) => {
  const toast = useToast();
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [patients, setPatients] = useState<PatientWithFinancials[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const [trModalOpen, setTrModalOpen] = useState(false);
  const [editingTr, setEditingTr] = useState<Treatment | null>(null);
  const [trForm, setTrForm] = useState<TreatmentInput>({
    patientId: 0,
    doctorId: null,
    doctorName: settings?.doctorName || 'Dr. Shanand Suresh Wagh',
    treatmentName: '',
    description: '',
    visitDate: getLocalTodayISO(),
    procedureDate: '',
    appointmentDate: '',
    appointmentTime: '',
    status: 'Planned',
    notes: '',
  });

  // Visits Manager Modal
  const [visitsTarget, setVisitsTarget] = useState<Treatment | null>(null);
  const [visits, setVisits] = useState<TreatmentVisit[]>([]);
  const [editingVisit, setEditingVisit] = useState<TreatmentVisit | null>(null);
  const [visitForm, setVisitForm] = useState<Omit<TreatmentVisitInput, 'treatmentId'>>({
    visitDate: getLocalTodayISO(),
    procedureDetails: '',
    doctorName: settings?.doctorName || 'Dr. Shanand Suresh Wagh',
    status: 'Planned',
    notes: '',
  });

  // Quick Generate Bill Modal from Treatment
  const [billTarget, setBillTarget] = useState<Treatment | null>(null);
  const [billAmountRupees, setBillAmountRupees] = useState('');
  const [billDiscountRupees, setBillDiscountRupees] = useState('0');
  const [billDate, setBillDate] = useState(getLocalTodayISO());
  const [billNotes, setBillNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [trList, ptList, docList] = await Promise.all([
        window.clinicApi.treatments.list({ search, status: statusFilter }),
        window.clinicApi.patients.list(),
        window.clinicApi.doctors.list(),
      ]);
      setTreatments(trList);
      setPatients(ptList);
      setDoctors(docList);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load treatments');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toast]);

  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load]);

  const openAddTreatment = () => {
    setEditingTr(null);
    setTrForm({
      patientId: patients[0]?.id || 0,
      doctorId: doctors[0]?.id || null,
      doctorName: doctors[0]?.name || settings?.doctorName || 'Dr. Shanand Suresh Wagh',
      treatmentName: '',
      description: '',
      visitDate: getLocalTodayISO(),
      procedureDate: '',
      appointmentDate: '',
      appointmentTime: '',
      status: 'Planned',
      notes: '',
    });
    setTrModalOpen(true);
  };

  const openEditTreatment = (t: Treatment) => {
    setEditingTr(t);
    setTrForm({
      patientId: t.patientId,
      doctorId: t.doctorId,
      doctorName: t.doctorName,
      treatmentName: t.treatmentName,
      description: t.description,
      visitDate: t.visitDate,
      procedureDate: t.procedureDate,
      appointmentDate: t.appointmentDate,
      appointmentTime: t.appointmentTime,
      status: t.status,
      notes: t.notes,
    });
    setTrModalOpen(true);
  };

  const handleSaveTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTr) {
        await window.clinicApi.treatments.update(editingTr.id, trForm);
        toast.success(`Updated treatment ${editingTr.treatmentCode}`);
      } else {
        const created = await window.clinicApi.treatments.create(trForm);
        toast.success(`Created treatment ${created.treatmentCode}`);
      }
      setTrModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save treatment');
    }
  };

  const openVisitsModal = async (t: Treatment) => {
    setVisitsTarget(t);
    setEditingVisit(null);
    setVisitForm({
      visitDate: getLocalTodayISO(),
      procedureDetails: '',
      doctorName: t.doctorName,
      status: 'Completed',
      notes: '',
    });
    try {
      const list = await window.clinicApi.treatments.listVisits(t.id);
      setVisits(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load visits');
    }
  };

  const handleSaveVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitsTarget) return;
    try {
      if (editingVisit) {
        await window.clinicApi.treatments.updateVisit(editingVisit.id, visitForm);
        toast.success(`Updated Visit #${editingVisit.visitNumber}`);
        setEditingVisit(null);
      } else {
        const v = await window.clinicApi.treatments.createVisit({
          treatmentId: visitsTarget.id,
          ...visitForm,
        });
        toast.success(`Added Visit #${v.visitNumber} (${v.visitCode})`);
      }
      setVisitForm({
        visitDate: getLocalTodayISO(),
        procedureDetails: '',
        doctorName: visitsTarget.doctorName,
        status: 'Planned',
        notes: '',
      });
      const updatedVisits = await window.clinicApi.treatments.listVisits(visitsTarget.id);
      setVisits(updatedVisits);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save visit');
    }
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billTarget) return;
    try {
      const amtPaise = Math.round(Number(billAmountRupees) * 100);
      const discPaise = Math.round(Number(billDiscountRupees || 0) * 100);
      const bill = await window.clinicApi.bills.create({
        patientId: billTarget.patientId,
        treatmentId: billTarget.id,
        billDate,
        treatmentAmountPaise: amtPaise,
        discountPaise: discPaise,
        notes: billNotes,
      });
      toast.success(`Generated bill ${bill.billNumber} for ${billTarget.treatmentName}`);
      setBillTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate bill');
    }
  };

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
              placeholder="Search treatment, ID, or patient..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-500"
          >
            <option value="All">All Statuses</option>
            {TREATMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={openAddTreatment}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          New Treatment
        </button>
      </div>

      {/* Treatments Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                <th className="text-left px-4 py-3 font-semibold">Treatment ID</th>
                <th className="text-left px-4 py-3 font-semibold">Patient</th>
                <th className="text-left px-4 py-3 font-semibold">Treatment Name</th>
                <th className="text-left px-4 py-3 font-semibold">Doctor</th>
                <th className="text-left px-4 py-3 font-semibold">Visit Date</th>
                <th className="text-center px-4 py-3 font-semibold">Visits</th>
                <th className="text-left px-4 py-3 font-semibold">Status</th>
                <th className="text-right px-4 py-3 font-semibold">Bill / Outstanding</th>
                <th className="text-right px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && treatments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    Loading treatments...
                  </td>
                </tr>
              ) : treatments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    No treatments found. Add a treatment to begin tracking procedures and visits.
                  </td>
                </tr>
              ) : (
                treatments.map((t) => (
                  <tr key={t.id} className="hover:bg-teal-50/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">
                      {t.treatmentCode}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onOpenPatient(t.patientId)}
                        className="font-semibold text-slate-900 hover:text-teal-700 text-left"
                      >
                        {t.patientName}
                      </button>
                      <div className="text-xs text-slate-400 font-mono">{t.patientCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{t.treatmentName}</div>
                      {t.description && (
                        <div className="text-xs text-slate-500 truncate max-w-xs">{t.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{t.doctorName}</td>
                    <td className="px-4 py-3 text-slate-600 text-xs">
                      {formatDate(t.visitDate || t.procedureDate, settings)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => openVisitsModal(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold hover:bg-sky-100"
                      >
                        <ListChecks className="h-3.5 w-3.5" />
                        {t.visitCount ?? 0} Visit(s)
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={t.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {t.billId ? (
                        <div>
                          <div className="text-xs font-mono text-slate-500">{t.billNumber}</div>
                          <div className="text-xs font-semibold text-slate-800">
                            {formatMoney(t.finalAmountPaise ?? 0, settings)}
                          </div>
                          {(t.outstandingPaise ?? 0) > 0 && (
                            <div className="text-[11px] font-semibold text-rose-600">
                              Due: {formatMoney(t.outstandingPaise ?? 0, settings)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setBillTarget(t);
                            setBillAmountRupees('');
                            setBillDiscountRupees('0');
                            setBillDate(getLocalTodayISO());
                            setBillNotes('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 text-xs font-semibold hover:bg-teal-100"
                        >
                          <FilePlus2 className="h-3.5 w-3.5" /> Create Bill
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openVisitsModal(t)}
                          className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50"
                          title="Manage Multi-Visit Timeline"
                        >
                          <CalendarPlus className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => openEditTreatment(t)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          title="Edit Treatment"
                        >
                          <Edit3 className="h-4 w-4" />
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

      {/* Add / Edit Treatment Modal */}
      <Modal
        open={trModalOpen}
        title={editingTr ? `Edit Treatment — ${editingTr.treatmentCode}` : 'New Treatment'}
        subtitle="Each treatment maintains independent visits, billing, and payment records."
        onClose={() => setTrModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveTreatment} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Patient <span className="text-rose-500">*</span>
              </label>
              <select
                required
                disabled={Boolean(editingTr)}
                value={trForm.patientId}
                onChange={(e) => setTrForm({ ...trForm, patientId: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white disabled:bg-slate-100 focus:outline-none focus:border-teal-500"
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Doctor</label>
              <select
                value={trForm.doctorName || ''}
                onChange={(e) => {
                  const doc = doctors.find((d) => d.name === e.target.value);
                  setTrForm({ ...trForm, doctorName: e.target.value, doctorId: doc?.id || null });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-500"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Treatment Name <span className="text-rose-500">*</span>
              </label>
              <input
                required
                list="common-procedures"
                type="text"
                value={trForm.treatmentName}
                onChange={(e) => setTrForm({ ...trForm, treatmentName: e.target.value })}
                placeholder="e.g. Root Canal Treatment"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
              <datalist id="common-procedures">
                {COMMON_PROCEDURES.map((proc) => (
                  <option key={proc} value={proc} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Treatment Status</label>
              <select
                value={trForm.status}
                onChange={(e) => setTrForm({ ...trForm, status: e.target.value as TreatmentStatus })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-500"
              >
                {TREATMENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Visit Date</label>
              <input
                type="date"
                value={trForm.visitDate || ''}
                onChange={(e) => setTrForm({ ...trForm, visitDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Procedure Date</label>
              <input
                type="date"
                value={trForm.procedureDate || ''}
                onChange={(e) => setTrForm({ ...trForm, procedureDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Follow-up Appointment Date</label>
              <input
                type="date"
                value={trForm.appointmentDate || ''}
                onChange={(e) => setTrForm({ ...trForm, appointmentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Tooth Number</label>
            <textarea
              rows={2}
              value={trForm.description || ''}
              onChange={(e) => setTrForm({ ...trForm, description: e.target.value })}
              placeholder="Tooth #36, clinical findings, planned steps..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={trForm.notes || ''}
              onChange={(e) => setTrForm({ ...trForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setTrModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700"
            >
              <Stethoscope className="h-4 w-4" />
              {editingTr ? 'Update Treatment' : 'Save Treatment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Multi-Visit Management Modal */}
      <Modal
        open={Boolean(visitsTarget)}
        title={`Treatment Visits — ${visitsTarget?.treatmentName || ''}`}
        subtitle={`${visitsTarget?.treatmentCode || ''} • ${visitsTarget?.patientName || ''} (Previous visit records are preserved)`}
        onClose={() => setVisitsTarget(null)}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-5">
          {/* Visit History List */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
              Recorded Visits ({visits.length})
            </h4>
            {visits.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                No visits recorded yet. Add Visit #1 below.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {visits.map((v) => (
                  <div
                    key={v.id}
                    className="border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-3 bg-slate-50/50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-teal-800">Visit {v.visitNumber}</span>
                        <span className="font-mono text-[11px] text-slate-400">{v.visitCode}</span>
                        <span className="text-xs font-medium text-slate-700">
                          {formatDate(v.visitDate, settings)}
                        </span>
                        <StatusBadge label={v.status} />
                      </div>
                      <p className="text-sm text-slate-800 mt-1">{v.procedureDetails}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Doctor: {v.doctorName} {v.notes ? `• ${v.notes}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVisit(v);
                        setVisitForm({
                          visitDate: v.visitDate,
                          procedureDetails: v.procedureDetails,
                          doctorName: v.doctorName,
                          status: v.status,
                          notes: v.notes,
                        });
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-teal-700 border border-transparent hover:border-slate-200"
                      title="Edit This Visit"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add / Edit Visit Form */}
          <form onSubmit={handleSaveVisit} className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-teal-700">
                {editingVisit ? `Edit Visit #${editingVisit.visitNumber}` : `Add New Visit #${visits.length + 1}`}
              </h4>
              {editingVisit && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingVisit(null);
                    setVisitForm({
                      visitDate: getLocalTodayISO(),
                      procedureDetails: '',
                      doctorName: visitsTarget?.doctorName || '',
                      status: 'Planned',
                      notes: '',
                    });
                  }}
                  className="text-xs text-slate-500 hover:underline"
                >
                  Cancel Edit (Add New Instead)
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Visit Date *</label>
                <input
                  required
                  type="date"
                  value={visitForm.visitDate}
                  onChange={(e) => setVisitForm({ ...visitForm, visitDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Doctor</label>
                <select
                  value={visitForm.doctorName || ''}
                  onChange={(e) => setVisitForm({ ...visitForm, doctorName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-500"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Visit Status</label>
                <select
                  value={visitForm.status}
                  onChange={(e) =>
                    setVisitForm({ ...visitForm, status: e.target.value as TreatmentVisitInput['status'] })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-500"
                >
                  {VISIT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Procedure Details *</label>
              <input
                required
                type="text"
                value={visitForm.procedureDetails}
                onChange={(e) => setVisitForm({ ...visitForm, procedureDetails: e.target.value })}
                placeholder="e.g. Access opening & BMP completed, calcium hydroxide dressing placed"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Visit Notes</label>
              <input
                type="text"
                value={visitForm.notes || ''}
                onChange={(e) => setVisitForm({ ...visitForm, notes: e.target.value })}
                placeholder="Optional clinical remarks..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700"
              >
                <Plus className="h-4 w-4" />
                {editingVisit ? 'Update Visit' : 'Add Visit'}
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Generate Bill Modal */}
      <Modal
        open={Boolean(billTarget)}
        title={`Generate Bill — ${billTarget?.treatmentName || ''}`}
        subtitle={`Patient: ${billTarget?.patientName || ''} • Treatment ID: ${billTarget?.treatmentCode || ''}`}
        onClose={() => setBillTarget(null)}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateBill} className="space-y-4">
          <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs text-sky-900">
            Every treatment receives its own independent bill. Previous unpaid balances from other treatments are never merged here.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bill Date *</label>
              <input
                required
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Treatment Amount (₹) *</label>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={billAmountRupees}
                onChange={(e) => setBillAmountRupees(e.target.value)}
                placeholder="e.g. 8000"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Discount (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={billDiscountRupees}
                onChange={(e) => setBillDiscountRupees(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
            <div className="rounded-xl bg-teal-50 border border-teal-200 px-3 py-2 flex flex-col justify-center">
              <span className="text-[11px] font-semibold text-teal-700">Final Bill Amount</span>
              <span className="text-base font-bold text-teal-900">
                {formatMoney(
                  Math.max(0, Math.round((Number(billAmountRupees || 0) - Number(billDiscountRupees || 0)) * 100)),
                  settings
                )}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={billNotes}
              onChange={(e) => setBillNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setBillTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700"
            >
              Generate Bill
            </button>
          </div>
          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setBillTarget(null);
                onNavigate('billing');
              }}
              className="text-xs text-teal-700 hover:underline"
            >
              Go to Billing Module
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
