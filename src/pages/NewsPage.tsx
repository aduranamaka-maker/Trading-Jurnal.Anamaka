import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  fetchEconomicCalendarWithMeta,
  subscribeToCalendarUpdates,
  subscribeToEconomicCalendarRealtime,
} from '../services/calendarService';
import { EconomicCalendarEvent, CalendarFilterState, CalendarFetchResult } from '../types/calendar';
import { MarketSessionsPanel } from '../components/news/MarketSessionsPanel';
import { TimezoneSelector } from '../components/news/TimezoneSelector';
import { CalendarFilterBar } from '../components/news/CalendarFilterBar';
import { EconomicCalendarTable } from '../components/news/EconomicCalendarTable';
import { useMarketSessions } from '../hooks/useMarketSessions';
import { useTimezone } from '../contexts/TimezoneContext';
import {
  isTodayInTimezone,
  isTomorrowInTimezone,
  isThisWeekInTimezone,
  getDateStringInTimezone,
  formatTime24,
} from '../utils/timezoneUtils';
import { matchEventSearch } from '../utils/economicEventAbbreviations';
import { RefreshCw, Newspaper, Clock, AlertCircle } from 'lucide-react';
import { useTranslation } from '../i18n';

export const NewsPage: React.FC = () => {
  const { timeZone } = useTimezone();
  const { t } = useTranslation();

  // Market sessions live clock and states
  const { sessions } = useMarketSessions(timeZone);

  // Economic calendar state
  const [allEvents, setAllEvents] = useState<EconomicCalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [providerSyncTime, setProviderSyncTime] = useState<Date | null>(null);
  const [localRefreshTime, setLocalRefreshTime] = useState<Date | null>(null);
  const [recentlyUpdatedId, setRecentlyUpdatedId] = useState<string | null>(null);

  // Filters state with localStorage preservation
  const [filters, setFilters] = useState<CalendarFilterState>(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const saved = localStorage.getItem('tradejournal_calendar_filters');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return {
      currencies: [],
      impacts: [],
      datePreset: 'this_week',
      customDate: undefined,
      searchQuery: '',
      highImpactOnly: false,
    };
  });

  // Save filters on change
  useEffect(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.setItem('tradejournal_calendar_filters', JSON.stringify(filters));
      } catch {}
    }
  }, [filters]);

  const applyCalendarResult = useCallback((result: CalendarFetchResult) => {
    setAllEvents((prev) => {
      if (prev.length > 0) {
        const prevMap = new Map(prev.map((e) => [e.id, e]));
        const changed = result.events.find((ev) => {
          const old = prevMap.get(ev.id);
          return old && (old.actual !== ev.actual || old.forecast !== ev.forecast || old.status !== ev.status);
        });
        if (changed) {
          setRecentlyUpdatedId(changed.id);
          setTimeout(() => {
            setRecentlyUpdatedId((curr) => (curr === changed.id ? null : curr));
          }, 3500);
        }
      }
      return result.events;
    });

    if (result.meta.providerLastSyncedAt) {
      const parsed = new Date(result.meta.providerLastSyncedAt);
      if (!isNaN(parsed.getTime())) setProviderSyncTime(parsed);
    }
    setLocalRefreshTime(new Date(result.meta.localRefreshedAt));
  }, []);

  // Load calendar data
  const loadCalendar = useCallback(async (force = false, silent = false) => {
    if (!silent) {
      if (force) setIsRefreshing(true);
      else setIsLoading(true);
    }
    setFetchError(null);

    try {
      const result = await fetchEconomicCalendarWithMeta(force);
      applyCalendarResult(result);
    } catch (err: any) {
      console.error('Failed to load economic calendar:', err);
      setFetchError(err?.message || 'Failed to load economic calendar. Check network connection.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [applyCalendarResult]);

  // Initial mount load + Realtime subscription on economic_calendar_feed_meta + background sync
  useEffect(() => {
    loadCalendar(false, false);

    // 1. Listen for revision changes on `economic_calendar_feed_meta`
    const unsubscribeRealtime = subscribeToEconomicCalendarRealtime(
      (meta) => {
        if (meta?.providerLastSyncedAt) {
          const parsed = new Date(meta.providerLastSyncedAt);
          if (!isNaN(parsed.getTime())) setProviderSyncTime(parsed);
        }
        loadCalendar(true, true);
      },
      (meta) => {
        if (meta.providerLastSyncedAt) {
          const parsed = new Date(meta.providerLastSyncedAt);
          if (!isNaN(parsed.getTime())) setProviderSyncTime(parsed);
        }
      }
    );

    // 2. Auto-sync fallback every 3 minutes in background when active
    const unsubscribePolling = subscribeToCalendarUpdates((result) => {
      applyCalendarResult(result);
    }, 180000);

    return () => {
      unsubscribeRealtime();
      unsubscribePolling();
    };
  }, [loadCalendar, applyCalendarResult]);

  // Pure memoized filtering across loaded normalized events
  const filteredEvents = useMemo(() => {
    return allEvents.filter((ev) => {
      // 1. Currency filter
      if (filters.currencies.length > 0 && !filters.currencies.includes(ev.currency)) {
        return false;
      }

      // 2. High-impact only toggle
      if (filters.highImpactOnly && ev.impact !== 'high') {
        return false;
      }

      // 3. Impact filter
      if (filters.impacts.length > 0 && !filters.impacts.includes(ev.impact)) {
        return false;
      }

      // 4. Date filter based on user's active global timezone
      if (filters.datePreset === 'today') {
        if (!isTodayInTimezone(ev.time, timeZone)) return false;
      } else if (filters.datePreset === 'tomorrow') {
        if (!isTomorrowInTimezone(ev.time, timeZone)) return false;
      } else if (filters.datePreset === 'this_week') {
        if (!isThisWeekInTimezone(ev.time, timeZone)) return false;
      } else if (filters.datePreset === 'custom' && filters.customDate) {
        const evDateStr = getDateStringInTimezone(ev.time, timeZone);
        if (evDateStr !== filters.customDate) return false;
      }

      // 5. Search query filter: matches acronyms, full titles, currency, and economic keywords
      if (filters.searchQuery.trim()) {
        if (!matchEventSearch(ev.title, ev.currency, filters.searchQuery)) {
          return false;
        }
      }

      return true;
    });
  }, [allEvents, filters, timeZone]);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Section: Market Sessions & Global Timezone */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-[#252833]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
              <Clock className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#DFE5EB] tracking-tight">
                {t('economicCalendar.marketSessionsTitle')}
              </h2>
              <p className="text-[11px] text-[#98A1AD]">
                {t('economicCalendar.marketSessionsDesc')}
              </p>
            </div>
          </div>

          {/* Global Timezone Selector dropdown */}
          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
            <TimezoneSelector variant="prominent" />
          </div>
        </div>

        {/* 4 Live Market Session Cards */}
        <MarketSessionsPanel sessions={sessions} />
      </section>

      {/* Bottom Section: Economic Calendar */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-[#252833]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
              <Newspaper className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#DFE5EB] tracking-tight">
                {t('economicCalendar.calendarTitle')}
              </h2>
              <p className="text-[11px] text-[#98A1AD]">
                {t('economicCalendar.calendarDesc')}
              </p>
            </div>
          </div>

          {/* Separate Provider Sync vs Local App Refresh Timestamps & Refresh Button */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono text-[#98A1AD]">
              <span>
                {t('economicCalendar.providerSynced')}{' '}
                <strong className="text-[#C8D0DA]">
                  {providerSyncTime ? formatTime24(providerSyncTime, timeZone) : '—'}
                </strong>
              </span>
              <span className="text-[#6C7482]">·</span>
              <span>
                {t('economicCalendar.appRefreshed')}{' '}
                <strong className="text-[#C8D0DA]">
                  {localRefreshTime ? formatTime24(localRefreshTime, timeZone) : '—'}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => loadCalendar(true)}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#161820] hover:bg-[#20232C] text-xs font-medium text-[#DFE5EB] border border-[#2D313E] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#EF233C] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? t('economicCalendar.updating') : t('economicCalendar.refresh')}</span>
            </button>
          </div>
        </div>

        {/* Error notification banner if any */}
        {fetchError && (
          <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 flex items-center justify-between text-xs text-rose-600 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#EF233C]" />
              <span>{fetchError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadCalendar(true)}
              className="px-2.5 py-1 rounded bg-[#EF233C]/15 hover:bg-[#EF233C]/25 text-[#EF233C] font-medium transition-colors cursor-pointer"
            >
              {t('economicCalendar.retry')}
            </button>
          </div>
        )}

        {/* Calendar Filters Bar */}
        <CalendarFilterBar
          filters={filters}
          onChangeFilters={setFilters}
          totalEventsCount={allEvents.length}
          filteredEventsCount={filteredEvents.length}
        />

        {/* Economic Calendar Events Table */}
        <EconomicCalendarTable
          events={filteredEvents}
          isLoading={isLoading}
          onRefresh={() => loadCalendar(true)}
          recentlyUpdatedId={recentlyUpdatedId}
        />
      </section>
    </div>
  );
};
