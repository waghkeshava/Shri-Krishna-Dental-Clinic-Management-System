import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CreditCard,
  FileText,
  IndianRupee,
  Phone,
  Printer,
  Stethoscope,
  User,
} from 'lucide-react';
import { ClinicSettings, Receipt } from '@shared/types';
import { PatientProfileData } from '../global';
import { StatusBadge } from '../components/StatusBadge';
import { ReceiptPreviewModal } from '../components/ReceiptPreviewModal';
import { formatDate, formatMoney, formatTime12h } from '../utils/format';
import { useToast } from '../components/Toast';
import { NavKey } from '../components/Sidebar';

interface PatientProfilePageProps {
  patientId: number;
  settings: ClinicSettings | null;
  onBack: () => void;
  onNavigate: (page: NavKey) => void;
}

type ProfileTab =
  | 'personal'
  | 'treatments'
  | 'visits'
  | 'appointments'
  | 'bills'
  | 'payments'
  | 'receipts';

export const PatientProfilePage: React.FC<PatientProfilePageProps> = ({
  patientId,
  settings,
  onBack,
  onNavigate,
}) => {
  const toast = useToast();
  const [profile, setProfile] = useState<PatientProfileData | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('personal');
  const [previewReceipt, setPreviewReceipt] = useState<Receipt | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await window.clinicApi.patients.getProfile(patientId);
      setProfile(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load patient profile');
    }
  }, [patientId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  if (!profile) {
    return (
      <div className="p-8 text-center text-slate-500 text-sm">Loading patient profile...</div>
    );
  }

  const { patient, treatments, visitsByTreatment, appointments, bills, payments, receipts, advances } = profile;
  const allVisits = Object.entries(visitsByTreatment).flatMap(([tid, list]) => {
    const tr = treatments.find((t) => t.id === Number(tid));
    return list.map((v) => ({ ...v, treatmentName: tr?.treatmentName || '', treatmentCode: tr?.treatmentCode || '' }));
  });

  const tabs: { key: ProfileTab; label: string; count?: number }[] = [
    { key: 'personal', label: 'Personal Information' },
    { key: 'treatments', label: 'Treatments', count: treatments.length },
    { key: 'visits', label: 'Visits', count: allVisits.length },
    { key: 'appointments', label: 'Appointments', count: appointments.length },
    { key: 'bills', label: 'Bills', count: bills.length },
    { key: 'payments', label: 'Payments', count: payments.length },
    { key: 'receipts', label: 'Receipts', count: receipts.length },
  ];

  return (
    <div className="space-y-5">
      {/* Top Patient Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <button
              onClick={onBack}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
              title="Back to Patients"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="h-12 w-12 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
              <User className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl font-bold text-slate-900">{patient.name}</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                  {patient.patientCode}
                </span>
                {patient.isArchived && <StatusBadge label="Archived" />}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-1">
                {patient.mobile && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" /> {patient.mobile}
                  </span>
                )}
                <span>
                  {patient.age !== null ? `${patient.age} yrs` : 'Age N/A'} &bull; {patient.gender || '—'}
                </span>
                <span>Registered: {formatDate(patient.createdAt.slice(0, 10), settings)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onNavigate('treatments')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold hover:bg-sky-100"
            >
              <Stethoscope className="h-3.5 w-3.5" /> Treatments
            </button>
            <button
              onClick={() => onNavigate('appointments')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-100"
            >
              <Calendar className="h-3.5 w-3.5" /> Appointments
            </button>
            <button
              onClick={() => onNavigate('billing')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 text-xs font-semibold hover:bg-teal-100"
            >
              <IndianRupee className="h-3.5 w-3.5" /> Billing
            </button>
            <button
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
            >
              <CreditCard className="h-3.5 w-3.5" /> Record Payment
            </button>
          </div>
        </div>

        {/* Financial Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-100">
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-200/70">
            <div className="text-[11px] font-medium text-slate-500">Total Billed</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {formatMoney(patient.totalBilledPaise, settings)}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50/70 px-3.5 py-2.5 border border-emerald-200/70">
            <div className="text-[11px] font-medium text-emerald-700">Total Paid (Net)</div>
            <div className="text-base font-bold text-emerald-800 mt-0.5">
              {formatMoney(patient.totalPaidPaise, settings)}
            </div>
          </div>
          <div className="rounded-xl bg-rose-50/70 px-3.5 py-2.5 border border-rose-200/70">
            <div className="text-[11px] font-medium text-rose-700">Outstanding Balance</div>
            <div className="text-base font-bold text-rose-700 mt-0.5">
              {formatMoney(patient.outstandingBalancePaise, settings)}
            </div>
          </div>
          <div className="rounded-xl bg-violet-50/70 px-3.5 py-2.5 border border-violet-200/70">
            <div className="text-[11px] font-medium text-violet-700">Available Advance</div>
            <div className="text-base font-bold text-violet-800 mt-0.5">
              {formatMoney(advances.summary.remainingAdvancePaise, settings)}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="flex overflow-x-auto border-b border-slate-200 px-4 gap-1 bg-slate-50/50">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                activeTab === tab.key
                  ? 'border-teal-600 text-teal-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-slate-200/70 text-slate-700 text-[10px]">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="p-5">
          {activeTab === 'personal' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">Demographics &amp; Contact</h3>
                <div><span className="text-slate-500">Full Name:</span> <span className="font-medium">{patient.name}</span></div>
                <div><span className="text-slate-500">Patient ID:</span> <span className="font-mono">{patient.patientCode}</span></div>
                <div><span className="text-slate-500">Mobile:</span> {patient.mobile || '—'}</div>
                <div><span className="text-slate-500">Email:</span> {patient.email || '—'}</div>
                <div><span className="text-slate-500">Date of Birth:</span> {formatDate(patient.dob, settings)}</div>
                <div><span className="text-slate-500">Age / Gender:</span> {patient.age ?? '—'} yrs / {patient.gender || '—'}</div>
                <div><span className="text-slate-500">Address:</span> {patient.address || '—'}</div>
              </div>
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">Clinical Alerts &amp; History</h3>
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
                  <div className="text-xs font-semibold text-rose-800">Allergies</div>
                  <p className="text-sm text-rose-900 mt-0.5">{patient.allergies || 'No known allergies recorded.'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-semibold text-slate-700">Medical History</div>
                  <p className="text-sm text-slate-800 mt-0.5">{patient.medicalHistory || 'None recorded.'}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-semibold text-slate-700">Notes</div>
                  <p className="text-sm text-slate-800 mt-0.5">{patient.notes || '—'}</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'treatments' && (
            <div className="overflow-x-auto">
              {treatments.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">No treatments recorded for this patient.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-3 py-2.5">Treatment ID</th>
                      <th className="text-left px-3 py-2.5">Treatment</th>
                      <th className="text-left px-3 py-2.5">Doctor</th>
                      <th className="text-left px-3 py-2.5">Visits</th>
                      <th className="text-left px-3 py-2.5">Status</th>
                      <th className="text-right px-3 py-2.5">Bill Amount</th>
                      <th className="text-right px-3 py-2.5">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {treatments.map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2.5 font-mono text-xs text-teal-700">{t.treatmentCode}</td>
                        <td className="px-3 py-2.5 font-medium">{t.treatmentName}</td>
                        <td className="px-3 py-2.5 text-slate-600">{t.doctorName}</td>
                        <td className="px-3 py-2.5">{t.visitCount ?? 0}</td>
                        <td className="px-3 py-2.5"><StatusBadge label={t.status} /></td>
                        <td className="px-3 py-2.5 text-right">{t.billId ? formatMoney(t.finalAmountPaise ?? 0, settings) : 'Unbilled'}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-rose-600">
                          {t.billId ? formatMoney(t.outstandingPaise ?? 0, settings) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'visits' && (
            <div className="overflow-x-auto">
              {allVisits.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">No treatment visits recorded yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-3 py-2.5">Visit ID</th>
                      <th className="text-left px-3 py-2.5">Treatment</th>
                      <th className="text-left px-3 py-2.5">Visit #</th>
                      <th className="text-left px-3 py-2.5">Visit Date</th>
                      <th className="text-left px-3 py-2.5">Procedure Details</th>
                      <th className="text-left px-3 py-2.5">Doctor</th>
                      <th className="text-left px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allVisits.map((v) => (
                      <tr key={v.id}>
                        <td className="px-3 py-2.5 font-mono text-xs text-teal-700">{v.visitCode}</td>
                        <td className="px-3 py-2.5 font-medium">{v.treatmentName}</td>
                        <td className="px-3 py-2.5">Visit {v.visitNumber}</td>
                        <td className="px-3 py-2.5">{formatDate(v.visitDate, settings)}</td>
                        <td className="px-3 py-2.5 text-slate-700">{v.procedureDetails}</td>
                        <td className="px-3 py-2.5 text-slate-600">{v.doctorName}</td>
                        <td className="px-3 py-2.5"><StatusBadge label={v.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'appointments' && (
            <div className="overflow-x-auto">
              {appointments.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">No appointments for this patient.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-3 py-2.5">Appt ID</th>
                      <th className="text-left px-3 py-2.5">Date</th>
                      <th className="text-left px-3 py-2.5">Time</th>
                      <th className="text-left px-3 py-2.5">Treatment</th>
                      <th className="text-left px-3 py-2.5">Doctor</th>
                      <th className="text-left px-3 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appointments.map((a) => (
                      <tr key={a.id}>
                        <td className="px-3 py-2.5 font-mono text-xs text-teal-700">{a.appointmentCode}</td>
                        <td className="px-3 py-2.5">{formatDate(a.appointmentDate, settings)}</td>
                        <td className="px-3 py-2.5">{formatTime12h(a.appointmentTime)}</td>
                        <td className="px-3 py-2.5">{a.treatmentName || 'Consultation'}</td>
                        <td className="px-3 py-2.5">{a.doctorName}</td>
                        <td className="px-3 py-2.5"><StatusBadge label={a.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'bills' && (
            <div className="overflow-x-auto">
              {bills.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">No bills generated for this patient yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-3 py-2.5">Bill No</th>
                      <th className="text-left px-3 py-2.5">Date</th>
                      <th className="text-left px-3 py-2.5">Treatment</th>
                      <th className="text-right px-3 py-2.5">Final Bill</th>
                      <th className="text-right px-3 py-2.5">Paid</th>
                      <th className="text-right px-3 py-2.5">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bills.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2.5 font-mono text-xs text-teal-700">{b.billNumber}</td>
                        <td className="px-3 py-2.5">{formatDate(b.billDate, settings)}</td>
                        <td className="px-3 py-2.5 font-medium">{b.treatmentName}</td>
                        <td className="px-3 py-2.5 text-right">{formatMoney(b.effectiveBillAmountPaise, settings)}</td>
                        <td className="px-3 py-2.5 text-right text-emerald-700">{formatMoney(b.totalPaidPaise, settings)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-rose-600">
                          {formatMoney(b.outstandingBalancePaise, settings)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'payments' && (
            <div className="overflow-x-auto">
              {payments.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">No payments recorded for this patient yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-3 py-2.5">Transaction ID</th>
                      <th className="text-left px-3 py-2.5">Date</th>
                      <th className="text-left px-3 py-2.5">Type</th>
                      <th className="text-left px-3 py-2.5">Bill / Treatment</th>
                      <th className="text-left px-3 py-2.5">Mode</th>
                      <th className="text-right px-3 py-2.5">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((py) => (
                      <tr key={py.id}>
                        <td className="px-3 py-2.5 font-mono text-xs text-teal-700">{py.transactionId}</td>
                        <td className="px-3 py-2.5">{formatDate(py.paymentDate, settings)}</td>
                        <td className="px-3 py-2.5"><StatusBadge label={py.paymentType} /></td>
                        <td className="px-3 py-2.5">{py.billNumber ? `${py.billNumber} (${py.treatmentName})` : 'Unallocated Advance'}</td>
                        <td className="px-3 py-2.5"><StatusBadge label={py.paymentMode} /></td>
                        <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                          {formatMoney(py.amountPaise, settings)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'receipts' && (
            <div className="overflow-x-auto">
              {receipts.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">No receipts issued for this patient yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-3 py-2.5">Receipt No</th>
                      <th className="text-left px-3 py-2.5">Date</th>
                      <th className="text-left px-3 py-2.5">Transaction</th>
                      <th className="text-left px-3 py-2.5">Mode</th>
                      <th className="text-right px-3 py-2.5">Amount</th>
                      <th className="text-right px-3 py-2.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {receipts.map((rc) => (
                      <tr key={rc.id}>
                        <td className="px-3 py-2.5 font-mono text-xs text-teal-700">{rc.receiptNumber}</td>
                        <td className="px-3 py-2.5">{formatDate(rc.receiptDate, settings)}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{rc.transactionId}</td>
                        <td className="px-3 py-2.5"><StatusBadge label={rc.paymentMode} /></td>
                        <td className="px-3 py-2.5 text-right font-semibold">{formatMoney(rc.currentPaymentPaise, settings)}</td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              onClick={() => setPreviewReceipt(rc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 text-xs font-medium hover:bg-sky-100"
                            >
                              <FileText className="h-3.5 w-3.5" /> View
                            </button>
                            <button
                              onClick={() => window.clinicApi.receipts.print(rc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 text-xs font-medium hover:bg-teal-100"
                            >
                              <Printer className="h-3.5 w-3.5" /> Print
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      <ReceiptPreviewModal
        receipt={previewReceipt}
        settings={settings}
        onClose={() => setPreviewReceipt(null)}
      />
    </div>
  );
};
