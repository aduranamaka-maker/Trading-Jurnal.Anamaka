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
    return strategyStats.map((s) => ({
      label: s.strategy.length > 15 ? s.strategy.slice(0, 15) + '…' : s.strategy,
      value: s.totalNetPnl,
      secondaryValue: s.tradesCount,
    }));
  }, [strategyStats]);

  const weekdayBarData: BarChartItem[] = useMemo(() => {
    return dayStats.map((d) => ({
      label: d.dayName.slice(0, 3),
      value: d.totalNetPnl,
      secondaryValue: d.tradesCount,
    }));
  }, [dayStats]);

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
      <div className="rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-cyan-400 shrink-0" />
          <span>
            <strong className="text-slate-200">Demo Analytics Engine:</strong> All statistics below are mathematically generated in real time from your active filtered dataset ({filteredTrades.length} trades).
          </span>
        </div>
      </div>

      {/* Filter Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 text-xs">
        <div>
          <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
            Date Range
          </label>
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as any)}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All History</option>
            <option value="today">Today</option>
            <option value="this_week">This Week</option>
            <option value="this_month">This Month</option>
            <option value="last_30_days">Last 30 Days</option>
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
            Journal
          </label>
          <select
            value={selectedJournalId}
            onChange={(e) => onSelectJournal(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All Journals</option>
            {journals.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
            Symbol
          </label>
          <select
            value={symbolFilter}
            onChange={(e) => setSymbolFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="ALL">All Symbols</option>
            {allSymbols.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
            Strategy
          </label>
          <select
            value={strategyFilter}
            onChange={(e) => setStrategyFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="ALL">All Strategies</option>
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
          title="Filtered Net P&L"
          value={`${metrics.totalNetPnl >= 0 ? '+' : ''}${formatCurrency(metrics.totalNetPnl)}`}
          trend={metrics.totalNetPnl >= 0 ? 'positive' : 'negative'}
          subtitle={`${metrics.closedTrades} closed`}
          highlight={true}
        />
        <MetricCard
          title="Win Rate"
          value={formatPercent(metrics.winRate)}
          subtitle={`${metrics.winningTrades} wins / ${metrics.losingTrades} losses`}
          trend={metrics.winRate >= 50 ? 'positive' : 'neutral'}
        />
        <MetricCard
          title="Profit Factor"
          value={metrics.profitFactor > 99 ? '99.9+' : metrics.profitFactor.toFixed(2)}
          subtitle={`Total profit: ${formatCurrency(metrics.totalProfit)}`}
        />
        <MetricCard
          title="Avg Win / Loss"
          value={`${formatCurrency(metrics.avgWin)} / -${formatCurrency(metrics.avgLoss)}`}
          subtitle={`Ratio: ${(metrics.avgLoss > 0 ? metrics.avgWin / metrics.avgLoss : 0).toFixed(2)}`}
        />
        <MetricCard
          title="Max Drawdown"
          value={`-${formatPercent(metrics.maxDrawdownPercent)}`}
          trend="negative"
          subtitle={`Peak to trough: -${formatCurrency(metrics.maxDrawdownAmount)}`}
        />
        <MetricCard
          title="Avg R-Multiple"
          value={formatRMultiple(metrics.avgRMultiple)}
          subtitle="Risk-adjusted return"
        />
      </div>

      {/* Equity & Drawdown Chart */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              Equity Trajectory & Drawdown Curve
            </h2>
            <p className="text-xs text-slate-400">
              Interactive visual progression across all executed positions
            </p>
          </div>
        </div>
        <EquityCurveChart data={equityPoints} height={250} />
      </div>

      {/* 2-Column: Long vs Short & Day of Week */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Long vs Short Comparison (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Long vs Short Directional Bias
          </h2>

          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            {/* Longs */}
            <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-400 uppercase">Long (Buy)</span>
                <span className="text-[11px] text-slate-500">{metrics.longTradesCount} trades</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block uppercase">Net P&L</span>
                <span
                  className={`text-lg font-bold tabular-nums ${
                    metrics.longNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {metrics.longNetPnl >= 0 ? '+' : ''}
                  {formatCurrency(metrics.longNetPnl)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400 pt-1 border-t border-slate-800">
                <span>Win Rate:</span>
                <span className="text-slate-200 font-semibold">
                  {formatPercent(metrics.longWinRate)}
                </span>
              </div>
            </div>

            {/* Shorts */}
            <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-400 uppercase">Short (Sell)</span>
                <span className="text-[11px] text-slate-500">{metrics.shortTradesCount} trades</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block uppercase">Net P&L</span>
                <span
                  className={`text-lg font-bold tabular-nums ${
                    metrics.shortNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {metrics.shortNetPnl >= 0 ? '+' : ''}
                  {formatCurrency(metrics.shortNetPnl)}
                </span>
              </div>
              <div className="flex justify-between text-slate-400 pt-1 border-t border-slate-800">
                <span>Win Rate:</span>
                <span className="text-slate-200 font-semibold">
                  {formatPercent(metrics.shortWinRate)}
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Comparing long vs short win rates reveals whether your execution performs better in trend continuation or counter-trend pullbacks.
          </p>
        </div>

        {/* Day of Week Performance (7 cols) */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              Performance by Day of Week
            </h2>
            <span className="text-xs font-mono text-slate-500">Mon - Fri</span>
          </div>
          <BarChart
            data={weekdayBarData}
            height={190}
            secondaryFormatter={(val) => `${val} trades`}
          />
        </div>
      </div>

      {/* Performance by Symbol and Strategy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* By Symbol (6 cols) */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-100">
            Performance by Symbol
          </h2>
          <BarChart
            data={symbolBarData}
            height={180}
            secondaryFormatter={(val) => `${val} trades`}
          />
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-slate-800 text-slate-500">
                <tr>
                  <th className="pb-1.5">Symbol</th>
                  <th className="pb-1.5">Trades</th>
                  <th className="pb-1.5">Win Rate</th>
                  <th className="pb-1.5 text-right">Net P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {symbolStats.map((s) => (
                  <tr key={s.symbol} className="hover:bg-slate-800/30">
                    <td className="py-2 font-bold text-slate-200">{s.symbol}</td>
                    <td className="py-2 text-slate-400">{s.tradesCount}</td>
                    <td className="py-2 text-slate-300">{formatPercent(s.winRate)}</td>
                    <td
                      className={`py-2 text-right font-semibold tabular-nums ${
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
        <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-100">
            Performance by Strategy Setup
          </h2>
          <BarChart
            data={strategyBarData}
            height={180}
            secondaryFormatter={(val) => `${val} trades`}
          />
          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-slate-800 text-slate-500">
                <tr>
                  <th className="pb-1.5">Strategy</th>
                  <th className="pb-1.5">Trades</th>
                  <th className="pb-1.5">Win Rate</th>
                  <th className="pb-1.5 text-right">Net P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {strategyStats.map((s) => (
                  <tr key={s.strategy} className="hover:bg-slate-800/30">
                    <td className="py-2 text-slate-200 font-sans truncate max-w-[160px]">
                      {s.strategy}
                    </td>
                    <td className="py-2 text-slate-400">{s.tradesCount}</td>
                    <td className="py-2 text-slate-300">{formatPercent(s.winRate)}</td>
                    <td
                      className={`py-2 text-right font-semibold tabular-nums ${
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
