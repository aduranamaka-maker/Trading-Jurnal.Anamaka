import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  TrendingUp,
  TrendingDown,
  Clock,
  ArrowRight,
  Filter,
} from 'lucide-react';
import { Journal, Trade } from '../types';
import {
  calculateDailyPerformanceMap,
  formatCurrency,
  formatPrice,
  formatRMultiple,
} from '../utils/calculations';
import { useTranslation, resolveDateLocale } from '../i18n';
import { useTimezone } from '../contexts/TimezoneContext';

interface CalendarPageProps {
  trades: Trade[];
  journals: Journal[];
  selectedJournalId: string;
  onSelectJournal: (id: string) => void;
  onOpenTrade: (trade: Trade) => void;
}

export const CalendarPage: React.FC<CalendarPageProps> = ({
  trades,
  journals,
  selectedJournalId,
  onSelectJournal,
  onOpenTrade,
}) => {
  const { t, language, isRTL } = useTranslation();
  const { formatTime: tzFormatTime } = useTimezone();

  // Current view date anchor (year and month)
  // Default to October 2026 where the latest trades are seeded
  const [currentDate, setCurrentDate] = useState<Date>(() => {
    if (trades.length > 0) {
      const latest = new Date(trades[0].entryTime);
      return new Date(latest.getFullYear(), latest.getMonth(), 1);
    }
    return new Date(2026, 9, 1);
  });

  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  // Filter trades by journal if needed
  const activeTrades = useMemo(() => {
    if (selectedJournalId === 'all') return trades;
    return trades.filter((t) => t.journalId === selectedJournalId);
  }, [trades, selectedJournalId]);

  // Daily performance map
  const dailyMap = useMemo(() => {
    return calculateDailyPerformanceMap(activeTrades);
  }, [activeTrades]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
    setSelectedDayKey(null);
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
    setSelectedDayKey(null);
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDayKey(null);
  };

  // Month navigation labels with locale awareness (uses Gregorian ar-EG for Arabic)
  const currentLocale = resolveDateLocale(language);
  const monthName = currentDate.toLocaleString(currentLocale, { month: 'long' });

  // Compute days of calendar matrix
  const calendarDays = useMemo(() => {
    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 is Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const days: {
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      data?: { netPnl: number; count: number; trades: Trade[] };
    }[] = [];

    // Prev month padding
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevDate = new Date(year, month - 1, dayNum);
      const key = prevDate.toISOString().split('T')[0];
      days.push({
        dateStr: key,
        dayNumber: dayNum,
        isCurrentMonth: false,
        data: dailyMap.get(key),
      });
    }

    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const date = new Date(year, month, i);
      const key = date.toISOString().split('T')[0];
      days.push({
        dateStr: key,
        dayNumber: i,
        isCurrentMonth: true,
        data: dailyMap.get(key),
      });
    }

    // Next month padding to fill grid to 35 or 42
    const totalSlots = days.length <= 35 ? 35 : 42;
    const remainingSlots = totalSlots - days.length;
    for (let i = 1; i <= remainingSlots; i++) {
      const nextDate = new Date(year, month + 1, i);
      const key = nextDate.toISOString().split('T')[0];
      days.push({
        dateStr: key,
        dayNumber: i,
        isCurrentMonth: false,
        data: dailyMap.get(key),
      });
    }

    return days;
  }, [year, month, dailyMap]);

  // Monthly summary metrics
  const monthSummary = useMemo(() => {
    let monthlyNet = 0;
    let tradingDays = 0;
    let winningDays = 0;
    let losingDays = 0;
    let bestDay = -Infinity;
    let worstDay = Infinity;

    calendarDays.forEach((d) => {
      if (d.isCurrentMonth && d.data && d.data.count > 0) {
        tradingDays++;
        monthlyNet += d.data.netPnl;
        if (d.data.netPnl > 0.001) winningDays++;
        else if (d.data.netPnl < -0.001) losingDays++;

        if (d.data.netPnl > bestDay) bestDay = d.data.netPnl;
        if (d.data.netPnl < worstDay) worstDay = d.data.netPnl;
      }
    });

    return {
      monthlyNet,
      tradingDays,
      winningDays,
      losingDays,
      winDayPct: tradingDays > 0 ? (winningDays / tradingDays) * 100 : 0,
      bestDay: bestDay === -Infinity ? 0 : bestDay,
      worstDay: worstDay === Infinity ? 0 : worstDay,
    };
  }, [calendarDays]);

  const selectedDayTrades = useMemo(() => {
    if (!selectedDayKey) return null;
    return dailyMap.get(selectedDayKey)?.trades || [];
  }, [selectedDayKey, dailyMap]);

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150">
      {/* Top Header / Month Navigator */}
      <div className="tj-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#252833] bg-[#161820] p-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#0D0E12] p-1 border border-[#252833]">
            <button
              onClick={handlePrevMonth}
              aria-label={t('calendar.prevMonth')}
              className="p-1.5 text-[#98A1AD] hover:text-[#DFE5EB] rounded-md hover:bg-[#20232C] transition-colors cursor-pointer"
            >
              {isRTL ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <span className="font-semibold text-sm text-[#DFE5EB] px-3 font-sans">
              {monthName} {year}
            </span>
            <button
              onClick={handleNextMonth}
              aria-label={t('calendar.nextMonth')}
              className="p-1.5 text-[#98A1AD] hover:text-[#DFE5EB] rounded-md hover:bg-[#20232C] transition-colors cursor-pointer"
            >
              {isRTL ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          </div>

          <button
            onClick={handleToday}
            className="px-3 py-1.5 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] rounded-lg border border-[#2D313E] bg-[#20232C] hover:bg-[#252833] transition-colors cursor-pointer"
          >
            {t('calendar.jumpToPresent')}
          </button>
        </div>

        {/* Journal Selector */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#98A1AD]">{t('calendar.journal')}:</span>
          <select
            value={selectedJournalId}
            onChange={(e) => onSelectJournal(e.target.value)}
            className="rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-1.5 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
          >
            <option value="all">{t('calendar.allJournals')}</option>
            {journals.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Monthly KPI Overview Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 font-mono text-xs">
        <div className="tj-card rounded-xl border border-[#252833] bg-[#161820] p-3.5">
          <span className="text-[10px] text-[#6C7482] block uppercase">{t('calendar.monthlyNet')}</span>
          <span
            className={`text-lg font-bold tabular-nums ${
              monthSummary.monthlyNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {monthSummary.monthlyNet >= 0 ? '+' : ''}
            {formatCurrency(monthSummary.monthlyNet)}
          </span>
        </div>
        <div className="tj-card rounded-xl border border-[#252833] bg-[#161820] p-3.5">
          <span className="text-[10px] text-[#6C7482] block uppercase">{t('calendar.tradingDays')}</span>
          <span className="text-lg font-bold text-[#DFE5EB] tabular-nums">
            {monthSummary.tradingDays} {t('common.days')}
          </span>
        </div>
        <div className="tj-card rounded-xl border border-[#252833] bg-[#161820] p-3.5">
          <span className="text-[10px] text-[#6C7482] block uppercase">{t('calendar.winningDays')}</span>
          <span className="text-lg font-bold text-emerald-400 tabular-nums">
            {monthSummary.winningDays} ({monthSummary.winDayPct.toFixed(0)}%)
          </span>
        </div>
        <div className="tj-card rounded-xl border border-[#252833] bg-[#161820] p-3.5">
          <span className="text-[10px] text-[#6C7482] block uppercase">{t('calendar.bestDay')}</span>
          <span className="text-lg font-bold text-emerald-400 tabular-nums">
            +{formatCurrency(monthSummary.bestDay)}
          </span>
        </div>
        <div className="tj-card rounded-xl border border-[#252833] bg-[#161820] p-3.5">
          <span className="text-[10px] text-[#6C7482] block uppercase">{t('calendar.worstDay')}</span>
          <span className="text-lg font-bold text-rose-400 tabular-nums">
            {formatCurrency(monthSummary.worstDay)}
          </span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] overflow-hidden shadow-sm">
        {/* Day of Week Headers */}
        <div className="grid grid-cols-7 border-b border-[#252833] bg-[#14161C] font-mono text-[11px] text-[#98A1AD] text-center py-2.5">
          <span>{t('calendar.sun')}</span>
          <span>{t('calendar.mon')}</span>
          <span>{t('calendar.tue')}</span>
          <span>{t('calendar.wed')}</span>
          <span>{t('calendar.thu')}</span>
          <span>{t('calendar.fri')}</span>
          <span>{t('calendar.sat')}</span>
        </div>

        {/* Days Cells */}
        <div className="grid grid-cols-7 divide-x divide-y divide-[#252833] bg-[#111217]">
          {calendarDays.map((day, idx) => {
            const hasData = day.data && day.data.count > 0;
            const net = day.data ? day.data.netPnl : 0;
            const isPositive = net > 0.001;
            const isNegative = net < -0.001;
            const isSelected = selectedDayKey === day.dateStr;

            return (
              <div
                key={idx}
                onClick={() => {
                  if (hasData) {
                    setSelectedDayKey(isSelected ? null : day.dateStr);
                  }
                }}
                className={`min-h-[92px] p-2 flex flex-col justify-between transition-colors ${
                  day.isCurrentMonth ? 'bg-[#181A21]' : 'bg-[#0D0E12] opacity-45'
                } ${
                  hasData ? 'cursor-pointer hover:bg-[#20232C]' : 'cursor-default'
                } ${
                  isSelected ? 'ring-2 ring-[#EF233C]/70 bg-[#20232C] z-10' : ''
                }`}
              >
                {/* Day Header */}
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono text-xs ${
                      day.isCurrentMonth ? 'text-[#DFE5EB] font-semibold' : 'text-[#6C7482]'
                    }`}
                  >
                    {day.dayNumber}
                  </span>
                  {hasData && (
                    <span className="text-[10px] font-mono text-[#98A1AD] px-1.5 py-0.2 rounded bg-[#20232C]">
                      {day.data!.count} {day.data!.count === 1 ? t('common.trade') : t('common.trades')}
                    </span>
                  )}
                </div>

                {/* Day Trade PnL */}
                {hasData ? (
                  <div className="my-auto pt-1 font-mono text-end">
                    <div
                      className={`text-xs md:text-sm font-bold tabular-nums ${
                        isPositive ? 'text-emerald-400' : isNegative ? 'text-rose-400' : 'text-[#98A1AD]'
                      }`}
                    >
                      {isPositive ? '+' : ''}
                      {formatCurrency(net).replace(/\.00$/, '')}
                    </div>
                  </div>
                ) : (
                  <div className="h-5" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Day Inspect Panel */}
      {selectedDayKey && selectedDayTrades && (
        <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between border-b border-[#252833] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#DFE5EB] flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[#EF233C]" />
                {t('calendar.tradesOnDate', {
                  date: new Date(selectedDayKey + 'T00:00:00').toLocaleDateString(currentLocale, {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  }),
                })}
              </h3>
              <p className="text-xs text-[#98A1AD] mt-0.5">
                {t('calendar.tradesRecordedOnDate', { count: selectedDayTrades.length })}
              </p>
            </div>
            <button
              onClick={() => setSelectedDayKey(null)}
              className="text-xs text-[#98A1AD] hover:text-[#DFE5EB] cursor-pointer"
            >
              {t('common.close')} ✕
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {selectedDayTrades.map((tItem) => (
              <div
                key={tItem.id}
                onClick={() => onOpenTrade(tItem)}
                className="rounded-xl border border-[#252833] bg-[#0D0E12] p-3.5 hover:border-[#343847] transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between font-mono text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[#DFE5EB]">{tItem.symbol}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] ${
                        tItem.direction === 'LONG'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-rose-500/10 text-rose-400'
                      }`}
                    >
                      {tItem.direction === 'LONG' ? t('common.long') : t('common.short')}
                    </span>
                  </div>
                  <span
                    className={`font-bold tabular-nums ${
                      tItem.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {tItem.netPnl >= 0 ? '+' : ''}
                    {formatCurrency(tItem.netPnl)}
                  </span>
                </div>

                <div className="text-[11px] font-mono text-[#98A1AD] flex justify-between">
                  <span>{t('trades.entryPrice')}: {formatPrice(tItem.entryPrice, tItem.symbol)}</span>
                  <span>{formatRMultiple(tItem.rMultiple)}</span>
                </div>

                {tItem.review?.strategy && (
                  <div className="text-[11px] text-[#6C7482] truncate">
                    {t('trades.strategyLabel')}: {tItem.review.strategy}
                  </div>
                )}

                <div className="pt-1 flex items-center justify-between text-[10px] text-[#98A1AD] border-t border-[#252833]">
                  <span>
                    {tzFormatTime(tItem.entryTime, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <span className="text-[#EF233C] hover:opacity-85 font-medium">
                    {t('trades.review')} {isRTL ? '←' : '→'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
