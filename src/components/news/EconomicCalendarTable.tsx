import React, { useMemo } from 'react';
import { EconomicCalendarEvent, EventImpact } from '../../types/calendar';
import { useTimezone } from '../../contexts/TimezoneContext';
import { getDateStringInTimezone, formatDayHeader, formatTime24 } from '../../utils/timezoneUtils';
import { useTranslation } from '../../i18n';
import { resolveDateLocale } from '../../i18n/staticTranslate';
import { resolveEventTitle } from '../../utils/economicEventAbbreviations';
import { AlertTriangle, Calendar as CalendarIcon, Info } from 'lucide-react';

interface EconomicCalendarTableProps {
  events: EconomicCalendarEvent[];
  isLoading: boolean;
  onRefresh?: () => void;
  recentlyUpdatedId?: string | null;
}

const CURRENCY_FLAGS: Record<string, string> = {
  USD: '🇺🇸',
  EUR: '🇪🇺',
  GBP: '🇬🇧',
  JPY: '🇯🇵',
  AUD: '🇦🇺',
  CAD: '🇨🇦',
  CHF: '🇨🇭',
  NZD: '🇳🇿',
  CNY: '🇨🇳',
};

function parseNumericValue(val: string): number | null {
  if (!val) return null;
  const cleaned = val.replace(/[^0-9.-]/g, '');
  if (!cleaned || isNaN(Number(cleaned))) return null;
  return Number(cleaned);
}

function getActualComparisonClass(actual: string, forecast: string): string {
  if (!actual) return 'text-[#6C7482] font-mono';
  if (!forecast) return 'text-[#DFE5EB] font-bold font-mono';

  const actNum = parseNumericValue(actual);
  const fcNum = parseNumericValue(forecast);

  if (actNum === null || fcNum === null) {
    return 'text-[#DFE5EB] font-bold font-mono';
  }

  if (actNum > fcNum) {
    return 'text-emerald-400 font-bold font-mono bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30';
  }
  if (actNum < fcNum) {
    return 'text-rose-400 font-bold font-mono bg-rose-500/15 px-2 py-0.5 rounded border border-rose-500/30';
  }
  return 'text-[#C8D0DA] font-bold font-mono';
}

function renderImpactBadge(impact: EventImpact, t: (k: string) => string) {
  switch (impact) {
    case 'high':
      return (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/35"
          title={t('economicCalendar.highImpactTitle')}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#EF233C]" />
          <span>{t('economicCalendar.high')}</span>
        </span>
      );
    case 'medium':
      return (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/35"
          title={t('economicCalendar.mediumImpactTitle')}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          <span>{t('economicCalendar.medium')}</span>
        </span>
      );
    case 'holiday':
      return (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/35"
          title={t('economicCalendar.holidayTitle')}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
          <span>{t('economicCalendar.holiday')}</span>
        </span>
      );
    case 'low':
    default:
      return (
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#20232C] text-[#98A1AD] border border-[#2D313E]"
          title={t('economicCalendar.lowImpactTitle')}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#6C7482]" />
          <span>{t('economicCalendar.low')}</span>
        </span>
      );
  }
}

function getStatusLabel(status: string, t: (k: string) => string): string {
  switch (status) {
    case 'moved':
      return t('economicCalendar.statusMoved');
    case 'tentative':
      return t('economicCalendar.statusTentative');
    case 'cancelled':
      return t('economicCalendar.statusCancelled');
    case 'scheduled':
    default:
      return t('economicCalendar.statusScheduled');
  }
}

