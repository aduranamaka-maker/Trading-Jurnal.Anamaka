import React, { useId } from 'react';
import { useTranslation } from '../../i18n';
import { BrandLogo } from './BrandLogo';

interface CandlestickWaveProps {
  bars?: 5 | 7;
  size?: 'sm' | 'md';
}

const CANDLE_SPECS = [
  { heightClass: 'h-4', color: 'bear', delayClass: 'tj-candle-delay-1' },
  { heightClass: 'h-6', color: 'bull', delayClass: 'tj-candle-delay-2' },
  { heightClass: 'h-5', color: 'bear', delayClass: 'tj-candle-delay-3' },
  { heightClass: 'h-7', color: 'bull', delayClass: 'tj-candle-delay-4' },
  { heightClass: 'h-5', color: 'bull', delayClass: 'tj-candle-delay-5' },
  { heightClass: 'h-6', color: 'bear', delayClass: 'tj-candle-delay-6' },
  { heightClass: 'h-4', color: 'bull', delayClass: 'tj-candle-delay-7' },
] as const;

export const CandlestickWave: React.FC<CandlestickWaveProps> = ({
  bars = 5,
  size = 'md',
}) => {
  const items = CANDLE_SPECS.slice(0, bars);
  const containerHeight = size === 'sm' ? 'h-6' : 'h-8';
  const bodyWidth = size === 'sm' ? 'w-1.5' : 'w-2';

  return (
    <div
      className="flex flex-col items-center gap-1"
      dir="ltr"
      aria-hidden="true"
    >
      <div className={`flex items-end gap-1.5 ${containerHeight}`}>
        {items.map((candle, idx) => {
          const isBull = candle.color === 'bull';
          const bodyBg = isBull
            ? 'bg-emerald-500 shadow-[0_0_10px_rgba(34,197,94,0.35)]'
            : 'bg-[#EF233C] shadow-[0_0_10px_rgba(239,35,60,0.38)]';
          const wickBg = isBull ? 'bg-emerald-400/70' : 'bg-[#EF233C]/70';

          return (
            <div
              key={idx}
              className={`relative flex flex-col items-center justify-end ${candle.heightClass} tj-candle-bar ${candle.delayClass}`}
            >
              <span className={`w-px flex-1 ${wickBg} rounded-full`} />
              <span className={`${bodyWidth} h-[62%] rounded-[2px] ${bodyBg}`} />
              <span className={`w-px h-1 ${wickBg} rounded-full`} />
            </div>
          );
        })}
      </div>
      <div className="h-px w-full min-w-[56px] bg-gradient-to-r from-transparent via-[#343847] to-transparent" />
    </div>
  );
};

interface SweepTrackProps {
  widthClass?: string;
}

const SweepProgressTrack: React.FC<SweepTrackProps> = ({
  widthClass = 'w-52',
}) => (
  <div
    className={`relative h-[2px] ${widthClass} overflow-hidden rounded-full bg-[#252833]`}
    dir="ltr"
    aria-hidden="true"
  >
    <div className="tj-sweep-beam absolute inset-y-0 left-0 w-1/3 rounded-full bg-gradient-to-r from-[#EF233C] via-[#DFE5EB] to-emerald-400 shadow-[0_0_10px_rgba(239,35,60,0.55)]" />
  </div>
);

interface WorkspaceBootLoaderProps {
  label?: string;
}

/**
 * Full-screen orbital brand + live candlestick boot screen for TradeJournal.
 */
export const WorkspaceBootLoader: React.FC<WorkspaceBootLoaderProps> = ({ label }) => {
  const { t } = useTranslation();
  const gradId = useId();

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative z-10 flex flex-col items-center justify-center gap-6 px-6 text-center animate-in fade-in duration-200"
    >
      {/* Orbital Emblem Centerpiece */}
      <div className="relative flex h-32 w-32 items-center justify-center">
        {/* Ambient dual-tone halo */}
        <div
          aria-hidden="true"
          className="tj-logo-breathe pointer-events-none absolute inset-2 rounded-full bg-[radial-gradient(circle,rgba(239,35,60,0.28)_0%,rgba(34,197,94,0.14)_52%,transparent_74%)] blur-xl"
        />

        {/* Outer rotating precision arc */}
        <svg
          viewBox="0 0 128 128"
          className="tj-orbit-cw pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#EF233C" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#DFE5EB" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#22C55E" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <circle
            cx="64"
            cy="64"
            r="58"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeDasharray="110 42 54 42"
          />
        </svg>

        {/* Inner counter-rotating subtle ring */}
        <svg
          viewBox="0 0 128 128"
          className="tj-orbit-ccw pointer-events-none absolute inset-2.5 h-[108px] w-[108px]"
          aria-hidden="true"
        >
          <circle
            cx="64"
            cy="64"
            r="56"
            fill="none"
            stroke="#343847"
            strokeWidth="1"
            strokeLinecap="round"
            strokeDasharray="6 14 24 14"
            opacity="0.7"
          />
        </svg>

        {/* Brand Logo Core */}
        <div className="relative z-10 rounded-2xl p-1 bg-[#111217]/80 shadow-[0_12px_30px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
          <BrandLogo size="xl" />
        </div>
      </div>

      {/* Candlestick Activity + Brand Label + Sweep Bar */}
      <div className="flex flex-col items-center gap-3.5">
        <CandlestickWave bars={5} size="md" />

        <div className="space-y-1">
          <h2 className="text-base font-bold tracking-tight text-[#DFE5EB] font-sans">
            {t('app.name')}
          </h2>
          <p className="text-xs text-[#98A1AD] font-medium">
            {label || t('common.loadingWorkspace')}
          </p>
        </div>

        <SweepProgressTrack widthClass="w-56" />
      </div>
    </div>
  );
};

