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

  const stringValue = typeof value === 'number' ? value.toString() : String(value);
  const isLong = stringValue.length > 13;

  return (
    <div
      className={`rounded-xl border p-3 sm:p-4 min-w-0 overflow-hidden flex flex-col justify-between transition-all duration-150 ${
        highlight
          ? 'border-emerald-500/30 bg-slate-900/80 shadow-xs'
          : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700/80'
      }`}
    >
      <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5 min-w-0">
        <span className="font-medium text-slate-400 tracking-wide truncate" title={title}>
          {title}
        </span>
        {icon && <span className="text-slate-500 shrink-0 ms-1">{icon}</span>}
      </div>

      {/* Dynamic responsive font scaling that adapts proportionally to screen and card space */}
      <div
        className={`font-mono font-bold tracking-tight tabular-nums truncate ${valueColor} ${
          isLong
            ? 'text-xs sm:text-sm md:text-base lg:text-lg'
            : 'text-base sm:text-lg md:text-xl lg:text-2xl'
        }`}
        title={stringValue}
        dir="ltr"
      >
        {value}
      </div>

      {subtitle && (
        <div className="mt-1 text-[11px] sm:text-xs text-slate-500 font-sans truncate" title={subtitle}>
          {subtitle}
        </div>
      )}
    </div>
  );
};
