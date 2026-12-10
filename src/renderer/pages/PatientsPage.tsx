import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Edit3,
  Eye,
  Plus,
  Search,
  UserPlus,
} from 'lucide-react';
import {
  ClinicSettings,
  DuplicatePatientMatch,
  PatientInput,
  PatientWithFinancials,
} from '@shared/types';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { formatDate, formatMoney } from '../utils/format';
import { useToast } from '../components/Toast';

interface PatientsPageProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
}

const EMPTY_FORM: PatientInput = {
  name: '',
  mobile: '',
  age: null,
  dob: '',
  gender: 'Male',
  address: '',
  email: '',
  medicalHistory: '',
  allergies: '',
  notes: '',
};

export const PatientsPage: React.FC<PatientsPageProps> = ({ settings, onOpenPatient }) => {
  const toast = useToast();
  const [patients, setPatients] = useState<PatientWithFinancials[]>([]);
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PatientWithFinancials | null>(null);
  const [form, setForm] = useState<PatientInput>(EMPTY_FORM);
  const [duplicates, setDuplicates] = useState<DuplicatePatientMatch[]>([]);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [saving, setSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<PatientWithFinancials | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await window.clinicApi.patients.list({ search, includeArchived });
      setPatients(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load patients');
    } finally {
      setLoading(false);
    }
  }, [search, includeArchived, toast]);

  useEffect(() => {
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [load]);

  // Live duplicate check while adding a patient
  useEffect(() => {
    if (!modalOpen || editing) {
      setDuplicates([]);
      return;
    }
    if (!form.mobile?.trim() && !form.email?.trim() && !(form.name.trim() && form.dob)) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      window.clinicApi.patients
        .checkDuplicates({
          name: form.name,
          mobile: form.mobile,
          dob: form.dob,
          email: form.email,
        })
        .then(setDuplicates)
        .catch(() => setDuplicates([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [modalOpen, editing, form.name, form.mobile, form.dob, form.email]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDuplicates([]);
    setAllowDuplicate(false);
    setModalOpen(true);
  };

  const openEdit = (p: PatientWithFinancials) => {
    setEditing(p);
    setForm({
      name: p.name,
      mobile: p.mobile,
      age: p.age,
      dob: p.dob,
      gender: p.gender || 'Male',
      address: p.address,
      email: p.email,
      medicalHistory: p.medicalHistory,
      allergies: p.allergies,
      notes: p.notes,
    });
    setDuplicates([]);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await window.clinicApi.patients.update(editing.id, form);
        toast.success(`Updated patient ${form.name}`);
      } else {
        const created = await window.clinicApi.patients.create(form, { allowDuplicate });
        toast.success(`Registered patient ${created.name} (${created.patientCode})`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save patient');
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    try {
      const nextState = !archiveTarget.isArchived;
      await window.clinicApi.patients.archive(archiveTarget.id, nextState);
      toast.success(
        `${nextState ? 'Archived' : 'Restored'} patient ${archiveTarget.name} (${archiveTarget.patientCode})`
      );
      setArchiveTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update patient archive status');
      setArchiveTarget(null);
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
              placeholder="Search by Patient Name, Mobile Number, or Patient ID..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-500"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Show Archived
          </label>
        </div>

        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 shadow-sm transition-colors"
        >
          <UserPlus className="h-4 w-4" />
          Add New Patient
        </button>
      </div>

      {/* Patient Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs uppercase tracking-wider">
                <th className="text-left px-4 py-3 font-semibold">Patient ID</th>
                <th className="text-left px-4 py-3 font-semibold">Patient Name</th>
                <th className="text-left px-4 py-3 font-semibold">Mobile</th>
                <th className="text-left px-4 py-3 font-semibold">Age / Gender</th>
                <th className="text-left px-4 py-3 font-semibold">Registered</th>
                <th className="text-right px-4 py-3 font-semibold">Total Billed</th>
                <th className="text-right px-4 py-3 font-semibold">Total Paid</th>
                <th className="text-right px-4 py-3 font-semibold">Outstanding</th>
                <th className="text-right px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && patients.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    Loading patients...
                  </td>
                </tr>
              ) : patients.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    No patients found. Click &ldquo;Add New Patient&rdquo; to register your first patient.
                  </td>
                </tr>
              ) : (
                patients.map((p) => (
                  <tr
                    key={p.id}
                    className={`hover:bg-teal-50/30 transition-colors ${p.isArchived ? 'opacity-60 bg-slate-50/50' : ''}`}
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-teal-700">
                      {p.patientCode}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => onOpenPatient(p.id)}
                        className="font-semibold text-slate-900 hover:text-teal-700 text-left"
                      >
                        {p.name}
                      </button>
                      {p.allergies && (
                        <span className="ml-2 inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded">
                          Allergy
                        </span>
                      )}
                      {p.isArchived && (
                        <span className="ml-2 inline-block px-1.5 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-700 rounded">
                          Archived
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.mobile || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.age !== null ? `${p.age} yrs` : '—'} {p.gender ? `• ${p.gender}` : ''}
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-xs">
                      {formatDate(p.createdAt.slice(0, 10), settings)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-800">
                      {formatMoney(p.totalBilledPaise, settings)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-emerald-700">
                      {formatMoney(p.totalPaidPaise, settings)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      <span className={p.outstandingBalancePaise > 0 ? 'text-rose-600' : 'text-slate-500'}>
                        {formatMoney(p.outstandingBalancePaise, settings)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onOpenPatient(p.id)}
                          className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50"
                          title="View Patient Profile"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => openEdit(p)}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                          title="Edit Patient"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setArchiveTarget(p)}
                          className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                          title={p.isArchived ? 'Restore Patient' : 'Archive Patient'}
                        >
                          {p.isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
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

      {/* Add / Edit Patient Modal */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit Patient — ${editing.patientCode}` : 'Register New Patient'}
        subtitle={
          editing
            ? 'Update patient demographics and clinical notes.'
            : 'Patient ID and Registration Date are assigned automatically.'
        }
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {duplicates.length > 0 && !editing && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 flex-1">
                  <div className="font-bold">Existing Matching Patient Detected!</div>
                  <p className="mt-0.5">
                    To avoid duplicate patient profiles, please review the matching record(s) below before creating a new patient:
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {duplicates.map((d) => (
                      <div
                        key={d.patient.id}
                        className="flex items-center justify-between bg-white border border-amber-200 rounded-lg px-3 py-2"
                      >
                        <div>
                          <span className="font-semibold">{d.patient.name}</span> ({d.patient.patientCode}) &bull;{' '}
                          <span className="text-amber-700">{d.matchReason}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setModalOpen(false);
                            onOpenPatient(d.patient.id);
                          }}
                          className="px-2.5 py-1 rounded-md bg-teal-600 text-white font-semibold hover:bg-teal-700"
                        >
                          Open Existing Profile
                        </button>
                      </div>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-2 mt-2.5 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowDuplicate}
                      onChange={(e) => setAllowDuplicate(e.target.checked)}
                      className="rounded border-amber-400 text-amber-600"
                    />
                    Confirm this is a different person (e.g., family member sharing mobile) and allow creation
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Patient Name <span className="text-rose-500">*</span>
              </label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full name"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
              <input
                type="text"
                value={form.mobile || ''}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="e.g. 9876543210"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Age (Years)</label>
              <input
                type="number"
                min={0}
                max={130}
                value={form.age ?? ''}
                onChange={(e) =>
                  setForm({ ...form, age: e.target.value === '' ? null : Number(e.target.value) })
                }
                placeholder="e.g. 34"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                value={form.dob || ''}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
              <select
                value={form.gender || 'Male'}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 bg-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="patient@example.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={form.address || ''}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street, City, PIN"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Medical History</label>
              <textarea
                rows={2}
                value={form.medicalHistory || ''}
                onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })}
                placeholder="Diabetes, Hypertension, Cardiac history..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Allergies</label>
              <textarea
                rows={2}
                value={form.allergies || ''}
                onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                placeholder="Drug or material allergies (e.g. Penicillin, Latex)"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Notes</label>
            <textarea
              rows={2}
              value={form.notes || ''}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Additional notes..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || (duplicates.length > 0 && !editing && !allowDuplicate)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Patient'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.isArchived ? 'Restore Archived Patient' : 'Archive Patient Record'}
        message={
          archiveTarget?.isArchived
            ? `Restore ${archiveTarget.name} (${archiveTarget.patientCode}) to active patients?`
            : `Archive ${archiveTarget?.name} (${archiveTarget?.patientCode})?\n\nHistorical treatments, bills, and payment records remain permanently preserved.`
        }
        confirmLabel={archiveTarget?.isArchived ? 'Restore Patient' : 'Archive Patient'}
        variant={archiveTarget?.isArchived ? 'primary' : 'warning'}
        onConfirm={handleArchiveConfirm}
        onCancel={() => setArchiveTarget(null)}
      />
    </div>
  );
};