export const EconomicCalendarTable: React.FC<EconomicCalendarTableProps> = ({
  events,
  isLoading,
  onRefresh,
  recentlyUpdatedId,
}) => {
  const { timeZone, currentOption } = useTimezone();
  const { t, language, isRTL } = useTranslation();

  // Group events by local date in user's selected global timezone
  const groupedEvents = useMemo(() => {
    const groups: { dateKey: string; dateHeader: string; items: EconomicCalendarEvent[] }[] = [];
    const map = new Map<string, EconomicCalendarEvent[]>();

    for (const ev of events) {
      const dateKey = getDateStringInTimezone(ev.time, timeZone);
      if (!map.has(dateKey)) {
        map.set(dateKey, []);
      }
      map.get(dateKey)!.push(ev);
    }

    const sortedKeys = Array.from(map.keys()).sort();

    const localeCode = resolveDateLocale(language);

    for (const k of sortedKeys) {
      groups.push({
        dateKey: k,
        dateHeader: formatDayHeader(k, timeZone, localeCode),
        items: map.get(k)!,
      });
    }

    return groups;
  }, [events, timeZone, language]);

  if (isLoading && events.length === 0) {
    return (
      <div className="tj-card flex flex-col items-center justify-center p-12 rounded-2xl border border-[#252833] bg-[#161820] text-[#98A1AD]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#EF233C] border-t-transparent mb-3" />
        <span className="text-xs font-mono">{t('economicCalendar.loadingData')}</span>
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="tj-card flex flex-col items-center justify-center p-12 rounded-2xl border border-[#252833] bg-[#161820] text-[#98A1AD] text-center space-y-2">
        <CalendarIcon className="h-10 w-10 text-[#6C7482] mb-1" />
        <h4 className="text-sm font-semibold text-[#DFE5EB]">{t('economicCalendar.noEventsFound')}</h4>
        <p className="text-xs text-[#98A1AD] max-w-sm">
          {t('economicCalendar.noEventsHint')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Table Container */}
      <div className="tj-card overflow-hidden rounded-2xl border border-[#252833] bg-[#161820] shadow-xl">
        {/* Table Header Bar */}
        <div className="hidden md:grid grid-cols-12 gap-2 px-4 py-2.5 bg-[#14161C] border-b border-[#252833] text-[11px] font-semibold text-[#98A1AD] uppercase tracking-wider">
          <div className="col-span-1">{t('economicCalendar.time')} ({currentOption.offsetLabel})</div>
          <div className="col-span-1 text-center">{t('economicCalendar.currency')}</div>
          <div className="col-span-1 text-center">{t('economicCalendar.impact')}</div>
          <div className="col-span-5">{t('economicCalendar.event')}</div>
          <div className="col-span-1 text-center">{t('economicCalendar.actual')}</div>
          <div className="col-span-1 text-center">{t('economicCalendar.forecast')}</div>
          <div className="col-span-1 text-center">{t('economicCalendar.previous')}</div>
          <div className="col-span-1 text-center">{t('economicCalendar.status')}</div>
        </div>

        {/* Grouped Days */}
        <div className="divide-y divide-[#252833]">
          {groupedEvents.map((group) => (
            <div key={group.dateKey} className="space-y-0">
              {/* Day Header Banner */}
              <div className="flex items-center justify-between px-4 py-2 bg-[#14161C] border-y border-[#252833] text-xs font-semibold text-[#DFE5EB]">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#EF233C]" />
                  <span>{group.dateHeader}</span>
                </div>
                <span className="text-[11px] text-[#98A1AD] font-mono">
                  {group.items.length} {t('economicCalendar.eventsCount')}
                </span>
              </div>

              {/* Event Rows */}
              <div className="divide-y divide-[#252833]/60">
                {group.items.map((event) => {
                  const eventTime = formatTime24(event.time, timeZone);
                  const flag = CURRENCY_FLAGS[event.currency] || '🌐';
                  const actualClass = getActualComparisonClass(event.actual, event.forecast);
                  const isRecentlyUpdated = recentlyUpdatedId === event.id;

                  const resolved = resolveEventTitle(event.fullTitle || event.title, event.currency);
                  const displayAbbr = event.abbreviation || resolved.abbreviation || event.title;
                  const fullSubtitle = event.fullTitle || resolved.fullTitle;
                  const isAbbrDistinct = Boolean(fullSubtitle && fullSubtitle !== displayAbbr);
                  const displayPeriod = event.period || resolved.periodSuffix;
                  const displayActual =
                    event.actual !== undefined && event.actual !== null && String(event.actual).trim() !== ''
                      ? String(event.actual).trim()
                      : '';

                  return (
                    <div
                      key={event.id}
                      className={`group flex flex-col md:grid md:grid-cols-12 gap-2 px-4 py-3 md:py-2.5 transition-colors items-start md:items-center text-xs ${
                        isRecentlyUpdated
                          ? 'bg-[#EF233C]/10 border-y border-[#EF233C]/30 animate-pulse'
                          : 'hover:bg-[#20232C]/60'
                      }`}
                    >
                      {/* Time */}
                      <div className="col-span-1 font-mono tabular-nums text-[#C8D0DA] font-semibold text-[11px] flex items-center gap-1.5 md:block">
                        <span className="md:hidden text-[#98A1AD] font-sans text-[10px]">
                          {t('economicCalendar.time')}:
                        </span>
                        <span>{eventTime}</span>
                      </div>

                      {/* Currency with Flag */}
                      <div className="col-span-1 flex items-center md:justify-center gap-1.5 font-mono font-bold text-[#DFE5EB] text-xs">
                        <span role="img" aria-label={event.currency} className="text-sm">
                          {flag}
                        </span>
                        <span>{event.currency}</span>
                      </div>

                      {/* Impact Badge */}
                      <div className="col-span-1 flex md:justify-center">
                        {renderImpactBadge(event.impact, t)}
                      </div>

                      {/* Prominent Standard Abbreviation & Subtitle */}
                      <div className="col-span-5 flex flex-col min-w-0 pe-1" title={fullSubtitle || event.title}>
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-bold text-[#DFE5EB] text-[13px] tracking-tight group-hover:text-[#EF233C] transition-colors">
                            {displayAbbr}
                          </span>
                          {displayPeriod && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#20232C] text-[#98A1AD] font-mono border border-[#2D313E]">
                              {displayPeriod}
                            </span>
                          )}
                        </div>

                        {/* Full descriptive title under abbreviation */}
                        {isAbbrDistinct && (
                          <span className="text-[11px] text-[#98A1AD] leading-tight truncate mt-0.5 font-normal">
                            {fullSubtitle}
                          </span>
                        )}

                        {/* Moved / Tentative notices */}
                        {event.status === 'moved' && (
                          <span className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span>
                              {t('economicCalendar.moved')}{' '}
                              {event.moved_from
                                ? `(${t('economicCalendar.movedFrom')} ${formatTime24(event.moved_from, timeZone)})`
                                : ''}
                            </span>
                          </span>
                        )}
                        {event.status === 'tentative' && (
                          <span className="text-[10px] text-purple-600 dark:text-purple-400 flex items-center gap-1 mt-0.5">
                            <Info className="h-3 w-3 shrink-0" />
                            <span>{t('economicCalendar.tentative')}</span>
                          </span>
                        )}
                        {event.status === 'cancelled' && (
                          <span className="text-[10px] text-rose-600 dark:text-rose-400 line-through mt-0.5">
                            {t('economicCalendar.cancelled')}
                          </span>
                        )}
                      </div>

                      {/* Actual Value */}
                      <div className="col-span-1 flex md:justify-center items-center gap-1.5 tabular-nums">
                        <span className="md:hidden text-[#98A1AD] text-[10px]">{t('economicCalendar.actual')}:</span>
                        <span className={actualClass}>
                          {displayActual !== '' ? displayActual : '—'}
                        </span>
                      </div>

                      {/* Forecast Value */}
                      <div className="col-span-1 flex md:justify-center items-center gap-1.5 text-[#C8D0DA] font-mono tabular-nums text-[11px]">
                        <span className="md:hidden text-[#98A1AD] text-[10px]">{t('economicCalendar.forecast')}:</span>
                        <span>{event.forecast ? event.forecast : '—'}</span>
                      </div>

                      {/* Previous Value */}
                      <div className="col-span-1 flex md:justify-center items-center gap-1.5 text-[#98A1AD] font-mono tabular-nums text-[11px]">
                        <span className="md:hidden text-[#98A1AD] text-[10px]">{t('economicCalendar.previous')}:</span>
                        <span>{event.previous ? event.previous : '—'}</span>
                      </div>

                      {/* Status indicator */}
                      <div className="col-span-1 flex md:justify-center items-center">
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-medium bg-[#20232C] text-[#98A1AD] border border-[#2D313E]">
                          {getStatusLabel(event.status, t)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
