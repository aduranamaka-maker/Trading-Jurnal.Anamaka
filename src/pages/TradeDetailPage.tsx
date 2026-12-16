import React, { useState } from 'react';
import {
  ArrowLeft,
  Play,
  Camera,
  TrendingUp,
  TrendingDown,
  Maximize2,
  X,
  Plus,
  Edit2,
  AlertCircle,
  CheckCircle2,
  FileText,
  Award,
  Layers,
  Clock,
  DollarSign,
  Activity,
  Loader2,
} from 'lucide-react';
import { ScreenshotMeta, Trade } from '../types';
import {
  formatCurrency,
  formatDuration,
  formatPrice,
  formatRMultiple,
  calculateTradeRMultiple,
  scoreToGrade,
} from '../utils/calculations';
import { useTranslation } from '../i18n';
import { isTradeIncomplete } from './TradesPage';
import { useTimezone } from '../contexts/TimezoneContext';

interface TradeDetailPageProps {
  trade: Trade;
  journalName: string;
  onBack: () => void;
  onSaveReview: (tradeId: string, updatedTrade: Partial<Trade>) => void | Promise<void>;
  onOpenReplay: (trade: Trade) => void;
  onEditTrade?: (trade: Trade) => void;
  timeZone?: string;
}

export const TradeDetailPage: React.FC<TradeDetailPageProps> = ({
  trade,
  journalName,
  onBack,
  onSaveReview,
  onOpenReplay,
  onEditTrade,
  timeZone,
}) => {
  const { t, isRtl } = useTranslation();
  const { formatDateTime: tzFormatDateTime, formatTime: tzFormatTime } = useTimezone();
  const [zoomedScreenshot, setZoomedScreenshot] = useState<string | null>(null);
  const [isUploadingScreenshot, setIsUploadingScreenshot] = useState(false);

  const durationMin =
    trade.entryTime && trade.exitTime
      ? Math.max(0, (new Date(trade.exitTime).getTime() - new Date(trade.entryTime).getTime()) / 60000)
      : 0;

  const isWin = trade.netPnl > 0.001;
  const isLoss = trade.netPnl < -0.001;
  const isIncomplete = isTradeIncomplete(trade);

  const strategyName = trade.review?.strategy || '';
  const notesText = trade.notes || '';
  const tradeGrade =
    trade.setupGrade ||
    trade.review?.setupGrade ||
    (trade.rating || trade.review?.rating
      ? scoreToGrade(trade.rating ?? trade.review?.rating)
      : undefined);
  const rawExitReason = trade.exitReason || trade.review?.exitReason || '';
  const exitReasonKeyMap: Record<string, string> = {
    'Take Profit Hit (TP)': 'trades.exitReasons.targetHit',
    'Target Hit (TP)': 'trades.exitReasons.targetHit',
    'Stop Loss Hit (SL)': 'trades.exitReasons.stopHit',
    'Trailing Stop / Breakeven': 'trades.exitReasons.trailingStop',
    'Trailing Stop': 'trades.exitReasons.trailingStop',
    'Manual Early Exit': 'trades.exitReasons.manualExit',
    'Manual Exit': 'trades.exitReasons.manualExit',
    'Session Close / End of Day': 'trades.exitReasons.sessionClose',
    'Session Close': 'trades.exitReasons.sessionClose',
    'Setup Invalidated': 'trades.exitReasons.setupInvalidated',
    'News Volatility Exit': 'trades.exitReasons.newsExit',
    'Partial Take Profit': 'trades.exitReasons.partialProfit',
    'Partial Profit / Breakeven': 'trades.exitReasons.partialProfit',
  };
  const exitReason = rawExitReason
    ? exitReasonKeyMap[rawExitReason]
      ? t(exitReasonKeyMap[rawExitReason])
      : rawExitReason
    : '';

  const calculatedRMultiple =
    trade.rMultiple !== undefined && trade.rMultiple !== null && !isNaN(trade.rMultiple)
      ? trade.rMultiple
      : calculateTradeRMultiple(
          trade.direction,
          trade.entryPrice,
          trade.exitPrice,
          trade.stopLoss,
          trade.takeProfit,
          trade.status
        );

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Top Navigation Bar & Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252833] pb-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-xs font-medium text-[#98A1AD] hover:text-[#DFE5EB] transition-colors cursor-pointer"
        >
          <ArrowLeft className={`h-4 w-4 ${isRtl ? 'rotate-180' : ''}`} />
          <span>{t('tradeDetail.backToJournal')}</span>
        </button>

        <div className="flex items-center gap-2.5">
          {/* Edit Trade Modal Trigger */}
          {onEditTrade && (
            <button
              type="button"
              onClick={() => onEditTrade(trade)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors cursor-pointer shadow-[0_2px_10px_rgba(239,35,60,0.28)]"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>{t('tradeDetail.editTradeBtn')}</span>
            </button>
          )}

          {/* Replay Entry Point */}
          <button
            type="button"
            onClick={() => onOpenReplay(trade)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#DFE5EB] bg-[#20232C] hover:bg-[#252833] border border-[#2D313E] rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Play className="h-3.5 w-3.5 text-[#EF233C] fill-[#EF233C]" />
            <span>{t('tradeDetail.replayButton')}</span>
          </button>
        </div>
      </div>

      {/* Main Trade Summary Banner */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-4 sm:p-6 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
            <div
              className={`flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl border ${
                trade.direction === 'LONG'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
              }`}
            >
              {trade.direction === 'LONG' ? (
                <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.5]" />
              ) : (
                <TrendingDown className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.5]" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="font-mono text-xl sm:text-2xl font-black tracking-tight text-[#DFE5EB]">
                  {trade.symbol}
                </h1>
                <span
                  className={`px-2 py-0.5 text-[11px] sm:text-xs font-mono font-bold rounded-md ${
                    trade.direction === 'LONG'
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {trade.direction === 'LONG' ? t('common.long') : t('common.short')}
                </span>
                <span className="text-[11px] sm:text-xs px-2 py-0.5 rounded-md bg-[#20232C] text-[#C8D0DA] font-mono font-medium">
                  {trade.status === 'OPEN' ? t('tradeDetail.statusOpen') : t('tradeDetail.statusClosed')}
                </span>

                {isIncomplete ? (
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-amber-500/90 text-[#111217] shadow-xs flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{t('trades.incompleteBadge')}</span>
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>{t('trades.reviewed')}</span>
                  </span>
                )}
              </div>

              <div className="text-xs text-[#98A1AD] truncate">
                {journalName}
              </div>
            </div>
          </div>

          {/* Realized Financial Result / Open Trade State */}
          <div className="w-full sm:w-auto flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 rounded-xl sm:rounded-none border border-[#252833] sm:border-0 bg-[#0D0E12] sm:bg-transparent px-3.5 py-2.5 sm:p-0 shrink-0">
            {trade.status === 'OPEN' ? (
              <>
                <span className="font-mono text-base sm:text-xl font-bold tracking-tight text-sky-600 dark:text-cyan-400 bg-sky-500/10 px-2.5 py-1 rounded-lg border border-sky-500/25">
                  {t('trades.holdingOpenPlaceholder')}
                </span>
                <div className="text-[11px] sm:text-xs font-mono text-[#98A1AD]">
                  {t('common.open')} · {t('tradeDetail.executionDetails')}
                </div>
              </>
            ) : (
              <>
                <div
                  dir="ltr"
                  className={`font-mono text-2xl sm:text-3xl font-black tracking-tight tabular-nums ${
                    isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-[#C8D0DA]'
                  }`}
                >
                  {trade.netPnl >= 0 ? '+' : ''}
                  {formatCurrency(trade.netPnl)}
                </div>
                <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#98A1AD]" dir="ltr">
                  <span>{formatRMultiple(calculatedRMultiple)}</span>
                  {trade.pips !== undefined && (
                    <>
                      <span>·</span>
                      <span>{trade.pips > 0 ? `+${trade.pips}` : trade.pips} {t('tradeDetail.pipsUnit')}</span>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Clean Entry / Exit / Duration Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-3.5 border-t border-[#252833]/80 text-xs">
          <div className="flex items-center justify-between sm:block gap-2 rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/60 sm:bg-transparent px-3 py-2 sm:p-0">
            <span className="text-[11px] text-[#6C7482] sm:block sm:mb-0.5">
              {t('tradeDetail.entryTime')}
            </span>
            <span className="font-mono tabular-nums text-[#DFE5EB] font-medium" dir="ltr">
              {tzFormatDateTime(trade.entryTime)}
            </span>
          </div>

          {trade.exitTime && (
            <>
              <div className="flex items-center justify-between sm:block gap-2 rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/60 sm:bg-transparent px-3 py-2 sm:p-0">
                <span className="text-[11px] text-[#6C7482] sm:block sm:mb-0.5">
                  {t('tradeDetail.exitTime')}
                </span>
                <span className="font-mono tabular-nums text-[#DFE5EB] font-medium" dir="ltr">
                  {tzFormatDateTime(trade.exitTime)}
                </span>
              </div>

              <div className="flex items-center justify-between sm:block gap-2 rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/60 sm:bg-transparent px-3 py-2 sm:p-0">
                <span className="text-[11px] text-[#6C7482] sm:block sm:mb-0.5">
                  {t('tradeDetail.duration')}
                </span>
                <span className="font-mono tabular-nums text-[#DFE5EB] font-semibold" dir="ltr">
                  {formatDuration(durationMin)}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Quick Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 pt-3.5 border-t border-[#252833] font-mono text-xs">
          <div className="rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/50 sm:bg-transparent px-3 py-2 sm:p-0">
            <span className="text-[10px] text-[#6C7482] block uppercase mb-0.5">{t('replay.entryPrice')}</span>
            <span className="text-[#DFE5EB] font-semibold tabular-nums block" dir="ltr">
              {formatPrice(trade.entryPrice, trade.symbol)}
            </span>
          </div>
          <div className="rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/50 sm:bg-transparent px-3 py-2 sm:p-0">
            <span className="text-[10px] text-[#6C7482] block uppercase mb-0.5">{t('replay.exitPrice')}</span>
            <span className="text-[#DFE5EB] font-semibold tabular-nums block" dir="ltr">
              {trade.exitPrice ? formatPrice(trade.exitPrice, trade.symbol) : `— (${t('common.open')})`}
            </span>
          </div>
          <div className="rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/50 sm:bg-transparent px-3 py-2 sm:p-0">
            <span className="text-[10px] text-[#6C7482] block uppercase mb-0.5">{t('trades.volume')}</span>
            <span className="text-[#DFE5EB] font-semibold tabular-nums block">
              {trade.volume.toFixed(2)} {t('common.lotsUnit')}
            </span>
          </div>
          <div className="rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/50 sm:bg-transparent px-3 py-2 sm:p-0">
            <span className="text-[10px] text-[#6C7482] block uppercase mb-0.5">{t('trades.stopLoss')}</span>
            <span className="text-rose-400 font-semibold tabular-nums block" dir="ltr">
              {trade.stopLoss ? formatPrice(trade.stopLoss, trade.symbol) : '—'}
            </span>
          </div>
          <div className="rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/50 sm:bg-transparent px-3 py-2 sm:p-0">
            <span className="text-[10px] text-[#6C7482] block uppercase mb-0.5">{t('trades.takeProfit')}</span>
            <span className="text-emerald-400 font-semibold tabular-nums block" dir="ltr">
              {trade.takeProfit ? formatPrice(trade.takeProfit, trade.symbol) : '—'}
            </span>
          </div>
          <div className="rounded-lg border border-[#252833]/70 sm:border-0 bg-[#0D0E12]/50 sm:bg-transparent px-3 py-2 sm:p-0">
            <span className="text-[10px] text-[#6C7482] block uppercase mb-0.5 truncate">
              {t('tradeDetail.commission')} / {t('tradeDetail.swap')}
            </span>
            <span className="text-[#98A1AD] font-semibold tabular-nums block truncate" dir="ltr">
              -{formatCurrency(trade.commission)} / {formatCurrency(trade.swap)}
            </span>
          </div>
        </div>
      </div>

      {/* Strategy & Journal Summary Card */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 space-y-3.5 shadow-sm">
        <div className="flex items-center justify-between border-b border-[#252833] pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#EF233C]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#DFE5EB]">
              {t('tradeDetail.strategyJournalSummary')}
            </h2>
          </div>
          {onEditTrade && (
            <button
              type="button"
              onClick={() => onEditTrade(trade)}
              className="text-xs font-medium text-[#EF233C] hover:opacity-85 flex items-center gap-1 cursor-pointer transition-opacity"
            >
              <Edit2 className="h-3 w-3" />
              <span>{t('tradeDetail.editNotesBtn')}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Strategy */}
          <div className="rounded-lg border border-[#252833] bg-[#0D0E12] p-3">
            <span className="text-[11px] text-[#6C7482] block mb-1">
              {t('tradeDetail.strategy')}
            </span>
            <span className="text-xs font-semibold text-[#DFE5EB]">
              {strategyName || (
                <span className="text-[#6C7482] italic">
                  {t('tradeDetail.notSpecified')}
                </span>
              )}
            </span>
          </div>

          {/* Trade Rating (A+ / A / B / C / D) */}
          <div className="rounded-lg border border-[#252833] bg-[#0D0E12] p-3">
            <span className="text-[11px] text-[#6C7482] block mb-1.5 flex items-center gap-1">
              <Award className="h-3 w-3 text-[#EF233C]" />
              <span>{t('trades.tradeRatingLabel')}</span>
            </span>
            <div className="flex items-center gap-2">
              {tradeGrade ? (
                <span
                  className={`px-2.5 py-0.5 rounded-md font-mono text-xs font-bold border ${
                    tradeGrade === 'A+' || tradeGrade === 'A'
                      ? 'bg-emerald-500/12 text-emerald-500 dark:text-emerald-400 border-emerald-500/30'
                      : tradeGrade === 'B'
                      ? 'bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/30'
                      : tradeGrade === 'C'
                      ? 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/30'
                      : 'bg-rose-500/12 text-rose-500 dark:text-rose-400 border-rose-500/30'
                  }`}
                >
                  {tradeGrade}
                </span>
              ) : (
                <span className="text-[#6C7482] italic text-xs">
                  {t('tradeDetail.notSpecified')}
                </span>
              )}
            </div>
          </div>

          {/* Exit Reason */}
          <div className="rounded-lg border border-[#252833] bg-[#0D0E12] p-3">
            <span className="text-[11px] text-[#6C7482] block mb-1">
              {t('trades.exitReasonLabel')}
            </span>
            <div className="text-xs font-semibold text-[#DFE5EB]">
              {exitReason ? (
                <span className="text-[#EF233C] bg-[#EF233C]/12 border border-[#EF233C]/25 px-2 py-0.5 rounded-md inline-block font-medium">
                  {exitReason}
                </span>
              ) : (
                <span className="text-[#6C7482] italic">
                  {trade.status === 'OPEN'
                    ? t('tradeDetail.positionOpenLabel')
                    : t('tradeDetail.notSpecified')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Free-text Notes */}
        {notesText && (
          <div className="rounded-lg border border-[#252833] bg-[#0D0E12] p-3.5 space-y-1">
            <span className="text-[11px] text-[#98A1AD] flex items-center gap-1.5 font-medium">
              <FileText className="h-3.5 w-3.5 text-[#EF233C]" />
              <span>{t('tradeDetail.traderNotes')}</span>
            </span>
            <p className="text-xs text-[#C8D0DA] leading-relaxed whitespace-pre-wrap">
              {notesText}
            </p>
          </div>
        )}
      </div>

      {/* Two Column Layout: Execution & Events (Left) vs Screenshots (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (5 cols): Execution Details & Timeline */}
        <div className="lg:col-span-5 space-y-6">
          {/* Section A: Execution Metadata & Data Source */}
          <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-[#252833] pb-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#98A1AD] flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[#EF233C]" />
                <span>{t('tradeDetail.executionDetails')}</span>
              </h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#20232C] text-[#C8D0DA] border border-[#2D313E]">
                {trade.source === 'MANUAL' ? t('tradeDetail.manualSource') : trade.source}
              </span>
            </div>

            <div className="space-y-2.5 text-xs text-[#C8D0DA] font-mono">
              <div className="flex justify-between py-1 border-b border-[#252833]/70">
                <span className="text-[#6C7482]">{t('tradeDetail.ticket')}:</span>
                <span className="font-semibold text-[#DFE5EB]">{trade.mt5Ticket || t('tradeDetail.manualSource')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#252833]/70">
                <span className="text-[#6C7482]">{t('connections.terminalName')}:</span>
                <span>{trade.brokerServer || trade.mt5Account || t('tradeDetail.localManualSource')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#252833]/70">
                <span className="text-[#6C7482]">{t('tradeDetail.grossPnl')}:</span>
                <span className="font-semibold">{formatCurrency(trade.grossPnl)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#252833]/70">
                <span className="text-[#6C7482]">{t('tradeDetail.commission')}:</span>
                <span className="text-[#98A1AD]">-{formatCurrency(trade.commission)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#6C7482]">{t('tradeDetail.swap')}:</span>
                <span>{formatCurrency(trade.swap)}</span>
              </div>
            </div>
          </div>

          {/* Section B: Chronological Event Timeline */}
          <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 shadow-sm">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#98A1AD] mb-4 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#EF233C]" />
              <span>{t('tradeDetail.orderTimeline')} ({trade.events?.length || 0})</span>
            </h2>

            <div className="space-y-4 relative before:absolute before:start-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#252833]">
              {(trade.events || []).map((ev, idx) => {
                const eventKey = `tradeDetail.events.${ev.type}`;
                const translatedEvent = t(eventKey);
                const eventLabel = translatedEvent === eventKey ? ev.type.replace(/_/g, ' ') : translatedEvent;

                return (
                  <div key={ev.id || idx} className="relative flex items-start gap-4 ps-8">
                    <div className="absolute start-3 top-1.5 h-3.5 w-3.5 ltr:-translate-x-1/2 rtl:translate-x-1/2 rounded-full border-2 border-[#181A21] bg-[#EF233C]" />
                    <div className="flex-1 rounded-lg border border-[#252833] bg-[#0D0E12] p-3">
                      <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                        <span className="font-semibold text-[#DFE5EB]">
                          {eventLabel}
                        </span>
                        <span className="text-[#6C7482]">
                          {tzFormatTime(ev.timestamp, {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {ev.price && (
                        <div className="text-xs font-mono text-[#C8D0DA]">
                          {t('tradeDetail.eventPriceLabel')}: {formatPrice(ev.price, trade.symbol)}{' '}
                          {ev.volume ? `· ${t('tradeDetail.eventVolLabel')}: ${ev.volume} ${t('common.lotsUnit')}` : ''}
                        </div>
                      )}
                      {ev.realizedPnl !== undefined && (
                        <div
                          className={`text-xs font-mono font-semibold ${
                            ev.realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {t('tradeDetail.eventRealizedLabel')}: {formatCurrency(ev.realizedPnl)}
                        </div>
                      )}
                      {ev.note && <p className="mt-1 text-xs text-[#98A1AD]">{ev.note}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column (7 cols): Prominent Chart Screenshots Gallery */}
        <div className="lg:col-span-7 space-y-6">
          <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4 border-b border-[#252833] pb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#DFE5EB] flex items-center gap-1.5">
                <Camera className="h-4 w-4 text-[#EF233C]" />
                <span>
                  {t('tradeDetail.chartScreenshots')} ({trade.screenshots?.length || 0})
                </span>
              </h2>

              <label
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#EF233C] bg-[#EF233C]/10 rounded-lg border border-[#EF233C]/30 transition-colors shadow-xs ${
                  isUploadingScreenshot
                    ? 'opacity-60 cursor-not-allowed pointer-events-none'
                    : 'hover:bg-[#EF233C]/20 cursor-pointer'
                }`}
              >
                {isUploadingScreenshot ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>
                  {isUploadingScreenshot ? t('common.uploading') : t('trades.uploadImage')}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={isUploadingScreenshot}
                  className="hidden"
                  onChange={async (e) => {
                    const inputEl = e.currentTarget;
                    const file = inputEl.files?.[0];
                    if (!file || isUploadingScreenshot) return;

                    setIsUploadingScreenshot(true);
                    try {
                      const base64Url = await new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          if (typeof reader.result === 'string') {
                            resolve(reader.result);
                          } else {
                            reject(new Error('Failed to read file'));
                          }
                        };
                        reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
                        reader.readAsDataURL(file);
                      });

                      const newSc: ScreenshotMeta = {
                        id: `sc-${Date.now()}`,
                        type: (trade.screenshots?.length || 0) === 0 ? 'ENTRY' : 'EXIT',
                        timeframe: 'M5',
                        timestamp: new Date().toISOString(),
                        caption: `${t('tradeDetail.manualChartCaption')}: ${file.name}`,
                        url: base64Url,
                      };
                      const updated = [...(trade.screenshots || []), newSc];
                      await onSaveReview(trade.id, { screenshots: updated });
                    } catch (err) {
                      console.error('Failed to read file:', err);
                    } finally {
                      inputEl.value = '';
                      setIsUploadingScreenshot(false);
                    }
                  }}
                />
              </label>
            </div>

            {(() => {
              const uniqueShots = (trade.screenshots || []).filter((sc, idx, arr) => {
                return (
                  arr.findIndex(
                    (other) =>
                      other.id === sc.id ||
                      (other.url && sc.url && other.url === sc.url) ||
                      (other.caption && sc.caption && other.caption === sc.caption && other.type === sc.type)
                  ) === idx
                );
              });

              return uniqueShots.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {uniqueShots.map((sc) => {
                    const shotTypeLabel =
                      sc.type === 'ENTRY'
                        ? t('trades.screenshotTypeEntry')
                        : sc.type === 'EXIT'
                        ? t('trades.screenshotTypeExit')
                        : t('trades.screenshotTypeAnalysis');

                    return (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-[#252833] bg-[#0D0E12] overflow-hidden shadow-sm hover:border-[#343847] transition-all group"
                  >
                    {sc.url ? (
                      <div className="relative aspect-video w-full bg-[#0D0E12] flex flex-col justify-between overflow-hidden">
                        <img
                          src={sc.url}
                          alt={sc.caption || `${trade.symbol} ${t('tradeDetail.screenshots')}`}
                          className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-200"
                          loading="lazy"
                        />
                        <div className="absolute top-2 start-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-xs text-[10px] font-mono text-white border border-white/15">
                          {trade.symbol} · {sc.timeframe} · {shotTypeLabel}
                        </div>
                        <div className="absolute bottom-2 end-2">
                          <button
                            type="button"
                            onClick={() => setZoomedScreenshot(sc.url)}
                            className="flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-xs text-white hover:bg-[#EF233C] border border-white/15 cursor-pointer shadow-sm transition-colors"
                          >
                            <Maximize2 className="h-3 w-3" />
                            <span>{t('tradeDetail.zoomBtn')}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="relative aspect-video w-full bg-[#0D0E12] flex flex-col justify-between p-3 border-b border-[#252833] overflow-hidden">
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#98A1AD]">
                          <span className="font-bold text-[#DFE5EB]">
                            {trade.symbol} · {sc.timeframe} · {shotTypeLabel}
                          </span>
                          <span>{tzFormatTime(sc.timestamp)}</span>
                        </div>
                        <div className="flex items-center justify-center my-auto text-center">
                          <div className="text-xs text-[#6C7482] font-mono">
                            {t('tradeDetail.mt5CaptureCaption')} · {trade.symbol} {sc.timeframe}
                          </div>
                        </div>
                      </div>
                    )}
                    {sc.caption && (
                      <p className="p-2.5 text-xs text-[#C8D0DA] italic border-t border-[#252833] bg-[#14161C]">
                        {sc.caption}
                      </p>
                    )}
                  </div>
                    );
                  })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#2D313E] p-8 text-center bg-[#0D0E12]/50">
                <Camera className="h-8 w-8 text-[#6C7482] mx-auto mb-2 opacity-60" />
                <p className="text-xs font-medium text-[#98A1AD]">
                  {t('tradeDetail.noScreenshots')}
                </p>
                <p className="text-[11px] text-[#6C7482] mt-1 max-w-sm mx-auto">
                  {t('tradeDetail.noScreenshotsHelp')}
                </p>
              </div>
            );
          })()}
          </div>
        </div>
      </div>

      {/* Screenshot Zoom Modal */}
      {zoomedScreenshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setZoomedScreenshot(null)}
        >
          <div
            className="max-w-5xl w-full rounded-2xl border border-[#252833] bg-[#181A21] p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#252833] pb-2">
              <h3 className="text-sm font-bold text-[#DFE5EB] font-mono">
                {trade.symbol} — {t('tradeDetail.screenshots')}
              </h3>
              <button
                type="button"
                onClick={() => setZoomedScreenshot(null)}
                aria-label={t('common.close')}
                className="p-1.5 text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative max-h-[80vh] w-full rounded-xl bg-[#0D0E12] flex items-center justify-center border border-[#252833] overflow-hidden p-1">
              <img
                src={zoomedScreenshot}
                alt={`${trade.symbol} Chart Screenshot`}
                className="max-h-[75vh] w-auto max-w-full object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
