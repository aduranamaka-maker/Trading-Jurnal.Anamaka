import React from 'react';
import { MarketSessionState } from '../../types/calendar';
import { Clock, Globe } from 'lucide-react';
import { useTimezone } from '../../contexts/TimezoneContext';
import { useTranslation } from '../../i18n';

interface MarketSessionsPanelProps {
  sessions: MarketSessionState[];
}

export const MarketSessionsPanel: React.FC<MarketSessionsPanelProps> = ({ sessions }) => {
  const { currentOption } = useTimezone();
  const { t } = useTranslation();

  return (
    <div className="space-y-3">
      {/* Sessions Grid: 4 distinct cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {sessions.map((session) => {
          const { config, isOpen, isWeekend, formattedLocalHours, formattedUserHours, countdownFormatted, progressPct } = session;

          // Localized session name
          const sessionName =
            config.id === 'sydney'
              ? t('economicCalendar.sydney')
              : config.id === 'tokyo'
              ? t('economicCalendar.tokyo')
              : config.id === 'london'
              ? t('economicCalendar.london')
              : t('economicCalendar.newYork');

          // Localized status & action text
          const statusLabel = isOpen
            ? t('economicCalendar.sessionOpen')
            : isWeekend
            ? t('economicCalendar.sessionWeekend')
            : t('economicCalendar.sessionClosed');

          const actionLabel = isOpen
            ? t('economicCalendar.closesIn')
            : t('economicCalendar.opensIn');

          return (
            <div
              key={config.id}
              className={`relative overflow-hidden rounded-2xl border transition-all duration-200 p-4 flex flex-col justify-between ${
                isOpen
                  ? 'bg-slate-900/95 border-emerald-500/40 shadow-lg shadow-emerald-500/5 hover:border-emerald-500/60'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
              }`}
            >
              {/* Subtle accent glow if open */}
              {isOpen && (
                <div className="absolute top-0 right-0 h-24 w-24 rounded-bl-full bg-emerald-500/10 pointer-events-none" />
              )}

              {/* Card Header: Session Name, Flag, and Status Dot */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl leading-none" role="img" aria-label={config.cityName}>
                    {config.flag}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-100 tracking-tight flex items-center gap-1.5">
                      <span>{sessionName}</span>
                    </h3>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {config.cityName}
                    </span>
                  </div>
                </div>

                {/* Status Dot & Pill */}
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      isOpen
                        ? 'bg-emerald-400 shadow-xs shadow-emerald-400 animate-pulse'
                        : isWeekend
                        ? 'bg-amber-500/70'
                        : 'bg-slate-600'
                    }`}
                  />
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md border uppercase tracking-wider ${
                      isOpen
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : isWeekend
                        ? 'bg-amber-500/10 text-amber-400/90 border-amber-500/20'
                        : 'bg-slate-800/80 text-slate-400 border-slate-700/60'
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>
              </div>

              {/* Live Countdown Section */}
              <div className="my-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/80">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-400 font-medium flex items-center gap-1">
                    <Clock className="h-3 w-3 text-slate-400" />
                    <span>{actionLabel}</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {t('economicCalendar.live')}
                  </span>
                </div>
                <div
                  className={`text-lg sm:text-xl font-bold font-mono tracking-wider ${
                    isOpen ? 'text-emerald-400' : 'text-slate-200'
                  }`}
                >
                  {countdownFormatted}
                </div>

                {/* Active Session Progress Bar */}
                {isOpen && (
                  <div className="mt-2 w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-emerald-400 h-1.5 rounded-full transition-all duration-1000"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Schedules */}
              <div className="mt-2 pt-2 border-t border-slate-800/60 space-y-1.5 text-[11px]">
                {/* Local City Hours */}
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-slate-400">{t('economicCalendar.localMarketHours')}</span>
                  <span className="font-mono text-slate-300 font-medium">
                    {formattedLocalHours}
                  </span>
                </div>

                {/* Converted to Global Active Timezone */}
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Globe className="h-3 w-3 text-emerald-400/80" />
                    <span className="truncate max-w-[85px] sm:max-w-[95px]">
                      {currentOption.label.split('(')[0].trim()}:
                    </span>
                  </span>
                  <span className="font-mono text-emerald-400 font-semibold">
                    {formattedUserHours}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
