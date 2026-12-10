import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  RefreshCw,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  Appointment,
  AppointmentConflict,
  AppointmentInput,
  ClinicSettings,
  Doctor,
  PatientWithFinancials,
  Treatment,
} from '@shared/types';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatTime12h, getLocalTodayISO } from '../utils/format';
import { useToast } from '../components/Toast';

interface AppointmentsPageProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
}

type CalendarView = 'daily' | 'weekly' | 'monthly';

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return getLocalTodayISO(dt);
}

function getWeekBounds(anchorIso: string): { start: string; end: string; days: string[] } {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayOfWeek = dt.getDay(); // 0 Sun..6 Sat
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const startDt = new Date(dt);
  startDt.setDate(dt.getDate() + mondayOffset);
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(startDt);
    cur.setDate(startDt.getDate() + i);
    days.push(getLocalTodayISO(cur));
  }
  return { start: days[0], end: days[6], days };
}

function getMonthGrid(anchorIso: string): { start: string; end: string; cells: (string | null)[] } {
  const [y, m] = anchorIso.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const last = new Date(y, m, 0);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const cells: (string | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let day = 1; day <= last.getDate(); day++) {
    cells.push(`${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }
  return {
    start: getLocalTodayISO(first),
    end: getLocalTodayISO(last),
    cells,
  };
}

export const AppointmentsPage: React.FC<AppointmentsPageProps> = ({
  settings,
  onOpenPatient,
}) => {
  const toast = useToast();
  const [view, setView] = useState<CalendarView>('daily');
  const [anchorDate, setAnchorDate] = useState(getLocalTodayISO());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<PatientWithFinancials[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);

  // Create Appointment Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<AppointmentInput>({
    patientId: 0,
    treatmentId: null,
    doctorId: null,
    doctorName: settings?.doctorName || 'Dr. Shanand Suresh Wagh',
    appointmentDate: getLocalTodayISO(),
    appointmentTime: '10:00',
    durationMinutes: 30,
    notes: '',
  });
  const [conflicts, setConflicts] = useState<AppointmentConflict[]>([]);
  const [allowConflict, setAllowConflict] = useState(false);

  // Reschedule Modal
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [reschedDate, setReschedDate] = useState(getLocalTodayISO());
  const [reschedTime, setReschedTime] = useState('10:00');
  const [reschedNotes, setReschedNotes] = useState('');
  const [reschedConflicts, setReschedConflicts] = useState<AppointmentConflict[]>([]);
  const [allowReschedConflict, setAllowReschedConflict] = useState(false);

  // Cancel Confirm
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const getBounds = useCallback(() => {
    if (view === 'daily') return { startDate: anchorDate, endDate: anchorDate };
    if (view === 'weekly') {
      const wb = getWeekBounds(anchorDate);
      return { startDate: wb.start, endDate: wb.end };
    }
    const mg = getMonthGrid(anchorDate);
    return { startDate: mg.start, endDate: mg.end };
  }, [view, anchorDate]);

  const load = useCallback(async () => {
    try {
      const bounds = getBounds();
      const [appts, pts, trs, docs] = await Promise.all([
        window.clinicApi.appointments.list(bounds),
        window.clinicApi.patients.list(),
        window.clinicApi.treatments.list(),
        window.clinicApi.doctors.list(),
      ]);
      setAppointments(appts);
      setPatients(pts);
      setTreatments(trs);
      setDoctors(docs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load appointments');
    }
  }, [getBounds, toast]);

  useEffect(() => {
    load();
  }, [load]);

  // Conflict detection when creating
  useEffect(() => {
    if (!createOpen || !form.appointmentDate || !form.appointmentTime || !form.doctorName) {
      setConflicts([]);
      return;
    }
    window.clinicApi.appointments
      .checkConflicts({
        appointmentDate: form.appointmentDate,
        appointmentTime: form.appointmentTime,
        durationMinutes: form.durationMinutes,
        doctorName: form.doctorName,
      })
      .then(setConflicts)
      .catch(() => setConflicts([]));
  }, [createOpen, form.appointmentDate, form.appointmentTime, form.durationMinutes, form.doctorName]);

  // Conflict detection when rescheduling
  useEffect(() => {
    if (!rescheduleTarget || !reschedDate || !reschedTime) {
      setReschedConflicts([]);
      return;
    }
    window.clinicApi.appointments
      .checkConflicts(
        {
          appointmentDate: reschedDate,
          appointmentTime: reschedTime,
          durationMinutes: rescheduleTarget.durationMinutes,
          doctorName: rescheduleTarget.doctorName,
        },
        rescheduleTarget.id
      )
      .then(setReschedConflicts)
      .catch(() => setReschedConflicts([]));
  }, [rescheduleTarget, reschedDate, reschedTime]);

  const openCreateModal = (dateOverride?: string) => {
    setForm({
      patientId: patients[0]?.id || 0,
      treatmentId: null,
      doctorId: doctors[0]?.id || null,
      doctorName: doctors[0]?.name || settings?.doctorName || 'Dr. Shanand Suresh Wagh',
      appointmentDate: dateOverride || anchorDate,
      appointmentTime: '10:00',
      durationMinutes: 30,
      notes: '',
    });
    setAllowConflict(false);
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await window.clinicApi.appointments.create(form, { allowConflict });
      toast.success(`Scheduled ${created.appointmentCode} for ${created.patientName}`);
      setCreateOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to schedule appointment');
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    try {
      const next = await window.clinicApi.appointments.reschedule(rescheduleTarget.id, {
        appointmentDate: reschedDate,
        appointmentTime: reschedTime,
        notes: reschedNotes,
        allowConflict: allowReschedConflict,
      });
      toast.success(
        `Rescheduled ${rescheduleTarget.appointmentCode} -> ${next.appointmentCode} (prior record preserved)`
      );
      setRescheduleTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reschedule appointment');
    }
  };

  const handleStatusChange = async (id: number, status: Appointment['status'], reason?: string) => {
    try {
      await window.clinicApi.appointments.updateStatus(id, status, reason);
      toast.success(`Appointment marked as ${status}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const stepPeriod = (dir: -1 | 1) => {
    if (view === 'daily') setAnchorDate(addDays(anchorDate, dir));
    else if (view === 'weekly') setAnchorDate(addDays(anchorDate, dir * 7));
    else {
      const [y, m] = anchorDate.split('-').map(Number);
      const dt = new Date(y, m - 1 + dir, 1);
      setAnchorDate(getLocalTodayISO(dt));
    }
  };

  const patientTreatments = treatments.filter((t) => t.patientId === form.patientId);
  const weekBounds = getWeekBounds(anchorDate);
  const monthGrid = getMonthGrid(anchorDate);

  const [ay, am] = anchorDate.split('-').map(Number);
  const monthTitle = new Date(ay, am - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-5">
      {/* Top Calendar Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(['daily', 'weekly', 'monthly'] as CalendarView[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  view === v ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 ml-2">
            <button
              onClick={() => stepPeriod(-1)}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value || getLocalTodayISO())}
              className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-500"
            />
            <button
              onClick={() => stepPeriod(1)}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => setAnchorDate(getLocalTodayISO())}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
            >
              Today
            </button>
          </div>
        </div>

        <button
          onClick={() => openCreateModal()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          New Appointment
        </button>
      </div>

      {/* Daily View */}
      {view === 'daily' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-teal-600" />
              <span className="text-sm font-semibold text-slate-800">
                Schedule for {formatDate(anchorDate, settings)}
              </span>
            </div>
            <span className="text-xs text-slate-500">{appointments.length} appointment(s)</span>
          </div>

          {appointments.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              No appointments on {formatDate(anchorDate, settings)}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {appointments.map((a) => (
                <div key={a.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/60">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-center shrink-0 min-w-[92px]">
                      <div className="text-sm font-bold text-sky-800">{formatTime12h(a.appointmentTime)}</div>
                      <div className="text-[11px] text-sky-600 flex items-center justify-center gap-1 mt-0.5">
                        <Clock className="h-3 w-3" /> {a.durationMinutes}m
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() => onOpenPatient(a.patientId)}
                          className="text-sm font-bold text-slate-900 hover:text-teal-700"
                        >
                          {a.patientName}
                        </button>
                        <span className="font-mono text-xs text-slate-400">{a.appointmentCode}</span>
                        <StatusBadge label={a.status} />
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {a.treatmentName || 'General Dental Consultation'} &bull; {a.doctorName}
                        {a.patientMobile ? ` • ${a.patientMobile}` : ''}
                      </p>
                      {a.notes && <p className="text-xs text-slate-500 mt-0.5">Notes: {a.notes}</p>}
                      {a.cancelReason && (
                        <p className="text-xs text-rose-600 mt-0.5">Cancel Reason: {a.cancelReason}</p>
                      )}
                    </div>
                  </div>

                  {a.status === 'Scheduled' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => handleStatusChange(a.id, 'Completed')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
                      >
                        <Check className="h-3.5 w-3.5" /> Complete
                      </button>
                      <button
                        onClick={() => {
                          setRescheduleTarget(a);
                          setReschedDate(a.appointmentDate);
                          setReschedTime(a.appointmentTime);
                          setReschedNotes(a.notes);
                          setAllowReschedConflict(false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold hover:bg-sky-100"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Reschedule
                      </button>
                      <button
                        onClick={() => handleStatusChange(a.id, 'No-Show')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold hover:bg-amber-100"
                      >
                        <UserX className="h-3.5 w-3.5" /> No-Show
                      </button>
                      <button
                        onClick={() => {
                          setCancelTarget(a);
                          setCancelReason('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Weekly Calendar View */}
      {view === 'weekly' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 text-sm font-semibold text-slate-800">
            Week: {formatDate(weekBounds.start, settings)} to {formatDate(weekBounds.end, settings)}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-7 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {weekBounds.days.map((dayIso) => {
              const dayAppts = appointments.filter((a) => a.appointmentDate === dayIso);
              const isToday = dayIso === getLocalTodayISO();
              const [dy, dm, dd] = dayIso.split('-').map(Number);
              const dayName = new Date(dy, dm - 1, dd).toLocaleDateString('en-IN', { weekday: 'short' });
              return (
                <div key={dayIso} className="min-h-[260px] flex flex-col">
                  <div
                    className={`px-3 py-2 border-b border-slate-100 flex items-center justify-between ${
                      isToday ? 'bg-teal-50 text-teal-800' : 'bg-slate-50/50 text-slate-700'
                    }`}
                  >
                    <span className="text-xs font-bold">
                      {dayName} {String(dd).padStart(2, '0')}
                    </span>
                    <button
                      onClick={() => openCreateModal(dayIso)}
                      className="text-xs text-teal-700 hover:bg-teal-100 rounded p-0.5"
                      title="Add Appointment"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="p-2 space-y-2 flex-1">
                    {dayAppts.map((a) => (
                      <div
                        key={a.id}
                        onClick={() => {
                          setAnchorDate(dayIso);
                          setView('daily');
                        }}
                        className="p-2 rounded-lg border border-slate-200 hover:border-teal-400 bg-white cursor-pointer shadow-2xs"
                      >
                        <div className="text-[11px] font-bold text-sky-700">{formatTime12h(a.appointmentTime)}</div>
                        <div className="text-xs font-semibold text-slate-900 truncate">{a.patientName}</div>
                        <div className="mt-1">
                          <StatusBadge label={a.status} className="text-[10px] px-1.5 py-0" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Monthly Calendar View */}
      {view === 'monthly' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 text-sm font-semibold text-slate-800">
            {monthTitle}
          </div>
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="px-3 py-2 text-center">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
            {monthGrid.cells.map((cellIso, idx) => {
              if (!cellIso) {
                return <div key={`empty-${idx}`} className="min-h-[100px] bg-slate-50/40" />;
              }
              const dayAppts = appointments.filter((a) => a.appointmentDate === cellIso);
              const isToday = cellIso === getLocalTodayISO();
              const dayNum = cellIso.slice(8, 10);
              return (
                <div
                  key={cellIso}
                  onClick={() => {
                    setAnchorDate(cellIso);
                    setView('daily');
                  }}
                  className={`min-h-[100px] p-2 cursor-pointer hover:bg-teal-50/40 transition-colors ${
                    isToday ? 'bg-teal-50/30' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                        isToday ? 'bg-teal-600 text-white' : 'text-slate-700'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {dayAppts.length > 0 && (
                      <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 px-1.5 rounded-full">
                        {dayAppts.length}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayAppts.slice(0, 3).map((a) => (
                      <div key={a.id} className="text-[10px] truncate px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                        {formatTime12h(a.appointmentTime)} {a.patientName}
                      </div>
                    ))}
                    {dayAppts.length > 3 && (
                      <div className="text-[10px] text-teal-700 font-semibold">+{dayAppts.length - 3} more</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Create Appointment Modal */}
      <Modal
        open={createOpen}
        title="Schedule Appointment"
        subtitle="Automatic conflict detection checks doctor & time slot availability."
        onClose={() => setCreateOpen(false)}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {conflicts.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Scheduling Conflict Warning</div>
                  {conflicts.map((c) => (
                    <div key={c.conflictingAppointment.id} className="mt-0.5">
                      • {c.reason}
                    </div>
                  ))}
                </div>
              </div>
              <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowConflict}
                  onChange={(e) => setAllowConflict(e.target.checked)}
                  className="rounded border-amber-400 text-amber-600"
                />
                Allow double-booking anyway
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Patient *</label>
              <select
                required
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: Number(e.target.value), treatmentId: null })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-500"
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Linked Treatment (Optional)</label>
              <select
                value={form.treatmentId ?? ''}
                onChange={(e) =>
                  setForm({ ...form, treatmentId: e.target.value ? Number(e.target.value) : null })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-500"
              >
                <option value="">General Consultation</option>
                {patientTreatments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.treatmentName} ({t.treatmentCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Doctor *</label>
              <select
                required
                value={form.doctorName}
                onChange={(e) => {
                  const doc = doctors.find((d) => d.name === e.target.value);
                  setForm({ ...form, doctorName: e.target.value, doctorId: doc?.id || null });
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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Duration (Minutes)</label>
              <select
                value={form.durationMinutes || 30}
                onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-teal-500"
              >
                <option value={15}>15 mins</option>
                <option value={30}>30 mins</option>
                <option value={45}>45 mins</option>
                <option value={60}>60 mins</option>
                <option value={90}>90 mins</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
              <input
                required
                type="date"
                value={form.appointmentDate}
                onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Time *</label>
              <input
                required
                type="time"
                value={form.appointmentTime}
                onChange={(e) => setForm({ ...form, appointmentTime: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes || ''}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={conflicts.length > 0 && !allowConflict}
              className="px-5 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50"
            >
              Schedule Appointment
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        title={`Reschedule ${rescheduleTarget?.appointmentCode || ''}`}
        subtitle="Original appointment record is preserved as Rescheduled; a new linked appointment is created."
        onClose={() => setRescheduleTarget(null)}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleReschedule} className="space-y-4">
          {reschedConflicts.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
              <div className="font-bold">Conflict Detected</div>
              {reschedConflicts.map((c) => (
                <div key={c.conflictingAppointment.id}>• {c.reason}</div>
              ))}
              <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowReschedConflict}
                  onChange={(e) => setAllowReschedConflict(e.target.checked)}
                />
                Allow overlap anyway
              </label>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Date *</label>
            <input
              required
              type="date"
              value={reschedDate}
              onChange={(e) => setReschedDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New Time *</label>
            <input
              required
              type="time"
              value={reschedTime}
              onChange={(e) => setReschedTime(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={reschedNotes}
              onChange={(e) => setReschedNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={reschedConflicts.length > 0 && !allowReschedConflict}
              className="px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50"
            >
              Confirm Reschedule
            </button>
          </div>
        </form>
      </Modal>

      {/* Cancel Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Appointment"
        message={`Cancel appointment ${cancelTarget?.appointmentCode} for ${cancelTarget?.patientName} on ${formatDate(
          cancelTarget?.appointmentDate,
          settings
        )}?\n\nThe appointment record will remain preserved in history as Cancelled.`}
        confirmLabel="Cancel Appointment"
        variant="danger"
        onConfirm={async () => {
          if (!cancelTarget) return;
          await handleStatusChange(cancelTarget.id, 'Cancelled', cancelReason || 'Cancelled by clinic');
          setCancelTarget(null);
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
};
