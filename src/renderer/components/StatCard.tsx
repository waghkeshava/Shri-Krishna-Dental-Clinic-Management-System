import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: 'teal' | 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo';
  onClick?: () => void;
}

const TONE_MAP = {
  teal: { bg: 'bg-teal-50', text: 'text-teal-600', ring: 'border-teal-100' },
  sky: { bg: 'bg-sky-50', text: 'text-sky-600', ring: 'border-sky-100' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', ring: 'border-emerald-100' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-600', ring: 'border-amber-100' },
  rose: { bg: 'bg-rose-50', text: 'text-rose-600', ring: 'border-rose-100' },
  indigo: { bg: 'bg-indigo-50', text: 'text-indigo-600', ring: 'border-indigo-100' },
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'teal',
  onClick,
}) => {
  const t = TONE_MAP[tone];
  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm hover:shadow-md transition-all ${
        onClick ? 'cursor-pointer hover:border-teal-300' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 truncate">{title}</p>
          <p className="text-xl font-bold text-slate-900 mt-1 tracking-tight">{value}</p>
          {subtitle && <p className="text-[11px] text-slate-500 mt-1 truncate">{subtitle}</p>}
        </div>
        <div className={`p-2.5 rounded-xl border ${t.bg} ${t.text} ${t.ring} shrink-0`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
};
