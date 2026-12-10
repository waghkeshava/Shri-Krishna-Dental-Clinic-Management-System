import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClinicSettings, ReportSummary } from '@shared/types';
import { StatCard } from '../components/StatCard';
import { formatDate, formatMoney, getLocalTodayISO, paiseToRupees } from '../utils/format';
import { useToast } from '../components/Toast';

interface ReportsPageProps {
  settings: ClinicSettings | null;
  onOpenPatient: (patientId: number) => void;
}

type ReportTab = 'overview' | 'modes' | 'treatments' | 'patients' | 'daily';

export const ReportsPage: React.FC<ReportsPageProps> = ({ settings, onOpenPatient }) => {
  const toast = useToast();
  const today = getLocalTodayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await window.clinicApi.reports.get(startDate, endDate);
      setReport(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate report');
    }
  }, [startDate, endDate, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const applyPreset = (preset: 'today' | 'month' | 'year') => {
    const t = getLocalTodayISO();
    if (preset === 'today') {
      setStartDate(t);
      setEndDate(t);
    } else if (preset === 'month') {
      setStartDate(`${t.slice(0, 7)}-01`);
      setEndDate(t);
    } else {
      setStartDate(`${t.slice(0, 4)}-01-01`);
      setEndDate(t);
    }
  };

  const handleExport = async (kind: 'pdf' | 'xlsx' | 'csv' | 'print') => {
    setExporting(true);
    try {
      if (kind === 'print') {
        await window.clinicApi.reports.print(startDate, endDate);
      } else if (kind === 'pdf') {
        const res = await window.clinicApi.reports.exportPdf(startDate, endDate);
        if (res) toast.success(`Exported PDF report to ${res}`);
      } else if (kind === 'xlsx') {
        const res = await window.clinicApi.reports.exportXlsx(startDate, endDate);
        if (res) toast.success(`Exported Excel workbook to ${res}`);
      } else {
        const res = await window.clinicApi.reports.exportCsv(startDate, endDate);
        if (res) toast.success(`Exported CSV report to ${res}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const sym = settings?.currencySymbol || '₹';

  return (
    <div className="space-y-5">
      {/* Filter & Export Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              onClick={() => applyPreset('today')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-white"
            >
              Daily (Today)
            </button>
            <button
              onClick={() => applyPreset('month')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-white"
            >
              This Month
            </button>
            <button
              onClick={() => applyPreset('year')}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-white"
            >
              This Year
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
            <span className="text-xs text-slate-500">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            disabled={exporting}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100"
          >
            <FileText className="h-3.5 w-3.5" /> PDF
          </button>
          <button
            disabled={exporting}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
          </button>
          <button
            disabled={exporting}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold hover:bg-sky-100"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            disabled={exporting}
            onClick={() => handleExport('print')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      {report && (
        <>
          <div className="rounded-xl bg-teal-50/70 border border-teal-200 px-4 py-2.5 text-xs text-teal-900">
            <strong>Collection Accuracy Rule:</strong> Collections shown for{' '}
            {formatDate(report.startDate, settings)} – {formatDate(report.endDate, settings)} are calculated strictly by actual payment transaction dates (never bill generation dates).
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <StatCard title="Bills Generated" value={report.totalBillsGenerated} icon={FileText} tone="sky" />
            <StatCard
              title="Total Amount Billed"
              value={formatMoney(report.totalAmountBilledPaise, settings)}
              icon={TrendingUp}
              tone="indigo"
            />
            <StatCard
              title="Gross Collection"
              value={formatMoney(report.totalPaymentsCollectedPaise, settings)}
              icon={TrendingUp}
              tone="teal"
            />
            <StatCard
              title="Net Collection"
              value={formatMoney(report.netCollectionPaise, settings)}
              subtitle={
                report.totalRefundsPaise > 0
                  ? `Refunds: ${formatMoney(report.totalRefundsPaise, settings)}`
                  : 'After refunds'
              }
              icon={TrendingUp}
              tone="emerald"
            />
            <StatCard
              title="Clinic Outstanding"
              value={formatMoney(report.totalOutstandingPaise, settings)}
              icon={TrendingUp}
              tone="rose"
            />
            <StatCard
              title="Patients Treated"
              value={report.patientsTreatedCount}
              subtitle={`${report.totalTreatmentsCount} treatment(s)`}
              icon={TrendingUp}
              tone="amber"
            />
          </div>

          {/* Sub-Tabs */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="flex overflow-x-auto border-b border-slate-200 px-4 bg-slate-50/50 gap-1">
              {(
                [
                  ['overview', 'Billing vs Collection Chart'],
                  ['modes', 'Payment Mode Report'],
                  ['treatments', 'Treatment-Wise Revenue'],
                  ['patients', 'Patient-Wise Summary'],
                  ['daily', 'Daily Breakdown'],
                ] as [ReportTab, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setActiveTab(k)}
                  className={`px-4 py-3 text-xs font-semibold border-b-2 whitespace-nowrap ${
                    activeTab === k
                      ? 'border-teal-600 text-teal-700 bg-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-5">
              {activeTab === 'overview' && (
                <div>
                  {report.dailyBreakdown.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-12">
                      No billing or collection activity in this date range.
                    </p>
                  ) : (
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={report.dailyBreakdown.map((d) => ({
                            date: formatDate(d.date, settings),
                            billed: paiseToRupees(d.billedPaise),
                            netCollection: paiseToRupees(d.netCollectionPaise),
                          }))}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(v: number) => `${sym}${Number(v).toLocaleString('en-IN')}`} />
                          <Legend />
                          <Bar dataKey="billed" name={`Billed (${sym})`} fill="#0284c7" radius={[4, 4, 0, 0]} />
                          <Bar
                            dataKey="netCollection"
                            name={`Net Collection (${sym})`}
                            fill="#0d9488"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'modes' && (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-4 py-2.5">Payment Mode</th>
                      <th className="text-right px-4 py-2.5">Transactions</th>
                      <th className="text-right px-4 py-2.5">Gross Collected</th>
                      <th className="text-right px-4 py-2.5">Refunded</th>
                      <th className="text-right px-4 py-2.5">Net Collection</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.modeBreakdown.map((m) => (
                      <tr key={m.mode}>
                        <td className="px-4 py-2.5 font-semibold">{m.mode}</td>
                        <td className="px-4 py-2.5 text-right">{m.count}</td>
                        <td className="px-4 py-2.5 text-right">{formatMoney(m.grossPaise, settings)}</td>
                        <td className="px-4 py-2.5 text-right text-rose-600">
                          {formatMoney(m.refundedPaise, settings)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-teal-800">
                          {formatMoney(m.netPaise, settings)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === 'treatments' && (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-4 py-2.5">Treatment Name</th>
                      <th className="text-right px-4 py-2.5">Count</th>
                      <th className="text-right px-4 py-2.5">Billed (Period)</th>
                      <th className="text-right px-4 py-2.5">Collected (Period)</th>
                      <th className="text-right px-4 py-2.5">Total Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.treatmentWiseRevenue.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          No treatment revenue data for this period.
                        </td>
                      </tr>
                    ) : (
                      report.treatmentWiseRevenue.map((t) => (
                        <tr key={t.treatmentName}>
                          <td className="px-4 py-2.5 font-semibold">{t.treatmentName}</td>
                          <td className="px-4 py-2.5 text-right">{t.treatmentCount}</td>
                          <td className="px-4 py-2.5 text-right">{formatMoney(t.billedPaise, settings)}</td>
                          <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">
                            {formatMoney(t.collectedPaise, settings)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-rose-600 font-semibold">
                            {formatMoney(t.outstandingPaise, settings)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {activeTab === 'patients' && (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-4 py-2.5">Patient ID</th>
                      <th className="text-left px-4 py-2.5">Patient Name</th>
                      <th className="text-right px-4 py-2.5">Billed (Period)</th>
                      <th className="text-right px-4 py-2.5">Collected (Period)</th>
                      <th className="text-right px-4 py-2.5">Outstanding</th>
                      <th className="text-right px-4 py-2.5">Advance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.patientWiseSummary.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No patient financial activity in this period.
                        </td>
                      </tr>
                    ) : (
                      report.patientWiseSummary.map((p) => (
                        <tr key={p.patientId}>
                          <td className="px-4 py-2.5 font-mono text-xs text-teal-700">{p.patientCode}</td>
                          <td className="px-4 py-2.5">
                            <button
                              onClick={() => onOpenPatient(p.patientId)}
                              className="font-semibold text-slate-900 hover:text-teal-700"
                            >
                              {p.patientName}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right">{formatMoney(p.billedPaise, settings)}</td>
                          <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">
                            {formatMoney(p.collectedPaise, settings)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-rose-600 font-semibold">
                            {formatMoney(p.outstandingPaise, settings)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-violet-700">
                            {formatMoney(p.advancePaise, settings)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {activeTab === 'daily' && (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs text-slate-600 uppercase">
                      <th className="text-left px-4 py-2.5">Date</th>
                      <th className="text-right px-4 py-2.5">Bills</th>
                      <th className="text-right px-4 py-2.5">Billed</th>
                      <th className="text-right px-4 py-2.5">Gross Collected</th>
                      <th className="text-right px-4 py-2.5">Refunds</th>
                      <th className="text-right px-4 py-2.5">Net Collection</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.dailyBreakdown.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No daily entries in this period.
                        </td>
                      </tr>
                    ) : (
                      report.dailyBreakdown.map((d) => (
                        <tr key={d.date}>
                          <td className="px-4 py-2.5 font-medium">{formatDate(d.date, settings)}</td>
                          <td className="px-4 py-2.5 text-right">{d.billsCount}</td>
                          <td className="px-4 py-2.5 text-right">{formatMoney(d.billedPaise, settings)}</td>
                          <td className="px-4 py-2.5 text-right">{formatMoney(d.collectedPaise, settings)}</td>
                          <td className="px-4 py-2.5 text-right text-rose-600">
                            {formatMoney(d.refundsPaise, settings)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                            {formatMoney(d.netCollectionPaise, settings)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
