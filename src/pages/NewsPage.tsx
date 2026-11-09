import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { fetchEconomicCalendar, subscribeToCalendarUpdates } from '../services/calendarService';
import { EconomicCalendarEvent, CalendarFilterState } from '../types/calendar';
import { MarketSessionsPanel } from '../components/news/MarketSessionsPanel';
import { TimezoneSelector } from '../components/news/TimezoneSelector';
import { CalendarFilterBar } from '../components/news/CalendarFilterBar';
import { EconomicCalendarTable } from '../components/news/EconomicCalendarTable';
import { useMarketSessions } from '../hooks/useMarketSessions';
import { useTimezone } from '../contexts/TimezoneContext';
import { isTodayInTimezone, isTomorrowInTimezone, isThisWeekInTimezone, getDateStringInTimezone, formatTime24 } from '../utils/timezoneUtils';
import { RefreshCw, Newspaper, Clock, AlertCircle } from 'lucide-react';
import { useTranslation } from '../i18n';

export const NewsPage: React.FC = () => {
  const { timeZone, currentOption } = useTimezone();
  const { t } = useTranslation();

  // Market sessions live clock and states
  const { sessions, clock } = useMarketSessions(timeZone);

  // Economic calendar state
  const [allEvents, setAllEvents] = useState<EconomicCalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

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

  // Load calendar data
  const loadCalendar = useCallback(async (force = false) => {
    if (force) setIsRefreshing(true);
    else setIsLoading(true);
    setFetchError(null);

    try {
      const data = await fetchEconomicCalendar(force);
      setAllEvents(data);
      setLastSyncTime(new Date());
    } catch (err: any) {
      console.error('Failed to load economic calendar:', err);
      setFetchError(err?.message || 'خطا در بارگذاری تقویم اقتصادی. اتصال اینترنت را بررسی کنید.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Initial mount load + background sync subscription
  useEffect(() => {
    loadCalendar(false);

    // Auto-update every 3 minutes in background when active
    const unsubscribe = subscribeToCalendarUpdates((freshEvents) => {
      setAllEvents(freshEvents);
      setLastSyncTime(new Date());
    }, 180000);

    return () => unsubscribe();
  }, [loadCalendar]);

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

      // 5. Search query filter
      if (filters.searchQuery.trim()) {
        const q = filters.searchQuery.trim().toLowerCase();
        const matchesTitle = ev.title.toLowerCase().includes(q);
        const matchesCurr = ev.currency.toLowerCase().includes(q);
        if (!matchesTitle && !matchesCurr) return false;
      }

      return true;
    });
  }, [allEvents, filters, timeZone]);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Section: Market Sessions & Global Timezone */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Clock className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-100 tracking-tight">
                نشست‌های معاملاتی بازار فارکس • Market Sessions
              </h2>
              <p className="text-[11px] text-slate-400">
                ساعت شروع و پایان و شمارش معکوس زنده نشست‌های سیدنی، توکیو، لندن و نیویورک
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
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Newspaper className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-100 tracking-tight">
                تقویم رویدادهای اقتصادی • Economic Calendar
              </h2>
              <p className="text-[11px] text-slate-400">
                رویدادها، پیش‌بینی‌ها، مقادیر واقعی و بیانیه‌های تأثیرگذار اقتصادی ۷ روز آینده
              </p>
            </div>
          </div>

          {/* Sync status & Manual refresh */}
          <div className="flex items-center gap-3 shrink-0">
            {lastSyncTime && (
              <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                همگام‌شده: {formatTime24(lastSyncTime, timeZone)}
              </span>
            )}
            <button
              type="button"
              onClick={() => loadCalendar(true)}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 border border-slate-700/80 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'در حال به‌روزرسانی...' : 'به‌روزرسانی'}</span>
            </button>
          </div>
        </div>

        {/* Error notification banner if any */}
        {fetchError && (
          <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 flex items-center justify-between text-xs text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{fetchError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadCalendar(true)}
              className="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-medium transition-colors cursor-pointer"
            >
              تلاش مجدد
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
        />
      </section>
    </div>
  );
};
