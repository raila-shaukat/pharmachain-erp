import React from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  detail?: string;
  tone?: 'neutral' | 'teal' | 'amber' | 'red';
}

const TONE_VALUE_CLASS: Record<NonNullable<StatCardProps['tone']>, string> = {
  neutral: 'text-slate-900',
  teal: 'text-emerald-700',
  amber: 'text-amber-700',
  red: 'text-red-700',
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  detail,
  tone = 'neutral',
}) => {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${TONE_VALUE_CLASS[tone]}`}>
        {value}
      </p>
      {detail && <p className="mt-1.5 text-xs text-slate-500">{detail}</p>}
    </div>
  );
};
