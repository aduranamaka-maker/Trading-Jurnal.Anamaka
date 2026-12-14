import React, { useState } from 'react';
import { formatCurrency } from '../../utils/calculations';
import { useTranslation } from '../../i18n';

export interface BarChartItem {
  label: string;
  subLabel?: string;
  value: number; // e.g. net PnL
  secondaryValue?: number; // e.g. trade count or win rate
  color?: string;
}

interface BarChartProps {
  data: BarChartItem[];
  height?: number;
  valueFormatter?: (val: number) => string;
  secondaryFormatter?: (val: number) => string;
  emptyMessage?: string;
}

export const BarChart: React.FC<BarChartProps> = ({
  data,
  height = 180,
  valueFormatter = (val) => formatCurrency(val),
  secondaryFormatter,
  emptyMessage,
}) => {
  const { t } = useTranslation();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const resolvedEmptyMessage = emptyMessage || t('charts.noPerformanceData');
  const formatSecondary = secondaryFormatter || ((val: number) => `${val} ${t('charts.tradesTooltipSuffix')}`);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-40 w-full items-center justify-center rounded-xl border border-[#252833] tj-chart-well text-xs text-[#6C7482]">
        {resolvedEmptyMessage}
      </div>
    );
  }

  const maxAbs = Math.max(...data.map((d) => Math.abs(d.value)), 1);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-5 items-center justify-between text-xs text-[#98A1AD]">
        {hoverIdx !== null && data[hoverIdx] ? (
          <div className="font-mono tabular-nums text-[#C8D0DA]">
            <span className="font-semibold text-[#DFE5EB]">
              {data[hoverIdx].label}
            </span>
            : {valueFormatter(data[hoverIdx].value)}{' '}
            {data[hoverIdx].secondaryValue !== undefined && (
              <span className="text-[#6C7482]">
                · {formatSecondary(data[hoverIdx].secondaryValue!)}
              </span>
            )}
          </div>
        ) : (
          <span className="text-[#6C7482] font-mono text-[11px]">{t('charts.hoverBarHint')}</span>
        )}
      </div>

      <div
        className="flex w-full items-end gap-2 rounded-xl border border-[#252833] tj-chart-well p-3"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {data.map((item, idx) => {
          const isPositive = item.value >= 0;
          const heightPct = Math.max(8, Math.min(100, (Math.abs(item.value) / maxAbs) * 100));
          const barColor = item.color
            ? item.color
            : isPositive
            ? 'bg-emerald-500 hover:bg-emerald-400'
            : 'bg-rose-500 hover:bg-rose-400';

          return (
            <div
              key={idx}
              className="group flex flex-1 flex-col items-center justify-end h-full cursor-pointer"
              onMouseEnter={() => setHoverIdx(idx)}
            >
              <div className="w-full flex flex-col justify-end items-center flex-1">
                <div
                  className={`w-full max-w-[40px] rounded-t transition-all duration-200 ${barColor} ${
                    hoverIdx === idx ? 'ring-2 ring-[#EF233C]/40' : 'opacity-85'
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </div>
              <div className="mt-2 text-center w-full">
                <p className="truncate font-mono text-[11px] text-[#98A1AD] group-hover:text-[#DFE5EB]">
                  {item.label}
                </p>
                {item.subLabel && (
                  <p className="truncate text-[10px] text-[#6C7482]">
                    {item.subLabel}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
