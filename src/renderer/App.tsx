import React, { useCallback, useEffect, useState } from 'react';
import { ClinicSettings } from '@shared/types';
import { NAV_ITEMS, NavKey, Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ToastProvider } from './components/Toast';
import { DashboardPage } from './pages/DashboardPage';
import { PatientsPage } from './pages/PatientsPage';
import { PatientProfilePage } from './pages/PatientProfilePage';
import { TreatmentsPage } from './pages/TreatmentsPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { DailyRecordsPage } from './pages/DailyRecordsPage';
import { BillingPage } from './pages/BillingPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { PaymentHistoryPage } from './pages/PaymentHistoryPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ReportsPage } from './pages/ReportsPage';
import { BackupRestorePage } from './pages/BackupRestorePage';
import { SettingsPage } from './pages/SettingsPage';

const ClinicAppShell: React.FC = () => {
  const [activePage, setActivePage] = useState<NavKey>('dashboard');
  const [selectedPatientId, setSelectedPatientId] = useState<number | null>(null);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const loadSettings = useCallback(async () => {
    try {
      const s = await window.clinicApi.settings.get();
      setSettings(s);
      if (s.clinicLogoPath) {
        const url = await window.clinicApi.settings.readLogoDataUrl(s.clinicLogoPath);
        setLogoUrl(url);
      } else {
        setLogoUrl(null);
      }
    } catch {
      // ignore initial settings load failure
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings, refreshTick]);

  const handleOpenPatient = (patientId: number) => {
    setSelectedPatientId(patientId);
    setActivePage('patient-profile');
  };

  const handleSettingsUpdated = (next: ClinicSettings) => {
    setSettings(next);
    if (next.clinicLogoPath) {
      window.clinicApi.settings
        .readLogoDataUrl(next.clinicLogoPath)
        .then(setLogoUrl)
        .catch(() => setLogoUrl(null));
    } else {
      setLogoUrl(null);
    }
  };

  const pageTitle =
    activePage === 'patient-profile'
      ? 'Patient Profile & Complete History'
      : NAV_ITEMS.find((i) => i.key === activePage)?.label || 'Dashboard';

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50">
      <Sidebar
        activePage={activePage}
        onNavigate={(p) => setActivePage(p)}
        settings={settings}
        logoUrl={logoUrl}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopBar
          title={pageTitle}
          settings={settings}
          onOpenPatient={handleOpenPatient}
          onNavigateAppointments={() => setActivePage('appointments')}
        />

        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-[1600px] mx-auto" key={refreshTick}>
            {activePage === 'dashboard' && (
              <DashboardPage
                settings={settings}
                onNavigate={setActivePage}
                onOpenPatient={handleOpenPatient}
              />
            )}
            {activePage === 'patients' && (
              <PatientsPage settings={settings} onOpenPatient={handleOpenPatient} />
            )}
            {activePage === 'patient-profile' && selectedPatientId !== null && (
              <PatientProfilePage
                patientId={selectedPatientId}
                settings={settings}
                onBack={() => setActivePage('patients')}
                onNavigate={setActivePage}
              />
            )}
            {activePage === 'treatments' && (
              <TreatmentsPage
                settings={settings}
                onOpenPatient={handleOpenPatient}
                onNavigate={setActivePage}
              />
            )}
            {activePage === 'appointments' && (
              <AppointmentsPage settings={settings} onOpenPatient={handleOpenPatient} />
            )}
            {activePage === 'daily-records' && (
              <DailyRecordsPage
                settings={settings}
                onOpenPatient={handleOpenPatient}
                onNavigate={setActivePage}
              />
            )}
            {activePage === 'billing' && (
              <BillingPage
                settings={settings}
                onOpenPatient={handleOpenPatient}
                onNavigate={setActivePage}
              />
            )}
            {activePage === 'payments' && <PaymentsPage settings={settings} />}
            {activePage === 'payment-history' && (
              <PaymentHistoryPage settings={settings} onOpenPatient={handleOpenPatient} />
            )}
            {activePage === 'expenses' && <ExpensesPage settings={settings} />}
            {activePage === 'reports' && (
              <ReportsPage settings={settings} onOpenPatient={handleOpenPatient} />
            )}
            {activePage === 'backup' && (
              <BackupRestorePage
                settings={settings}
                onDataChanged={() => setRefreshTick((t) => t + 1)}
              />
            )}
            {activePage === 'settings' && (
              <SettingsPage settings={settings} onSettingsUpdated={handleSettingsUpdated} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export const App: React.FC = () => (
  <ToastProvider>
    <ClinicAppShell />
  </ToastProvider>
);

export default App;