interface TradingSectionLoaderProps {
  label: string;
  subtitle?: string;
  size?: 'compact' | 'md';
}

/**
 * Reusable section/canvas trading loader with animated candlesticks and crimson-emerald sweep.
 */
export const TradingSectionLoader: React.FC<TradingSectionLoaderProps> = ({
  label,
  subtitle,
  size = 'md',
}) => {
  const isCompact = size === 'compact';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center text-center ${
        isCompact ? 'gap-2.5 py-2' : 'gap-4 py-8'
      }`}
    >
      <div className="relative flex items-center justify-center">
        {!isCompact && (
          <div
            aria-hidden="true"
            className="tj-logo-breathe pointer-events-none absolute -inset-4 rounded-full bg-[radial-gradient(circle,rgba(239,35,60,0.2)_0%,rgba(34,197,94,0.12)_55%,transparent_75%)] blur-lg"
          />
        )}
        <div className="relative flex items-center gap-3 rounded-xl border border-[#252833] bg-[#0D0E12]/90 px-4 py-2.5 shadow-lg">
          <BrandLogo size="xs" />
          <div className="h-4 w-px bg-[#252833]" aria-hidden="true" />
          <CandlestickWave bars={isCompact ? 5 : 7} size="sm" />
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-semibold text-[#DFE5EB]">{label}</p>
        {subtitle && (
          <p className="text-[11px] text-[#98A1AD] max-w-sm">{subtitle}</p>
        )}
      </div>

      <SweepProgressTrack widthClass={isCompact ? 'w-40' : 'w-48'} />
    </div>
  );
};

interface SkeletonProps {
  label: string;
}

/**
 * Economic calendar table skeleton paired with live candlestick loading header.
 */
export const EconomicCalendarSkeleton: React.FC<SkeletonProps> = ({ label }) => {
  const rows = [1, 2, 3, 4, 5];

  return (
    <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] overflow-hidden animate-in fade-in duration-150">
      <div className="border-b border-[#252833] px-5 py-5 bg-[#0D0E12]/50">
        <TradingSectionLoader label={label} size="compact" />
      </div>

      {/* Simulated Day Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#0D0E12] border-b border-[#252833]">
        <div className="h-3 w-36 rounded-md bg-[#20232C] tj-skeleton-wave" />
        <div className="h-3 w-14 rounded-md bg-[#20232C] tj-skeleton-wave" />
      </div>

      {/* Simulated Calendar Rows */}
      <div className="divide-y divide-[#252833]/70">
        {rows.map((row) => (
          <div
            key={row}
            className="grid grid-cols-12 items-center gap-3 px-4 py-3.5"
          >
            <div className="col-span-2 sm:col-span-1">
              <div className="h-3.5 w-11 rounded bg-[#20232C] tj-skeleton-wave" />
            </div>
            <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5">
              <div className="h-4 w-4 rounded-full bg-[#20232C] tj-skeleton-wave shrink-0" />
              <div className="h-3 w-8 rounded bg-[#20232C] tj-skeleton-wave" />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="h-3 w-7 rounded bg-[#20232C] tj-skeleton-wave" />
            </div>
            <div className="col-span-6 sm:col-span-5">
              <div
                className={`h-3.5 rounded bg-[#20232C] tj-skeleton-wave ${
                  row % 2 === 0 ? 'w-4/5' : 'w-3/5'
                }`}
              />
            </div>
            <div className="hidden sm:flex sm:col-span-4 items-center justify-end gap-4">
              <div className="h-3 w-12 rounded bg-[#20232C] tj-skeleton-wave" />
              <div className="h-3 w-12 rounded bg-[#20232C] tj-skeleton-wave" />
              <div className="h-3 w-12 rounded bg-[#20232C] tj-skeleton-wave" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * MT5 connections card list skeleton paired with live candlestick loading header.
 */
export const ConnectionsSkeleton: React.FC<SkeletonProps> = ({ label }) => {
  return (
    <div className="space-y-3 animate-in fade-in duration-150">
      <div className="rounded-xl border border-[#252833] bg-[#0D0E12]/70 px-4 py-4">
        <TradingSectionLoader label={label} size="compact" />
      </div>

      {[1, 2].map((card) => (
        <div
          key={card}
          className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-[#252833] bg-[#0D0E12]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-[#20232C] tj-skeleton-wave shrink-0" />
            <div className="space-y-2">
              <div className="h-3.5 w-40 rounded bg-[#20232C] tj-skeleton-wave" />
              <div className="h-2.5 w-56 rounded bg-[#20232C] tj-skeleton-wave" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-7 w-20 rounded-lg bg-[#20232C] tj-skeleton-wave" />
            <div className="h-7 w-24 rounded-lg bg-[#20232C] tj-skeleton-wave" />
          </div>
        </div>
      ))}
    </div>
  );
};
