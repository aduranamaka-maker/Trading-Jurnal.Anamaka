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
      : 'text-[#DFE5EB]';

  const stringValue = typeof value === 'number' ? value.toString() : String(value);
  const isLong = stringValue.length > 13;

  return (
    <div
      className={`tj-card rounded-xl border p-3.5 sm:p-4 min-w-0 overflow-hidden flex flex-col justify-between transition-all duration-150 ${
        highlight
          ? 'border-[#EF233C]/40 bg-[#161820] shadow-[0_0_24px_-8px_rgba(239,35,60,0.22)]'
          : 'border-[#252833] bg-[#161820] hover:border-[#343847]'
      }`}
    >
      <div className="flex items-center justify-between text-xs text-[#98A1AD] mb-1.5 min-w-0">
        <span className="font-medium text-[#98A1AD] tracking-wide truncate" title={title}>
          {title}
        </span>
        {icon && <span className="text-[#6C7482] shrink-0 ms-1">{icon}</span>}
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
        <div className="mt-1 text-[11px] sm:text-xs text-[#6C7482] font-sans truncate" title={subtitle}>
          {subtitle}
        </div>
      )}
    </div>
  );
};
