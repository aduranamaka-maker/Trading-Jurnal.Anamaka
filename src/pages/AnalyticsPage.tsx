import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  TrendingUp,
  Filter,
  DollarSign,
  PieChart,
  Calendar,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Info,
} from 'lucide-react';
import { Journal, Trade, DateRangePreset } from '../types';
import {
  calculateMetrics,
  calculateEquityCurve,
  calculateSymbolPerformance,
  calculateStrategyPerformance,
  calculateDayOfWeekPerformance,
  calculateDistributionBuckets,
  formatCurrency,
  formatPercent,
  formatRMultiple,
} from '../utils/calculations';
import { MetricCard } from '../components/common/MetricCard';
import { EquityCurveChart } from '../components/charts/EquityCurveChart';
import { BarChart, BarChartItem } from '../components/charts/BarChart';
import { useTranslation } from '../i18n';

interface AnalyticsPageProps {
  trades: Trade[];
  journals: Journal[];
  selectedJournalId: string;
  onSelectJournal: (id: string) => void;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  trades,
  journals,
  selectedJournalId,
  onSelectJournal,
}) => {
  const { t } = useTranslation();
  const [dateRange, setDateRange] = useState<DateRangePreset>('all');
  const [symbolFilter, setSymbolFilter] = useState('ALL');
  const [strategyFilter, setStrategyFilter] = useState('ALL');

  // Collect distinct symbols & strategies
  const allSymbols = useMemo(() => {
    const set = new Set<string>();
    trades.forEach((t) => set.add(t.symbol));
    return Array.from(set).sort();
  }, [trades]);

  const allStrategies = useMemo(() => {
    const set = new Set<string>();
    trades.forEach((t) => {
      if (t.review?.strategy) set.add(t.review.strategy);
    });
    return Array.from(set).sort();
  }, [trades]);

  // Filtered dataset
  const filteredTrades = useMemo(() => {
    return trades.filter((t) => {
      if (selectedJournalId !== 'all' && t.journalId !== selectedJournalId) return false;
      if (symbolFilter !== 'ALL' && t.symbol !== symbolFilter) return false;
      if (strategyFilter !== 'ALL' && t.review?.strategy !== strategyFilter) return false;

      if (dateRange === 'all') return true;
      const d = new Date(t.exitTime || t.entryTime);
      const now = new Date();
      if (dateRange === 'today') return d.toDateString() === now.toDateString();
      if (dateRange === 'this_week') {
        const start = new Date(now);
        start.setDate(now.getDate() - now.getDay());
        start.setHours(0, 0, 0, 0);
        return d >= start;
      }
      if (dateRange === 'this_month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      if (dateRange === 'last_30_days') {
        return d >= new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }
      return true;
    });
  }, [trades, selectedJournalId, symbolFilter, strategyFilter, dateRange]);

  // Multi-journal baseline balance calculation (sum of active journals when All selected)
  const initialBalance = useMemo(() => {
    if (selectedJournalId !== 'all') {
      const activeJournal = journals.find((j) => j.id === selectedJournalId);
      return activeJournal ? activeJournal.initialBalance : 100000;
    }
    const totalStartingBalance = journals.reduce((sum, j) => sum + (j.initialBalance || 0), 0);
    return totalStartingBalance > 0 ? totalStartingBalance : 100000;
  }, [journals, selectedJournalId]);

  const metrics = useMemo(() => calculateMetrics(filteredTrades, initialBalance), [filteredTrades, initialBalance]);
  const equityPoints = useMemo(() => calculateEquityCurve(filteredTrades, initialBalance), [filteredTrades, initialBalance]);
  const symbolStats = useMemo(() => calculateSymbolPerformance(filteredTrades), [filteredTrades]);
  const strategyStats = useMemo(() => calculateStrategyPerformance(filteredTrades), [filteredTrades]);
  const dayStats = useMemo(() => calculateDayOfWeekPerformance(filteredTrades), [filteredTrades]);
  const distributionBuckets = useMemo(() => calculateDistributionBuckets(filteredTrades), [filteredTrades]);

  // Bar chart formatters
  const symbolBarData: BarChartItem[] = useMemo(() => {
    return symbolStats.map((s) => ({
      label: s.symbol,
      value: s.totalNetPnl,
      secondaryValue: s.tradesCount,
    }));
  }, [symbolStats]);

  const strategyBarData: BarChartItem[] = useMemo(() => {
    return strategyStats.map((s) => {
      const displayName =
        s.strategy === 'Uncategorized' ? t('analytics.uncategorizedStrategy') : s.strategy;
      return {
        label: displayName.length > 15 ? displayName.slice(0, 15) + '…' : displayName,
        value: s.totalNetPnl,
        secondaryValue: s.tradesCount,
      };
    });
  }, [strategyStats, t]);

  const weekdayBarData: BarChartItem[] = useMemo(() => {
    const dayKeyMap: Record<number, string> = {
      0: 'calendar.sun',
      1: 'calendar.mon',
      2: 'calendar.tue',
      3: 'calendar.wed',
      4: 'calendar.thu',
      5: 'calendar.fri',
      6: 'calendar.sat',
    };
    return dayStats.map((d) => ({
      label: dayKeyMap[d.dayIndex] ? t(dayKeyMap[d.dayIndex]) : d.dayName.slice(0, 3),
      value: d.totalNetPnl,
      secondaryValue: d.tradesCount,
    }));
  }, [dayStats, t]);

  const distBarData: BarChartItem[] = useMemo(() => {
    return distributionBuckets.map((b) => ({
      label: b.label,
      value: b.count,
      secondaryValue: b.pnl,
      color: b.pnl >= 0 ? '#10B981' : '#EF4444',
    }));
  }, [distributionBuckets]);

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150">
      {/* Demo notice banner */}
      <div className="tj-card rounded-xl border border-[#252833] bg-[#161820] px-4 py-3 flex items-center justify-between text-xs text-[#98A1AD]">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-[#EF233C] shrink-0" />
          <span>
            <strong className="text-[#DFE5EB]">{t('analytics.demoEngine')}: </strong>
            {t('analytics.demoNotice', { count: filteredTrades.length })}
          </span>
        </div>
      </div>

      {/* Filter Row */}
      <div className="tj-card grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-[#252833] bg-[#161820] p-4 text-xs">
        <div>
          <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
            {t('analytics.dateRange')}
          </label>
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as any)}
            className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2.5 py-1.5 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
          >
            <option value="all">{t('analytics.allHistory')}</option>
            <option value="today">{t('analytics.today')}</option>
            <option value="this_week">{t('analytics.thisWeek')}</option>
            <option value="this_month">{t('analytics.thisMonth')}</option>
            <option value="last_30_days">{t('analytics.last30Days')}</option>
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
            {t('analytics.journal')}
          </label>
          <select
            value={selectedJournalId}
            onChange={(e) => onSelectJournal(e.target.value)}
            className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2.5 py-1.5 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
          >
            <option value="all">{t('analytics.allJournals')}</option>
            {journals.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
            {t('analytics.symbol')}
          </label>
          <select
            value={symbolFilter}
            onChange={(e) => setSymbolFilter(e.target.value)}
            className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2.5 py-1.5 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
          >
            <option value="ALL">{t('trades.allSymbols')}</option>
            {allSymbols.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
            {t('analytics.strategy')}
          </label>
          <select
            value={strategyFilter}
            onChange={(e) => setStrategyFilter(e.target.value)}
            className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2.5 py-1.5 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
          >
            <option value="ALL">{t('analytics.allStrategies')}</option>
            {allStrategies.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Top Level Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <MetricCard
          title={t('analytics.filteredNetPnl')}
          value={`${metrics.totalNetPnl >= 0 ? '+' : ''}${formatCurrency(metrics.totalNetPnl)}`}
          trend={metrics.totalNetPnl >= 0 ? 'positive' : 'negative'}
          subtitle={t('analytics.closedTrades', { count: metrics.closedTrades })}
          highlight={true}
        />
        <MetricCard
          title={t('overview.winRate')}
          value={formatPercent(metrics.winRate)}
          subtitle={t('analytics.winsLossesCount', { wins: metrics.winningTrades, losses: metrics.losingTrades })}
          trend={metrics.winRate >= 50 ? 'positive' : 'neutral'}
        />
        <MetricCard
          title={t('overview.profitFactor')}
          value={metrics.profitFactor > 99 ? '99.9+' : metrics.profitFactor.toFixed(2)}
          subtitle={t('analytics.totalProfitSubtitle', { amount: formatCurrency(metrics.totalProfit) })}
        />
        <MetricCard
          title={t('overview.avgWinLoss')}
          value={`${formatCurrency(metrics.avgWin)} / -${formatCurrency(metrics.avgLoss)}`}
          subtitle={t('analytics.ratioLabel', {
            ratio:
              metrics.closedTrades === 0 || (metrics.winningTrades === 0 && metrics.losingTrades === 0)
                ? t('overview.notAvailable')
                : metrics.losingTrades === 0 && metrics.avgWin > 0
                ? '∞'
                : metrics.winLossRatio.toFixed(2),
          })}
        />
        <MetricCard
          title={t('overview.maxDrawdown')}
          value={`-${formatPercent(metrics.maxDrawdownPercent)}`}
          trend="negative"
          subtitle={t('analytics.drawdownFromPeak', { amount: formatCurrency(metrics.maxDrawdownAmount) })}
        />
        <MetricCard
          title={t('analytics.avgRMultiple')}
          value={formatRMultiple(metrics.avgRMultiple)}
          subtitle={t('analytics.riskAdjustedReturn')}
        />
      </div>

      {/* Equity & Drawdown Chart */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#DFE5EB] flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#EF233C]" />
              {t('analytics.equityCurveTitle')}
            </h2>
            <p className="text-xs text-[#98A1AD]">
              {t('analytics.equityCurveSubtitle')}
            </p>
          </div>
        </div>
        <EquityCurveChart data={equityPoints} height={250} />
      </div>

      {/* 2-Column: Long vs Short & Day of Week */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Long vs Short Comparison (5 cols) */}
        <div className="lg:col-span-5 tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#DFE5EB]">
            {t('analytics.directionalBiasTitle')}
          </h2>

          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            {/* Longs */}
            <div className="p-4 rounded-xl border border-[#252833] bg-[#0D0E12] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-400 uppercase">{t('trades.longBuy')}</span>
                <span className="text-[11px] text-[#6C7482]">{metrics.longTradesCount} {t('common.trades')}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#6C7482] block uppercase">{t('trades.pnl')}</span>
                <span
                  className={`text-lg font-bold tabular-nums ${
                    metrics.longNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {metrics.longNetPnl >= 0 ? '+' : ''}
                  {formatCurrency(metrics.longNetPnl)}
                </span>
              </div>
              <div className="flex justify-between text-[#98A1AD] pt-1 border-t border-[#252833]">
                <span>{t('overview.winRate')}:</span>
                <span className="text-[#DFE5EB] font-semibold">
                  {formatPercent(metrics.longWinRate)}
                </span>
              </div>
            </div>

            {/* Shorts */}
            <div className="p-4 rounded-xl border border-[#252833] bg-[#0D0E12] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-400 uppercase">{t('trades.shortSell')}</span>
                <span className="text-[11px] text-[#6C7482]">{metrics.shortTradesCount} {t('common.trades')}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#6C7482] block uppercase">{t('trades.pnl')}</span>
                <span
                  className={`text-lg font-bold tabular-nums ${
                    metrics.shortNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {metrics.shortNetPnl >= 0 ? '+' : ''}
                  {formatCurrency(metrics.shortNetPnl)}
                </span>
              </div>
              <div className="flex justify-between text-[#98A1AD] pt-1 border-t border-[#252833]">
                <span>{t('overview.winRate')}:</span>
                <span className="text-[#DFE5EB] font-semibold">
                  {formatPercent(metrics.shortWinRate)}
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#6C7482] leading-relaxed">
            {t('analytics.directionalBiasDesc')}
          </p>
        </div>

        {/* Day of Week Performance (7 cols) */}
        <div className="lg:col-span-7 tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#DFE5EB]">
              {t('analytics.dayOfWeekTitle')}
            </h2>
            <span className="text-xs font-mono text-[#6C7482]">{t('analytics.dayOfWeekSubtitle')}</span>
          </div>
          <BarChart
            data={weekdayBarData}
            height={190}
            secondaryFormatter={(val) => `${val} ${t('common.trades')}`}
          />
        </div>
      </div>

      {/* Performance by Symbol and Strategy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* By Symbol (6 cols) */}
        <div className="lg:col-span-6 tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#DFE5EB]">
            {t('analytics.symbolPerformanceTitle')}
          </h2>
          <BarChart
            data={symbolBarData}
            height={180}
            secondaryFormatter={(val) => `${val} ${t('common.trades')}`}
          />
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-start font-mono text-xs">
              <thead className="border-b border-[#252833] text-[#7E8794]">
                <tr>
                  <th className="pb-1.5 px-2 py-1">{t('analytics.symbolCol')}</th>
                  <th className="pb-1.5 px-2 py-1">{t('analytics.tradesCol')}</th>
                  <th className="pb-1.5 px-2 py-1">{t('analytics.winRateCol')}</th>
                  <th className="pb-1.5 px-2 py-1 text-end">{t('analytics.netPnlCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252833]/70">
                {symbolStats.map((s) => (
                  <tr key={s.symbol} className="hover:bg-[#20232C]/50">
                    <td className="py-2 px-2 font-bold text-[#DFE5EB]">{s.symbol}</td>
                    <td className="py-2 px-2 text-[#98A1AD]">{s.tradesCount}</td>
                    <td className="py-2 px-2 text-[#C8D0DA]">{formatPercent(s.winRate)}</td>
                    <td
                      className={`py-2 px-2 text-end font-semibold tabular-nums ${
                        s.totalNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {s.totalNetPnl >= 0 ? '+' : ''}
                      {formatCurrency(s.totalNetPnl)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* By Strategy (6 cols) */}
        <div className="lg:col-span-6 tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#DFE5EB]">
            {t('analytics.strategyPerformanceTitle')}
          </h2>
          <BarChart
            data={strategyBarData}
            height={180}
            secondaryFormatter={(val) => `${val} ${t('common.trades')}`}
          />
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-start font-mono text-xs">
              <thead className="border-b border-[#252833] text-[#7E8794]">
                <tr>
                  <th className="pb-1.5 px-2 py-1">{t('analytics.strategyCol')}</th>
                  <th className="pb-1.5 px-2 py-1">{t('analytics.tradesCol')}</th>
                  <th className="pb-1.5 px-2 py-1">{t('analytics.winRateCol')}</th>
                  <th className="pb-1.5 px-2 py-1 text-end">{t('analytics.netPnlCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252833]/70">
                {strategyStats.map((s) => (
                  <tr key={s.strategy} className="hover:bg-[#20232C]/50">
                    <td className="py-2 px-2 text-[#DFE5EB] font-sans truncate max-w-[160px]">
                      {s.strategy === 'Uncategorized' ? t('analytics.uncategorizedStrategy') : s.strategy}
                    </td>
                    <td className="py-2 px-2 text-[#98A1AD]">{s.tradesCount}</td>
                    <td className="py-2 px-2 text-[#C8D0DA]">{formatPercent(s.winRate)}</td>
                    <td
                      className={`py-2 px-2 text-end font-semibold tabular-nums ${
                        s.totalNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {s.totalNetPnl >= 0 ? '+' : ''}
                      {formatCurrency(s.totalNetPnl)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
