import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  RefreshCw,
  Stethoscope,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClinicSettings, DashboardData } from '@shared/types';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { formatDate, formatMoney, formatTime12h, getLocalTodayISO } from '../utils/format';
import { NavKey } from '../components/Sidebar';
import { useToast } from '../components/Toast';

interface DashboardPageProps {
  settings: ClinicSettings | null;
  onNavigate: (page: NavKey) => void;
  onOpenPatient: (patientId: number) => void;
}

const PIE_COLORS = ['#0d9488', '#0284c7', '#6366f1', '#f59e0b', '#ec4899', '#64748b'];

export const DashboardPage: React.FC<DashboardPageProps> = ({
  settings,
  onNavigate,
  onOpenPatient,
}) => {
  const toast = useToast();
  const [referenceDate, setReferenceDate] = useState(getLocalTodayISO());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await window.clinicApi.dashboard.get(referenceDate);
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [referenceDate, toast]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data && loading) {
    return (
      <div className="p-8 flex items-center justify-center text-slate-500 text-sm">
        Loading clinic dashboard...
      </div>
    );
  }

  if (!data) return null;

  const { stats } = data;
  const sym = settings?.currencySymbol || '₹';

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/80 px-5 py-3.5 shadow-sm">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">Clinic Overview</h2>
          <p className="text-xs text-slate-500">
            All billing, collection, and clinical metrics are calculated live from SQLite records.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <label className="text-xs font-medium text-slate-600">Reference Date:</label>
          <input
            type="date"
            value={referenceDate}
            onChange={(e) => setReferenceDate(e.target.value || getLocalTodayISO())}
            className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-500"
          />
          <button
            onClick={() => setReferenceDate(getLocalTodayISO())}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            Today
          </button>
          <button
            onClick={load}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600"
            title="Refresh Dashboard"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 10 Required Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          title="Total Registered Patients"
          value={stats.totalPatients}
          icon={Users}
          tone="teal"
          onClick={() => onNavigate('patients')}
        />
        <StatCard
          title="Total Treatments"
          value={stats.totalTreatments}
          icon={Stethoscope}
          tone="sky"
          onClick={() => onNavigate('treatments')}
        />
        <StatCard
          title="Today's Appointments"
          value={stats.todaysAppointments}
          icon={Calendar}
          tone="indigo"
          onClick={() => onNavigate('appointments')}
        />
        <StatCard
          title="Completed Treatments"
          value={stats.completedTreatments}
          icon={CheckCircle2}
          tone="emerald"
          onClick={() => onNavigate('treatments')}
        />
        <StatCard
          title="Pending Treatments"
          value={stats.pendingTreatments}
          icon={Clock}
          tone="amber"
          onClick={() => onNavigate('treatments')}
        />
        <StatCard
          title="Today's Billing"
          value={formatMoney(stats.todaysBillingPaise, settings)}
          subtitle="Bills raised on date"
          icon={IndianRupee}
          tone="sky"
          onClick={() => onNavigate('billing')}
        />
        <StatCard
          title="Today's Collection"
          value={formatMoney(stats.todaysCollectionPaise, settings)}
          subtitle="Actual payments received"
          icon={Wallet}
          tone="emerald"
          onClick={() => onNavigate('payments')}
        />
        <StatCard
          title="Total Outstanding Balance"
          value={formatMoney(stats.totalOutstandingPaise, settings)}
          subtitle="Unpaid across all bills"
          icon={AlertCircle}
          tone="rose"
          onClick={() => onNavigate('billing')}
        />
        <StatCard
          title="Monthly Collection"
          value={formatMoney(stats.monthlyCollectionPaise, settings)}
          subtitle="By payment date"
          icon={TrendingUp}
          tone="teal"
          onClick={() => onNavigate('reports')}
        />
        <StatCard
          title="Monthly Billing"
          value={formatMoney(stats.monthlyBillingPaise, settings)}
          subtitle="By bill date"
          icon={IndianRupee}
          tone="indigo"
          onClick={() => onNavigate('reports')}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Daily Collection Chart */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Daily Collection vs Billing (Last 14 Days)</h3>
              <p className="text-xs text-slate-500">Collection reflects actual payment dates</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dailyCollectionChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(v: number) => `${sym}${Number(v).toLocaleString('en-IN')}`}
                  contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="collection" name={`Collection (${sym})`} fill="#0d9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="billing" name={`Billing (${sym})`} fill="#0284c7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Collection Chart */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Monthly Collection vs Billing (Last 6 Months)</h3>
              <p className="text-xs text-slate-500">Monthly cashflow performance</p>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlyCollectionChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  formatter={(v: number) => `${sym}${Number(v).toLocaleString('en-IN')}`}
                  contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="collection" name={`Collection (${sym})`} fill="#0d9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="billing" name={`Billing (${sym})`} fill="#38bdf8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payment Mode Distribution */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Payment Mode Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Breakdown of received payments by mode</p>
          {data.paymentModeChart.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No payment transactions recorded yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.paymentModeChart}
                    dataKey="amount"
                    nameKey="mode"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {data.paymentModeChart.map((entry, idx) => (
                      <Cell key={entry.mode} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => `${sym}${Number(v).toLocaleString('en-IN')}`} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Treatment Status Distribution */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Treatment Status Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Active clinical pipeline overview</p>
          {data.treatmentStatusChart.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No treatments recorded yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.treatmentStatusChart}
                    dataKey="count"
                    nameKey="status"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {data.treatmentStatusChart.map((entry, idx) => (
                      <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Lower Lists Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Today's Treatment Schedule */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Today&apos;s Treatment Schedule</h3>
            <button
              onClick={() => onNavigate('daily-records')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              View Daily Records
            </button>
          </div>
          {data.todaysTreatments.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No treatments scheduled for this date.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.todaysTreatments.map((t) => (
                <div key={t.treatmentId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      onClick={() => onOpenPatient(t.patientId)}
                      className="text-sm font-semibold text-slate-800 hover:text-teal-700 truncate block"
                    >
                      {t.patientName} <span className="text-xs text-slate-400 font-normal">({t.patientCode})</span>
                    </button>
                    <p className="text-xs text-slate-500 truncate">
                      {t.treatmentName} &bull; {t.doctorName}
                    </p>
                  </div>
                  <StatusBadge label={t.treatmentStatus} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Appointments */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Upcoming Appointments</h3>
            <button
              onClick={() => onNavigate('appointments')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Manage Schedule
            </button>
          </div>
          {data.upcomingAppointments.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No upcoming scheduled appointments.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.upcomingAppointments.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      onClick={() => onOpenPatient(a.patientId)}
                      className="text-sm font-semibold text-slate-800 hover:text-teal-700 truncate block"
                    >
                      {a.patientName}
                    </button>
                    <p className="text-xs text-slate-500 truncate">
                      {formatDate(a.appointmentDate, settings)} at {formatTime12h(a.appointmentTime)} &bull;{' '}
                      {a.treatmentName || 'Consultation'}
                    </p>
                  </div>
                  <StatusBadge label={a.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Patients */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Recent Patients</h3>
            <button
              onClick={() => onNavigate('patients')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              All Patients
            </button>
          </div>
          {data.recentPatients.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No patients registered yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentPatients.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      onClick={() => onOpenPatient(p.id)}
                      className="text-sm font-semibold text-slate-800 hover:text-teal-700 truncate block"
                    >
                      {p.name} <span className="text-xs text-slate-400 font-normal">({p.patientCode})</span>
                    </button>
                    <p className="text-xs text-slate-500 truncate">
                      {p.mobile || 'No mobile'} &bull; {p.treatmentCount} treatment(s)
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-slate-700">
                      Paid: {formatMoney(p.totalPaidPaise, settings)}
                    </div>
                    {p.outstandingBalancePaise > 0 && (
                      <div className="text-[11px] font-medium text-rose-600">
                        Due: {formatMoney(p.outstandingBalancePaise, settings)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Payment Transactions */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Recent Payment Transactions</h3>
            <button
              onClick={() => onNavigate('payment-history')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Payment History
            </button>
          </div>
          {data.recentPayments.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No payment transactions yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentPayments.map((py) => (
                <div key={py.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-800 truncate">
                      {py.patientName}{' '}
                      <span className="text-xs font-normal text-slate-400">({py.transactionId})</span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {formatDate(py.paymentDate, settings)} &bull; {py.billNumber || 'Advance'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge label={py.paymentMode} />
                    <span className="text-sm font-bold text-emerald-700">
                      {formatMoney(py.amountPaise, settings)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
