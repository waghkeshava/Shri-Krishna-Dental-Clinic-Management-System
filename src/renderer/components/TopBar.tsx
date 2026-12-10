import React, { useEffect, useRef, useState } from 'react';
import { Bell, CalendarClock, Search, User } from 'lucide-react';
import { Appointment, ClinicSettings, PatientWithFinancials } from '@shared/types';
import { formatDate, formatMoney, formatTime12h, getLocalTodayISO } from '../utils/format';

interface TopBarProps {
  title: string;
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
  onNavigateAppointments: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  settings,
  onOpenPatient,
  onNavigateAppointments,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PatientWithFinancials[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [todayAppts, setTodayAppts] = useState<Appointment[]>([]);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const todayISO = getLocalTodayISO();
  const weekday = new Date().toLocaleDateString('en-IN', { weekday: 'long' });

  useEffect(() => {
    window.clinicApi.appointments
      .list({ date: todayISO, status: 'Scheduled' })
      .then(setTodayAppts)
      .catch(() => setTodayAppts([]));
  }, [todayISO, title]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      window.clinicApi.patients
        .list({ search: trimmed })
        .then((rows) => setResults(rows.slice(0, 8)))
        .catch(() => setResults([]));
    }, 150);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSearch(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
      <div className="min-w-0">
        <h1 className="text-lg font-bold text-slate-900 truncate">{title}</h1>
        <p className="text-xs text-slate-500 truncate">
          {weekday}, {formatDate(todayISO, settings)} &bull; {settings?.doctorName || 'Dr. Shanand Suresh Wagh'}
        </p>
      </div>

      <div className="flex items-center gap-3">
        {/* Quick Patient Search */}
        <div ref={searchRef} className="relative w-72 md:w-80">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onFocus={() => setShowSearch(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowSearch(true);
              }}
              placeholder="Quick search patient (Name, Mobile, ID)..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          {showSearch && query.trim() && (
            <div className="absolute right-0 mt-1.5 w-96 bg-white rounded-xl border border-slate-200 shadow-xl z-40 overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase">
                Matching Patients ({results.length})
              </div>
              {results.length === 0 ? (
                <div className="px-4 py-4 text-sm text-slate-500 text-center">
                  No patients found matching &ldquo;{query}&rdquo;
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {results.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setShowSearch(false);
                        setQuery('');
                        onOpenPatient(p.id);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-teal-50/60 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                          <User className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">{p.name}</div>
                          <div className="text-xs text-slate-500 truncate">
                            {p.patientCode} {p.mobile ? `• ${p.mobile}` : ''}
                          </div>
                        </div>
                      </div>
                      {p.outstandingBalancePaise > 0 && (
                        <span className="text-xs font-semibold text-rose-600 shrink-0 ml-2">
                          Due {formatMoney(p.outstandingBalancePaise, settings)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Appointment Reminders Bell */}
        <div ref={notifRef} className="relative">
          <button
            onClick={() => setShowNotifications((s) => !s)}
            className="relative p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors"
            title="Today's Appointments & Reminders"
          >
            <Bell className="h-5 w-5" />
            {todayAppts.length > 0 && (
              <span className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold flex items-center justify-center">
                {todayAppts.length}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-1.5 w-80 bg-white rounded-xl border border-slate-200 shadow-xl z-40 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Today&apos;s Scheduled Appointments ({todayAppts.length})
                </span>
                <button
                  onClick={() => {
                    setShowNotifications(false);
                    onNavigateAppointments();
                  }}
                  className="text-xs text-teal-700 font-medium hover:underline"
                >
                  View All
                </button>
              </div>
              {todayAppts.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">
                  No remaining scheduled appointments for today.
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {todayAppts.map((a) => (
                    <div key={a.id} className="px-4 py-2.5 flex items-start gap-2.5 hover:bg-slate-50">
                      <CalendarClock className="h-4 w-4 text-sky-600 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 truncate">
                          {formatTime12h(a.appointmentTime)} — {a.patientName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {a.treatmentName || 'General Consultation'} • {a.doctorName}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
