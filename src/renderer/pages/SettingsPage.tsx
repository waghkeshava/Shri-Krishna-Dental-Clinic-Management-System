import React, { useCallback, useEffect, useState } from 'react';
import { Building2, ImagePlus, Plus, Save, ShieldAlert } from 'lucide-react';
import { AuditLog, ClinicSettings, Doctor } from '@shared/types';
import { useToast } from '../components/Toast';

interface SettingsPageProps {
  settings: ClinicSettings | null;
  onSettingsUpdated: (next: ClinicSettings) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ settings, onSettingsUpdated }) => {
  const toast = useToast();
  const [form, setForm] = useState<ClinicSettings>(
    settings || {
      clinicName: 'Shri Krishna Dental Clinic',
      doctorName: 'Dr. Shanand Suresh Wagh',
      clinicLogoPath: '',
      clinicAddress: '',
      contactNumber: '',
      emailAddress: '',
      currencySymbol: '₹',
      currencyCode: 'INR',
      dateFormat: 'DD-MM-YYYY',
      receiptFormat: 'A4',
      receiptHeaderNote: '',
      receiptFooterNote: '',
    }
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [newDocName, setNewDocName] = useState('');
  const [newDocSpec, setNewDocSpec] = useState('Dental Surgeon');
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [saving, setSaving] = useState(false);

  const loadExtras = useCallback(async () => {
    try {
      const [docs, logs] = await Promise.all([
        window.clinicApi.doctors.list(),
        window.clinicApi.settings.listAuditLogs(40),
      ]);
      setDoctors(docs);
      setAuditLogs(logs);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (settings) {
      setForm(settings);
      if (settings.clinicLogoPath) {
        window.clinicApi.settings
          .readLogoDataUrl(settings.clinicLogoPath)
          .then(setLogoUrl)
          .catch(() => setLogoUrl(null));
      } else {
        setLogoUrl(null);
      }
    }
  }, [settings]);

  useEffect(() => {
    loadExtras();
  }, [loadExtras]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await window.clinicApi.settings.update(form);
      onSettingsUpdated(updated);
      toast.success('Clinic settings saved and persisted to SQLite');
      await loadExtras();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLogo = async () => {
    try {
      const updated = await window.clinicApi.settings.uploadLogo();
      if (updated) {
        onSettingsUpdated(updated);
        toast.success('Clinic logo uploaded successfully');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload clinic logo');
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocName.trim()) return;
    try {
      await window.clinicApi.doctors.create({ name: newDocName, specialization: newDocSpec });
      setNewDocName('');
      toast.success('Doctor added to clinic roster');
      await loadExtras();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add doctor');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main Clinic Configuration Form */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 border border-teal-100">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Clinic &amp; Receipt Configuration</h3>
                <p className="text-xs text-slate-500">
                  All changes persist in SQLite and appear on receipts &amp; reports.
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>

          {/* Logo Row */}
          <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="h-16 w-16 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
              {logoUrl ? (
                <img src={logoUrl} alt="Clinic Logo" className="h-full w-full object-contain p-1" />
              ) : (
                <span className="text-[11px] text-slate-400 text-center px-1">No Logo</span>
              )}
            </div>
            <div className="flex-1 min-w-[200px]">
              <div className="text-xs font-bold text-slate-800">Clinic Logo (Appears on PDF Receipts &amp; Sidebar)</div>
              <p className="text-xs text-slate-500 mt-0.5">Upload a PNG or JPG image.</p>
            </div>
            <button
              type="button"
              onClick={handleUploadLogo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ImagePlus className="h-4 w-4 text-teal-600" /> Upload Logo
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Clinic Name *</label>
              <input
                required
                type="text"
                value={form.clinicName}
                onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Doctor Name *</label>
              <input
                required
                type="text"
                value={form.doctorName}
                onChange={(e) => setForm({ ...form, doctorName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Number</label>
              <input
                type="text"
                value={form.contactNumber}
                onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                placeholder="+91 ..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                value={form.emailAddress}
                onChange={(e) => setForm({ ...form, emailAddress: e.target.value })}
                placeholder="clinic@example.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Clinic Address</label>
              <textarea
                rows={2}
                value={form.clinicAddress}
                onChange={(e) => setForm({ ...form, clinicAddress: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Currency Symbol</label>
              <input
                type="text"
                value={form.currencySymbol}
                onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date Format</label>
              <select
                value={form.dateFormat}
                onChange={(e) =>
                  setForm({ ...form, dateFormat: e.target.value as ClinicSettings['dateFormat'] })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="DD-MM-YYYY">DD-MM-YYYY (India Standard)</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                <option value="MM-DD-YYYY">MM-DD-YYYY</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Receipt Paper Format</label>
              <select
                value={form.receiptFormat}
                onChange={(e) =>
                  setForm({ ...form, receiptFormat: e.target.value as ClinicSettings['receiptFormat'] })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="A4">A4 Portrait</option>
                <option value="A5">A5 Compact</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Receipt Header Subtitle</label>
              <input
                type="text"
                value={form.receiptHeaderNote}
                onChange={(e) => setForm({ ...form, receiptHeaderNote: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Receipt Footer Note</label>
              <input
                type="text"
                value={form.receiptFooterNote}
                onChange={(e) => setForm({ ...form, receiptFooterNote: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
            </div>
          </div>
        </form>

        {/* Right Col: Doctors & Audit Log Preview */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Clinic Doctors ({doctors.length})</h3>
            <div className="space-y-2">
              {doctors.map((d) => (
                <div key={d.id} className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="font-semibold text-slate-900">{d.name}</div>
                  <div className="text-slate-500">{d.specialization || 'Dental Surgeon'}</div>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddDoctor} className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-600">Add Consulting Doctor</div>
              <input
                type="text"
                value={newDocName}
                onChange={(e) => setNewDocName(e.target.value)}
                placeholder="Dr. Full Name"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-xl"
              />
              <input
                type="text"
                value={newDocSpec}
                onChange={(e) => setNewDocSpec(e.target.value)}
                placeholder="Specialization (e.g. Endodontist)"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-xl"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add Doctor
              </button>
            </form>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldAlert className="h-4 w-4 text-teal-600" />
              Recent Audit Trail
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2 text-xs">
                  <div className="font-semibold text-slate-800">
                    [{log.action}] {log.entityType} {log.entityId}
                  </div>
                  <div className="text-slate-500">{log.summary}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{log.createdAt.replace('T', ' ').slice(0, 19)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
