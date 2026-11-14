import React, { useMemo } from 'react';
import {
  TrendingUp,
  Activity,
  Plus,
} from 'lucide-react';
import { Journal, Trade } from '../types';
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
import { useTimezone } from '../contexts/TimezoneContext';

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
  // Filter trades based on active journal
  const filteredTrades = useMemo(() => {
    return trades.filter((trade) => {
      if (selectedJournalId !== 'all' && trade.journalId !== selectedJournalId) {
        return false;
      }
      return true;
    });
  }, [trades, selectedJournalId]);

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

  // Current live account balance (large and prominent)
  const currentBalance = useMemo(() => {
    if (selectedJournalId !== 'all') {
      const activeJournal = journals.find((j) => j.id === selectedJournalId);
      return activeJournal ? activeJournal.currentBalance : initialBalance + metrics.totalNetPnl;
    }
    const sumBal = journals.reduce((acc, j) => acc + (j.currentBalance || 0), 0);
    return sumBal > 0 ? sumBal : initialBalance + metrics.totalNetPnl;
  }, [journals, selectedJournalId, initialBalance, metrics.totalNetPnl]);

  const { formatDate: tzFormatDate } = useTimezone();

  const formatDate = (isoString: string) => {
    return tzFormatDate(isoString, {
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150 min-w-0">
      {/* 1. Main Hero Account Balance Card - Prominently Large */}
      <div className="relative overflow-hidden tj-card rounded-2xl border border-[#252833] bg-[#161820] dark:bg-gradient-to-br dark:from-[#181A21] dark:via-[#12141A] dark:to-[#161820] p-6 sm:p-8 shadow-xl">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#EF233C]/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-[#98A1AD]">
                {selectedJournalId !== 'all'
                  ? (journals.find((j) => j.id === selectedJournalId)?.name || t('journals.accountBalance'))
                  : t('journals.accountBalance')}
              </span>
              <span className="text-[10px] font-mono font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-[#EF233C] text-white shadow-[0_2px_8px_rgba(239,35,60,0.3)]">
                LIVE
              </span>
            </div>
            <div className="mt-2.5 text-4xl sm:text-6xl font-black font-mono tracking-tight tabular-nums text-[#111217] dark:text-[#DFE5EB] flex items-baseline gap-3">
              <span>{formatCurrency(currentBalance)}</span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#98A1AD]">
              <span>{t('overview.startingBalance')}: {formatCurrency(initialBalance)}</span>
              <span>·</span>
              <span className={metrics.totalNetPnl >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                {metrics.totalNetPnl >= 0 ? '+' : ''}{formatCurrency(metrics.totalNetPnl)} ({metrics.totalNetPnl >= 0 ? '+' : ''}{((metrics.totalNetPnl / (initialBalance || 1)) * 100).toFixed(2)}%)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenNewTrade}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EF233C] hover:bg-[#D90429] text-white text-xs font-semibold shadow-[0_2px_12px_rgba(239,35,60,0.32)] transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{t('header.logTrade')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Key 4 Metrics: Net P&L, Win Rate, Total Trades, R/R */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 min-w-0">
        {/* Net Profit / Loss */}
        <MetricCard
          title={t('overview.netPnl')}
          value={`${metrics.totalNetPnl >= 0 ? '+' : ''}${formatCurrency(metrics.totalNetPnl)}`}
          trend={metrics.totalNetPnl >= 0 ? 'positive' : 'negative'}
          subtitle={`${metrics.closedTrades} ${t('overview.closedTrades')}`}
          highlight={true}
        />

        {/* Win Rate */}
        <MetricCard
          title={t('overview.winRate')}
          value={formatPercent(metrics.winRate)}
          trend={metrics.winRate >= 50 ? 'positive' : 'neutral'}
          subtitle={`${metrics.winningTrades}W / ${metrics.losingTrades}L`}
        />

        {/* Total Trades */}
        <MetricCard
          title={t('overview.totalTrades')}
          value={String(filteredTrades.length)}
          trend="neutral"
          subtitle={`${metrics.closedTrades} ${t('trades.closed')} · ${metrics.openTrades} ${t('trades.open')}`}
        />

        {/* R/R (Win/Loss Ratio = Avg Win / |Avg Loss|, keeping Average R Multiple separate) */}
        <MetricCard
          title="R/R"
          value={
            metrics.closedTrades === 0 || (metrics.winningTrades === 0 && metrics.losingTrades === 0)
              ? 'N/A'
              : metrics.losingTrades === 0 && metrics.avgWin > 0
              ? '∞'
              : metrics.winLossRatio.toFixed(2)
          }
          trend={
            metrics.closedTrades === 0 || (metrics.winningTrades === 0 && metrics.losingTrades === 0)
              ? 'neutral'
              : metrics.losingTrades === 0 && metrics.avgWin > 0
              ? 'positive'
              : metrics.winLossRatio >= 1.5
              ? 'positive'
              : metrics.winLossRatio >= 1
              ? 'neutral'
              : 'negative'
          }
          subtitle={`${t('overview.avgRMultiple')}: ${metrics.avgRMultiple !== 0 ? formatRMultiple(metrics.avgRMultiple) : '—'}`}
        />
      </div>

      {/* Chart and Overview Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Equity Curve (8 cols) */}
        <div className="lg:col-span-8 space-y-3 tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#DFE5EB] flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#EF233C]" />
                {t('overview.equityCurve')}
              </h2>
              <p className="text-xs text-[#98A1AD] mt-0.5">
                {t('overview.equityCurveSubtitle')}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#6C7482]">
              {t('overview.startingBalance')}: {formatCurrency(initialBalance)}
            </span>
          </div>

          <EquityCurveChart data={equityPoints} initialBalance={initialBalance} height={260} />
        </div>

        {/* Right: Win/Loss Distribution & Review Queue (4 cols) */}
        <div className="lg:col-span-4 flex flex-col justify-between space-y-4 tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5">
          <div>
            <h2 className="text-sm font-semibold text-[#DFE5EB] mb-1">
              {t('overview.winLossDistribution')}
            </h2>
            <p className="text-xs text-[#98A1AD] mb-4">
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
          <div className="rounded-xl border border-[#252833] bg-[#0D0E12] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#C8D0DA] font-medium flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-amber-400" />
                {t('overview.tradeReviewStatus')}
              </span>
              <span className="font-mono text-amber-400 text-xs">
                {unreviewedCount} {t('overview.unreviewed')}
              </span>
            </div>
            <p className="text-[11px] text-[#98A1AD] leading-relaxed">
              {t('overview.reviewPrompt')}
            </p>
            <div className="pt-1 flex items-center gap-2">
              <button
                onClick={onNavigateToTrades}
                className="w-full text-center py-1.5 text-xs font-medium text-[#EF233C] rounded-lg bg-[#EF233C]/10 hover:bg-[#EF233C]/20 border border-[#EF233C]/25 transition-colors cursor-pointer"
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
        <div className="lg:col-span-5 tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#DFE5EB]">
                {t('overview.weeklyPerformance')}
              </h2>
              <p className="text-xs text-[#98A1AD]">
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
        <div className="lg:col-span-7 tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#DFE5EB]">
                {t('overview.recentActivity')}
              </h2>
              <p className="text-xs text-[#98A1AD]">
                {t('overview.recentActivitySubtitle')}
              </p>
            </div>
            <button
              onClick={onNavigateToTrades}
              className="text-xs text-[#EF233C] hover:opacity-85 font-medium cursor-pointer"
            >
              {t('overview.viewAllTrades')} ({trades.length}) →
            </button>
          </div>

          {recentTrades.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#98A1AD] space-y-2">
              <p className="text-[#C8D0DA] font-medium">
                {t('overview.noTrades')}
              </p>
              <p className="text-[11px] text-[#6C7482]">
                {t('overview.unreviewedTradesPrompt')}
              </p>
              <button
                onClick={onOpenNewTrade}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('header.logTrade')}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-[#252833] text-[#7E8794] font-mono">
                    <th className="pb-2 text-start px-2 py-1.5 rounded-s">{t('trades.symbol')}</th>
                    <th className="pb-2 text-start px-2 py-1.5">{t('trades.direction')}</th>
                    <th className="pb-2 text-start px-2 py-1.5">{t('trades.date')}</th>
                    <th className="pb-2 text-start px-2 py-1.5">{t('trades.volume')}</th>
                    <th className="pb-2 text-start px-2 py-1.5">{t('trades.pnl')}</th>
                    <th className="pb-2 text-start px-2 py-1.5">{t('trades.rMultiple')}</th>
                    <th className="pb-2 text-start px-2 py-1.5 rounded-e">{t('trades.review')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#252833]/60 font-mono">
                  {recentTrades.map((trade) => {
                    const isPositive = trade.netPnl >= 0;
                    return (
                      <tr
                        key={trade.id}
                        onClick={() => onOpenTrade(trade)}
                        className="cursor-pointer hover:bg-[#20232C]/60 transition-colors"
                      >
                        <td className="py-2.5 px-2 font-bold text-[#DFE5EB]">
                          {trade.symbol}
                        </td>
                        <td className="py-2.5 px-2">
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
                        <td className="py-2.5 px-2 text-[#98A1AD]">
                          {formatDate(trade.entryTime)}
                        </td>
                        <td className="py-2.5 px-2 text-[#C8D0DA]">
                          {trade.volume.toFixed(2)}
                        </td>
                        <td
                          className={`py-2.5 px-2 font-semibold tabular-nums ${
                            isPositive ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isPositive ? '+' : ''}
                          {formatCurrency(trade.netPnl)}
                        </td>
                        <td className="py-2.5 px-2 text-[#98A1AD] tabular-nums">
                          {formatRMultiple(trade.rMultiple)}
                        </td>
                        <td className="py-2.5 px-2">
                          {trade.review?.isComplete ? (
                            <span className="text-[10px] text-emerald-400">{t('trades.reviewed')}</span>
                          ) : (
                            <span className="text-[10px] text-amber-500 dark:text-amber-400/80">{t('trades.pendingReview')}</span>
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
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
            <Plus className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#DFE5EB]">
              {t('app.tagline')}
            </h3>
            <p className="text-xs text-[#98A1AD]">
              {t('overview.reviewPrompt')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onOpenNewJournal}
            className="px-3.5 py-2 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] rounded-lg border border-[#2D313E] bg-[#20232C] hover:bg-[#252833] transition-colors cursor-pointer"
          >
            {t('journals.createJournal')}
          </button>
          <button
            onClick={onOpenNewTrade}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors shadow-[0_2px_10px_rgba(239,35,60,0.28)] cursor-pointer"
          >
            {t('header.logTrade')}
          </button>
        </div>
      </div>
    </div>
  );
};
