import React from 'react';

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: 'positive' | 'negative' | 'neutral';
  highlight?: boolean;
  icon?: React.ReactNode;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  trend,
  highlight = false,
  icon,
}) => {
  const valueColor =
    trend === 'positive'
      ? 'text-emerald-400'
      : trend === 'negative'
      ? 'text-rose-400'
      : 'text-slate-100';

  return (
    <div
      className={`rounded-xl border p-4 transition-all duration-150 ${
        highlight
          ? 'border-emerald-500/30 bg-slate-900/80'
          : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700/80'
      }`}
    >
      <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
        <span className="font-medium text-slate-400 tracking-wide">{title}</span>
        {icon && <span className="text-slate-500">{icon}</span>}
      </div>
      <div className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${valueColor}`}>
        {value}
      </div>
      {subtitle && (
        <div className="mt-1 text-xs text-slate-500 font-sans truncate">
          {subtitle}
        </div>
      )}
    </div>
  );
};
