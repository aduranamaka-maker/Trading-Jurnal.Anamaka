import React from 'react';
import { formatPercent } from '../../utils/calculations';
import { useTranslation } from '../../i18n';

interface WinLossDonutProps {
  wins: number;
  losses: number;
  breakeven: number;
  winRate: number;
  size?: number;
}

export const WinLossDonut: React.FC<WinLossDonutProps> = ({
  wins,
  losses,
  breakeven,
  winRate,
  size = 140,
}) => {
  const { t } = useTranslation();
  const total = wins + losses + breakeven;

  if (total === 0) {
    return (
      <div className="flex h-36 w-full items-center justify-center text-xs text-[#6C7482]">
        {t('charts.noTradesRecorded')}
      </div>
    );
  }

  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const winPct = wins / total;
  const lossPct = losses / total;
  const bePct = breakeven / total;

  const winStroke = winPct * circumference;
  const lossStroke = lossPct * circumference;
  const beStroke = bePct * circumference;

  // Offsets
  const winOffset = 0;
  const lossOffset = -winStroke;
  const beOffset = -(winStroke + lossStroke);

  return (
    <div className="flex items-center gap-6">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          {/* Base Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="#252833"
            strokeWidth={strokeWidth}
          />
          {/* Wins (Green) */}
          {wins > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke="#10B981"
              strokeWidth={strokeWidth}
              strokeDasharray={`${winStroke} ${circumference}`}
              strokeDashoffset={winOffset}
            />
          )}
          {/* Losses (Red) */}
          {losses > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke="#EF4444"
              strokeWidth={strokeWidth}
              strokeDasharray={`${lossStroke} ${circumference}`}
              strokeDashoffset={lossOffset}
            />
          )}
          {/* Breakeven (Slate) */}
          {breakeven > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke="#64748B"
              strokeWidth={strokeWidth}
              strokeDasharray={`${beStroke} ${circumference}`}
              strokeDashoffset={beOffset}
            />
          )}
        </svg>

        <div className="absolute flex flex-col items-center justify-center text-center">
          <span className="font-mono text-xl font-bold text-[#DFE5EB] tabular-nums">
            {formatPercent(winRate, 0)}
          </span>
          <span className="text-[10px] uppercase tracking-wider text-[#6C7482]">
            {t('charts.winRateLabel')}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          <span className="text-[#98A1AD]">{t('charts.winsLabel')}</span>
          <span className="font-mono font-semibold text-[#DFE5EB] tabular-nums">
            {wins} ({formatPercent((wins / total) * 100, 0)})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          <span className="text-[#98A1AD]">{t('charts.lossesLabel')}</span>
          <span className="font-mono font-semibold text-[#DFE5EB] tabular-nums">
            {losses} ({formatPercent((losses / total) * 100, 0)})
          </span>
        </div>
        {breakeven > 0 && (
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#6C7482]" />
            <span className="text-[#98A1AD]">{t('charts.beLabel')}</span>
            <span className="font-mono font-semibold text-[#DFE5EB] tabular-nums">
              {breakeven}
            </span>
          </div>
        )}
        <div className="border-t border-[#252833] pt-1 text-[11px] text-[#6C7482]">
          {t('charts.totalLabel')} <span className="font-mono tabular-nums text-[#C8D0DA]">{total}</span> {t('charts.tradesUnit')}
        </div>
      </div>
    </div>
  );
};
