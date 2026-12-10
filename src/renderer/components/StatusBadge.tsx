import React from 'react';

const COLOR_MAP: Record<string, string> = {
  // Treatment / Visit Status
  Planned: 'bg-sky-50 text-sky-700 border-sky-200',
  'In Progress': 'bg-amber-50 text-amber-700 border-amber-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'On Hold': 'bg-slate-100 text-slate-700 border-slate-300',

  // Appointment Status
  Scheduled: 'bg-sky-50 text-sky-700 border-sky-200',
  Rescheduled: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  'No-Show': 'bg-orange-50 text-orange-700 border-orange-200',

  // Payment Status
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Partial: 'bg-amber-50 text-amber-700 border-amber-200',
  Unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
  Unbilled: 'bg-slate-100 text-slate-600 border-slate-200',

  // Payment Types & Modes
  BillPayment: 'bg-teal-50 text-teal-700 border-teal-200',
  Advance: 'bg-violet-50 text-violet-700 border-violet-200',
  Refund: 'bg-rose-50 text-rose-700 border-rose-200',
  Cash: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  UPI: 'bg-sky-50 text-sky-700 border-sky-200',
  'Debit Card': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Credit Card': 'bg-purple-50 text-purple-700 border-purple-200',
  'Bank Transfer': 'bg-cyan-50 text-cyan-700 border-cyan-200',
  Other: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const StatusBadge: React.FC<{ label: string; className?: string }> = ({ label, className = '' }) => {
  const style = COLOR_MAP[label] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style} ${className}`}
    >
      {label}
    </span>
  );
};
