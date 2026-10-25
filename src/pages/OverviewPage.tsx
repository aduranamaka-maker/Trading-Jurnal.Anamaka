import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  Percent,
  Activity,
  Layers,
  Clock,
  BookOpen,
  Plus,
  CheckCircle2,
  Calendar,
  Filter,
} from 'lucide-react';
import { Journal, Trade, DateRangePreset } from '../types';
import {
  calculateMetrics,
  calculateEquityCurve,
  calculateWeeklyPerformance,
  formatCurrency,
  formatPercent,
  formatPrice,
  formatRMultiple,
} from '../utils/calculations';
import { MetricCard } from '../components/common/MetricCard';
import { EquityCurveChart } from '../components/charts/EquityCurveChart';
import { BarChart, BarChartItem } from '../components/charts/BarChart';
import { WinLossDonut } from '../components/charts/WinLossDonut';
import { useTranslation } from '../i18n';

interface OverviewPageProps {
  trades: Trade[];
  journals: Journal[];
  selectedJournalId: string;
  onSelectJournal: (id: string) => void;
  onOpenTrade: (trade: Trade) => void;
  onOpenNewTrade: () => void;
  onOpenNewJournal: () => void;
  onNavigateToTrades: () => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  trades,
  journals,
  selectedJournalId,
  onSelectJournal,
  onOpenTrade,
  onOpenNewTrade,
  onOpenNewJournal,
  onNavigateToTrades,
}) => {
  const { t, language } = useTranslation();
  const [dateRange, setDateRange] = useState<DateRangePreset>('all');

  // Filter trades based on active journal and date range
  const filteredTrades = useMemo(() => {
    return trades.filter((trade) => {
      // Journal filter
      if (selectedJournalId !== 'all' && trade.journalId !== selectedJournalId) {
        return false;
      }

      // Date filter
      if (dateRange === 'all') return true;

      const tradeDate = new Date(trade.exitTime || trade.entryTime);
      const now = new Date();

      if (dateRange === 'today') {
        return tradeDate.toDateString() === now.toDateString();
      }

      if (dateRange === 'this_week') {
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());
        startOfWeek.setHours(0, 0, 0, 0);
        return tradeDate >= startOfWeek;
      }

      if (dateRange === 'this_month') {
        return (
          tradeDate.getMonth() === now.getMonth() &&
          tradeDate.getFullYear() === now.getFullYear()
        );
      }

      if (dateRange === 'last_30_days') {
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        return tradeDate >= thirtyDaysAgo;
      }

      return true;
    });
  }, [trades, selectedJournalId, dateRange]);

  // Multi-journal baseline balance calculation (sum of active journals when All selected)
  const initialBalance = useMemo(() => {
    if (selectedJournalId !== 'all') {
      const activeJournal = journals.find((j) => j.id === selectedJournalId);
      return activeJournal ? activeJournal.initialBalance : 100000;
    }
    const totalStartingBalance = journals.reduce((sum, j) => sum + (j.initialBalance || 0), 0);
    return totalStartingBalance > 0 ? totalStartingBalance : 100000;
  }, [journals, selectedJournalId]);

  // Calculate metrics dynamically based on filtered set
  const metrics = useMemo(
    () => calculateMetrics(filteredTrades, initialBalance),
    [filteredTrades, initialBalance]
  );

  // Calculate equity curve data
  const equityPoints = useMemo(
    () => calculateEquityCurve(filteredTrades, initialBalance),
    [filteredTrades, initialBalance]
  );

  // Weekly performance bar data
  const weeklyData = useMemo(() => {
    const list = calculateWeeklyPerformance(filteredTrades);
    return list.map(
      (w): BarChartItem => ({
        label: w.weekLabel,
        value: w.netPnl,
        secondaryValue: w.count,
      })
    );
  }, [filteredTrades]);

  // Recent closed trades
  const recentTrades = useMemo(() => {
    return [...filteredTrades]
      .sort((a, b) => new Date(b.entryTime).getTime() - new Date(a.entryTime).getTime())
      .slice(0, 6);
  }, [filteredTrades]);

  // Unreviewed trades count
  const unreviewedCount = useMemo(() => {
    return filteredTrades.filter((t) => !t.review?.isComplete).length;
  }, [filteredTrades]);

  const datePresets = [
    { id: 'all', label: t('overview.filterAll') },
    { id: 'today', label: t('overview.filterToday') },
    { id: 'this_week', label: t('overview.filterThisWeek') },
    { id: 'this_month', label: t('overview.filterThisMonth') },
    { id: 'last_30_days', label: t('overview.filter30D') },
  ] as const;

  const formatDate = (isoString: string) => {
    try {
      const localeMap: Record<string, string> = {
        fa: 'fa-IR',
        ar: 'ar-EG',
        'zh-CN': 'zh-CN',
        fr: 'fr-FR',
        en: 'en-US',
      };
      return new Date(isoString).toLocaleDateString(localeMap[language] || 'en-US', {
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return isoString.slice(5, 10);
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150 min-w-0">
      {/* Top Filter and Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-slate-900/40 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 flex items-center gap-1.5 font-medium">
            <Filter className="h-3.5 w-3.5 text-slate-500" /> {t('common.filter')}:
          </span>
          <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800 flex-wrap">
            {datePresets.map((item) => (
              <button
                key={item.id}
                onClick={() => setDateRange(item.id as DateRangePreset)}
                className={`px-2.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  dateRange === item.id
                    ? 'bg-slate-800 text-emerald-400 shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">{t('trades.filterByJournal')}:</span>
          <select
            value={selectedJournalId}
            onChange={(e) => onSelectJournal(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="all">{t('header.allJournals')} ({journals.length})</option>
            {journals.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Metrics Strip - Responsive grid that prevents number overflow */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 min-w-0">
        <MetricCard
          title={t('overview.netPnl')}
          value={`${metrics.totalNetPnl >= 0 ? '+' : ''}${formatCurrency(metrics.totalNetPnl)}`}
          trend={metrics.totalNetPnl >= 0 ? 'positive' : 'negative'}
          subtitle={`${metrics.closedTrades} ${t('overview.closedTrades')}`}
          highlight={true}
        />
        <MetricCard
          title={t('overview.winRate')}
          value={formatPercent(metrics.winRate)}
          trend={metrics.winRate >= 50 ? 'positive' : 'neutral'}
          subtitle={`${metrics.winningTrades}W / ${metrics.losingTrades}L`}
        />
        <MetricCard
          title={t('overview.profitFactor')}
          value={metrics.profitFactor > 99 ? '99.9+' : metrics.profitFactor.toFixed(2)}
          trend={metrics.profitFactor >= 1.5 ? 'positive' : metrics.profitFactor >= 1 ? 'neutral' : 'negative'}
          subtitle={`W/L: ${metrics.winLossRatio.toFixed(2)}`}
        />
        <MetricCard
          title={t('overview.avgWinLoss')}
          value={`${formatCurrency(metrics.avgWin).replace(/\.00$/, '')} / -${formatCurrency(metrics.avgLoss).replace(/\.00$/, '')}`}
          subtitle={`${t('overview.ratio')}: ${(metrics.avgLoss > 0 ? metrics.avgWin / metrics.avgLoss : 0).toFixed(2)}`}
        />
        <MetricCard
          title={t('overview.maxDrawdown')}
          value={`-${formatPercent(metrics.maxDrawdownPercent)}`}
          trend={metrics.maxDrawdownPercent > 10 ? 'negative' : 'neutral'}
          subtitle={`-${formatCurrency(metrics.maxDrawdownAmount).replace(/\.00$/, '')}`}
        />
        <MetricCard
          title={t('overview.expectancy')}
          value={`${metrics.expectancy >= 0 ? '+' : ''}${formatCurrency(metrics.expectancy)}`}
          trend={metrics.expectancy >= 0 ? 'positive' : 'negative'}
          subtitle={t('overview.perTrade')}
        />
      </div>

      {/* Chart and Overview Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Equity Curve (8 cols) */}
        <div className="lg:col-span-8 space-y-3 rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                {t('overview.equityCurve')}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('overview.equityCurveSubtitle')}
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {t('overview.startingBalance')}: {formatCurrency(initialBalance)}
            </span>
          </div>

          <EquityCurveChart data={equityPoints} initialBalance={initialBalance} height={260} />
        </div>

        {/* Right: Win/Loss Distribution & Review Queue (4 cols) */}
        <div className="lg:col-span-4 flex flex-col justify-between space-y-4 rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100 mb-1">
              {t('overview.winLossDistribution')}
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              {t('overview.closedTrades')}
            </p>
            <WinLossDonut
              wins={metrics.winningTrades}
              losses={metrics.losingTrades}
              breakeven={metrics.breakEvenTrades}
              winRate={metrics.winRate}
            />
          </div>

          {/* Quick Action Banner */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-amber-400" />
                {t('overview.tradeReviewStatus')}
              </span>
              <span className="font-mono text-amber-400 text-xs">
                {unreviewedCount} {t('overview.unreviewed')}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {t('overview.reviewPrompt')}
            </p>
            <div className="pt-1 flex items-center gap-2">
              <button
                onClick={onNavigateToTrades}
                className="w-full text-center py-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 transition-colors cursor-pointer"
              >
                {t('overview.reviewTradesLog')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Secondary Row: Weekly P&L Chart & Recent Trades Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weekly Performance Bar Chart (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {t('overview.weeklyPerformance')}
              </h2>
              <p className="text-xs text-slate-400">
                {t('overview.weeklyPerformanceSubtitle')}
              </p>
            </div>
          </div>
          <BarChart
            data={weeklyData}
            height={190}
            emptyMessage={t('overview.noTrades')}
          />
        </div>

        {/* Recent Trades Table (7 cols) */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-800/80 bg-slate-900/50 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {t('overview.recentActivity')}
              </h2>
              <p className="text-xs text-slate-400">
                {t('overview.recentActivitySubtitle')}
              </p>
            </div>
            <button
              onClick={onNavigateToTrades}
              className="text-xs text-emerald-400 hover:text-emerald-300 font-medium cursor-pointer"
            >
              {t('overview.viewAllTrades')} ({trades.length}) →
            </button>
          </div>

          {recentTrades.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 space-y-2">
              <p className="text-slate-300 font-medium">
                {t('overview.noTrades')}
              </p>
              <p className="text-[11px] text-slate-500">
                {t('overview.unreviewedTradesPrompt')}
              </p>
              <button
                onClick={onOpenNewTrade}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('header.logTrade')}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500 font-mono">
                    <th className="pb-2 text-start">{t('trades.symbol')}</th>
                    <th className="pb-2 text-start">{t('trades.direction')}</th>
                    <th className="pb-2 text-start">{t('trades.date')}</th>
                    <th className="pb-2 text-start">{t('trades.volume')}</th>
                    <th className="pb-2 text-start">{t('trades.pnl')}</th>
                    <th className="pb-2 text-start">{t('trades.rMultiple')}</th>
                    <th className="pb-2 text-start">{t('trades.review')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {recentTrades.map((trade) => {
                    const isPositive = trade.netPnl >= 0;
                    return (
                      <tr
                        key={trade.id}
                        onClick={() => onOpenTrade(trade)}
                        className="cursor-pointer hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 font-bold text-slate-200">
                          {trade.symbol}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              trade.direction === 'LONG'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            {trade.direction === 'LONG' ? t('common.long') : t('common.short')}
                          </span>
                        </td>
                        <td className="py-2.5 text-slate-400">
                          {formatDate(trade.entryTime)}
                        </td>
                        <td className="py-2.5 text-slate-300">
                          {trade.volume.toFixed(2)}
                        </td>
                        <td
                          className={`py-2.5 font-semibold tabular-nums ${
                            isPositive ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isPositive ? '+' : ''}
                          {formatCurrency(trade.netPnl)}
                        </td>
                        <td className="py-2.5 text-slate-400 tabular-nums">
                          {formatRMultiple(trade.rMultiple)}
                        </td>
                        <td className="py-2.5">
                          {trade.review?.isComplete ? (
                            <span className="text-[10px] text-emerald-400">{t('trades.reviewed')}</span>
                          ) : (
                            <span className="text-[10px] text-amber-400/80">{t('trades.pendingReview')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Call to action footer strip */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Plus className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-200">
              {t('app.tagline')}
            </h3>
            <p className="text-xs text-slate-400">
              {t('overview.reviewPrompt')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onOpenNewJournal}
            className="px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {t('journals.createJournal')}
          </button>
          <button
            onClick={onOpenNewTrade}
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm cursor-pointer"
          >
            {t('header.logTrade')}
          </button>
        </div>
      </div>
    </div>
  );
};
