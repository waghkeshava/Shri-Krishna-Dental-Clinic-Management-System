import React from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  ClipboardList,
  CreditCard,
  DatabaseBackup,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Receipt,
  Settings,
  Stethoscope,
  Users,
} from 'lucide-react';
import { ClinicSettings } from '@shared/types';

export type NavKey =
  | 'dashboard'
  | 'patients'
  | 'patient-profile'
  | 'treatments'
  | 'appointments'
  | 'daily-records'
  | 'billing'
  | 'payments'
  | 'payment-history'
  | 'expenses'
  | 'reports'
  | 'backup'
  | 'settings';

export const NAV_ITEMS: { key: NavKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'patients', label: 'Patients', icon: Users },
  { key: 'treatments', label: 'Treatments', icon: Stethoscope },
  { key: 'appointments', label: 'Appointments', icon: Calendar },
  { key: 'daily-records', label: 'Daily Treatment Records', icon: ClipboardList },
  { key: 'billing', label: 'Billing', icon: FileSpreadsheet },
  { key: 'payments', label: 'Payments', icon: CreditCard },
  { key: 'payment-history', label: 'Payment History', icon: History },
  { key: 'expenses', label: 'Expenses', icon: Receipt },
  { key: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { key: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
  { key: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  activePage: NavKey;
  onNavigate: (page: NavKey) => void;
  settings: ClinicSettings | null;
  logoUrl: string | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  settings,
  logoUrl,
}) => {
  const effectiveActive = activePage === 'patient-profile' ? 'patients' : activePage;

  return (
    <aside className="w-64 shrink-0 bg-white border-r border-slate-200 flex flex-col h-screen select-none">
      {/* Brand Header */}
      <div className="px-4 py-4 border-b border-slate-100 flex items-center gap-3 bg-gradient-to-br from-teal-600 to-sky-600 text-white">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt="Clinic Logo"
            className="h-10 w-10 rounded-xl object-contain bg-white p-1 shrink-0 shadow-sm"
          />
        ) : (
          <div className="h-10 w-10 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0 border border-white/25">
            <Activity className="h-6 w-6 text-white" />
          </div>
        )}
        <div className="min-w-0">
          <div className="font-bold text-sm leading-tight truncate">
            {settings?.clinicName || 'Shri Krishna Dental Clinic'}
          </div>
          <div className="text-[11px] text-teal-50/90 truncate mt-0.5">
            {settings?.doctorName || 'Dr. Shanand Suresh Wagh'}
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = effectiveActive === item.key;
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                isActive
                  ? 'bg-teal-50 text-teal-800 border border-teal-200/80 shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
              }`}
            >
              <Icon className={`h-4.5 w-4.5 shrink-0 ${isActive ? 'text-teal-600' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Offline Status Footer */}
      <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-500 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Offline SQLite Active
        </span>
        <span className="font-medium text-slate-400">v1.0.0</span>
      </div>
    </aside>
  );
};
