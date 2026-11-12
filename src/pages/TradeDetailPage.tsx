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
  Smile,
  Award,
  Layers,
  Clock,
  DollarSign,
  Activity,
} from 'lucide-react';
import { ScreenshotMeta, Trade } from '../types';
import {
  formatCurrency,
  formatDuration,
  formatPrice,
  formatRMultiple,
  calculateTradeRMultiple,
} from '../utils/calculations';
import { useTranslation } from '../i18n';
import { isTradeIncomplete } from './TradesPage';
import { useTimezone } from '../contexts/TimezoneContext';

interface TradeDetailPageProps {
  trade: Trade;
  journalName: string;
  onBack: () => void;
  onSaveReview: (tradeId: string, updatedTrade: Partial<Trade>) => void;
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
  const { t, isRtl, language } = useTranslation();
  const { formatDateTime: tzFormatDateTime, formatTime: tzFormatTime } = useTimezone();
  const isFa = language === 'fa';
  const [zoomedScreenshot, setZoomedScreenshot] = useState<string | null>(null);

  const durationMin =
    trade.entryTime && trade.exitTime
      ? Math.max(0, (new Date(trade.exitTime).getTime() - new Date(trade.entryTime).getTime()) / 60000)
      : 0;

  const isWin = trade.netPnl > 0.001;
  const isLoss = trade.netPnl < -0.001;
  const isIncomplete = isTradeIncomplete(trade);

  const dateLocale =
    language === 'fa'
      ? 'fa-IR'
      : language === 'ar'
      ? 'ar-SA'
      : language === 'zh-CN'
      ? 'zh-CN'
      : language === 'fr'
      ? 'fr-FR'
      : 'en-US';

  const EMOTIONS_CONFIG: Record<string, { en: string; fa: string }> = {
    Disciplined: { en: 'Disciplined', fa: 'منضبط و پایبند' },
    Confident: { en: 'Confident', fa: 'با اعتماد به نفس' },
    Patient: { en: 'Patient', fa: 'صبور' },
    FOMO: { en: 'FOMO', fa: 'ترس از دست دادن (FOMO)' },
    Greedy: { en: 'Greedy', fa: 'طمع‌کار' },
    Fearful: { en: 'Fearful', fa: 'مضطرب و ترسو' },
    Revenge: { en: 'Revenge Trading', fa: 'انتقام‌جو' },
    Hesitant: { en: 'Hesitant', fa: 'مردد و بی‌تصمیم' },
    Overconfident: { en: 'Overconfident', fa: 'بیش از حد مطمئن' },
    Frustrated: { en: 'Frustrated', fa: 'عصبی و کلافه' },
  };

  const strategyName = trade.review?.strategy || '';
  const notesText = trade.notes || trade.review?.entryRationale || '';

  const emotionsList: string[] = (() => {
    if (Array.isArray(trade.review?.emotionalState) && trade.review.emotionalState.length > 0) {
      return trade.review.emotionalState
        .flatMap((e: string) => e.split(',').map((s) => s.trim()))
        .filter(Boolean);
    }
    if (trade.emotion) {
      return trade.emotion.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return [];
  })();

  const ratingScore = trade.rating || trade.review?.rating || 0;
  const exitReason = trade.exitReason || trade.review?.exitReason || '';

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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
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
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>{isFa ? 'ویرایش معامله / ژورنال' : 'Edit Trade'}</span>
            </button>
          )}

          {/* Replay Entry Point */}
          <button
            type="button"
            onClick={() => onOpenReplay(trade)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Play className="h-3.5 w-3.5 fill-indigo-400" />
            <span>{t('tradeDetail.replayButton')}</span>
          </button>
        </div>
      </div>

      {/* Main Trade Summary Banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl border ${
                trade.direction === 'LONG'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
              }`}
            >
              {trade.direction === 'LONG' ? (
                <TrendingUp className="h-6 w-6 stroke-[2.5]" />
              ) : (
                <TrendingDown className="h-6 w-6 stroke-[2.5]" />
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono text-2xl font-black tracking-tight text-slate-100">
                  {trade.symbol}
                </h1>
                <span
                  className={`px-2 py-0.5 text-xs font-mono font-bold rounded-md ${
                    trade.direction === 'LONG'
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {trade.direction}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 font-mono font-medium">
                  {trade.status}
                </span>

                {isIncomplete ? (
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-amber-500/90 text-slate-950 shadow-xs flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    <span>{isFa ? 'ناقص (نیازمند تکمیل)' : 'Incomplete'}</span>
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>{t('trades.reviewed')}</span>
                  </span>
                )}

                <span className="text-xs text-slate-400">· {journalName}</span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
                <span>
                  {t('tradeDetail.entryTime')}: {tzFormatDateTime(trade.entryTime)}
                </span>
                {trade.exitTime && (
                  <>
                    <span>·</span>
                    <span>
                      {t('tradeDetail.exitTime')}: {tzFormatDateTime(trade.exitTime)}
                    </span>
                    <span>·</span>
                    <span>
                      {t('tradeDetail.duration')}: {formatDuration(durationMin)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Realized Financial Result / Open Trade State */}
          <div className="text-end">
            {trade.status === 'OPEN' ? (
              <div>
                <span className="font-mono text-xl font-bold tracking-tight text-cyan-400 bg-cyan-500/10 px-3 py-1 rounded-lg border border-cyan-500/20">
                  {t('trades.holdingOpenPlaceholder')}
                </span>
                <div className="mt-1 text-xs font-mono text-slate-400">
                  {t('common.open')} · {t('tradeDetail.executionDetails')}
                </div>
              </div>
            ) : (
              <>
                <div
                  className={`font-mono text-3xl font-black tracking-tight tabular-nums ${
                    isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-300'
                  }`}
                >
                  {trade.netPnl >= 0 ? '+' : ''}
                  {formatCurrency(trade.netPnl)}
                </div>
                <div className="mt-1 flex items-center justify-end gap-2 text-xs font-mono text-slate-400">
                  <span>{formatRMultiple(calculatedRMultiple)}</span>
                  {trade.pips !== undefined && (
                    <>
                      <span>·</span>
                      <span>{trade.pips > 0 ? `+${trade.pips}` : trade.pips} pips</span>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Quick Stats Strip */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 pt-4 border-t border-slate-800/80 font-mono text-xs">
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('replay.entryPrice')}</span>
            <span className="text-slate-200 font-semibold">{formatPrice(trade.entryPrice, trade.symbol)}</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('replay.exitPrice')}</span>
            <span className="text-slate-200 font-semibold">
              {trade.exitPrice ? formatPrice(trade.exitPrice, trade.symbol) : `— (${t('common.open')})`}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('trades.volume')}</span>
            <span className="text-slate-200 font-semibold">{trade.volume.toFixed(2)} Lots</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('trades.stopLoss')}</span>
            <span className="text-rose-400 font-semibold">
              {trade.stopLoss ? formatPrice(trade.stopLoss, trade.symbol) : '—'}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('trades.takeProfit')}</span>
            <span className="text-emerald-400 font-semibold">
              {trade.takeProfit ? formatPrice(trade.takeProfit, trade.symbol) : '—'}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">
              {t('tradeDetail.commission')} / {t('tradeDetail.swap')}
            </span>
            <span className="text-slate-400 font-semibold">
              -{formatCurrency(trade.commission)} / {formatCurrency(trade.swap)}
            </span>
          </div>
        </div>
      </div>

      {/* Strategy & Journal Summary Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 space-y-3.5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              {isFa ? 'استراتژی و نکات ثبت شده معامله' : 'Strategy & Journal Summary'}
            </h2>
          </div>
          {onEditTrade && (
            <button
              type="button"
              onClick={() => onEditTrade(trade)}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Edit2 className="h-3 w-3" />
              <span>{isFa ? 'ویرایش نکات' : 'Edit notes'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Strategy */}
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3">
            <span className="text-[11px] text-slate-500 block mb-1">
              {t('tradeDetail.strategy')}
            </span>
            <span className="text-xs font-semibold text-slate-200">
              {strategyName || (
                <span className="text-slate-500 italic">
                  {isFa ? 'مشخص نشده' : 'Not specified'}
                </span>
              )}
            </span>
          </div>

          {/* Psychology & Emotion */}
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3">
            <span className="text-[11px] text-slate-500 block mb-1.5 flex items-center gap-1">
              <Smile className="h-3 w-3 text-indigo-400" />
              <span>{isFa ? 'روانشناسی و احساس' : 'Emotion & Psychology'}</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {emotionsList.length > 0 ? (
                emotionsList.map((tag) => {
                  const cfg = EMOTIONS_CONFIG[tag];
                  const label = isFa ? (cfg?.fa || tag) : (cfg?.en || tag);
                  return (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/30"
                    >
                      {label}
                    </span>
                  );
                })
              ) : (
                <span className="text-slate-500 italic text-xs">
                  {isFa ? 'مشخص نشده' : 'Not specified'}
                </span>
              )}
              {ratingScore > 0 && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  {ratingScore} ★
                </span>
              )}
            </div>
          </div>

          {/* Exit Reason */}
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3">
            <span className="text-[11px] text-slate-500 block mb-1">
              {isFa ? 'دلیل خروج از معامله' : 'Exit Reason'}
            </span>
            <div className="text-xs font-semibold text-slate-200">
              {exitReason ? (
                <span className="text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-md inline-block font-medium">
                  {exitReason}
                </span>
              ) : (
                <span className="text-slate-500 italic">
                  {trade.status === 'OPEN'
                    ? (isFa ? 'معامله باز است' : 'Position Open')
                    : (isFa ? 'مشخص نشده' : 'Not specified')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Free-text Notes */}
        {notesText && (
          <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3.5 space-y-1">
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5 font-medium">
              <FileText className="h-3.5 w-3.5 text-sky-400" />
              <span>{isFa ? 'یادداشت‌های معامله‌گر' : 'Trader Notes'}</span>
            </span>
            <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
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
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-slate-400" />
                <span>{t('tradeDetail.executionDetails')}</span>
              </h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                {trade.source}
              </span>
            </div>

            <div className="space-y-2.5 text-xs text-slate-300 font-mono">
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-500">{t('tradeDetail.ticket')}:</span>
                <span className="font-semibold text-slate-200">{trade.mt5Ticket || 'Manual'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-500">{t('connections.terminalName')}:</span>
                <span>{trade.brokerServer || trade.mt5Account || 'Local Manual'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-500">{t('tradeDetail.grossPnl')}:</span>
                <span className="font-semibold">{formatCurrency(trade.grossPnl)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-500">{t('tradeDetail.commission')}:</span>
                <span className="text-slate-400">-{formatCurrency(trade.commission)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">{t('tradeDetail.swap')}:</span>
                <span>{formatCurrency(trade.swap)}</span>
              </div>
            </div>
          </div>

          {/* Section B: Chronological Event Timeline */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>{isFa ? 'رویدادهای زمانی معامله' : 'Order Timeline'} ({trade.events?.length || 0})</span>
            </h2>

            <div className="space-y-4 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
              {(trade.events || []).map((ev, idx) => (
                <div key={ev.id || idx} className="relative flex items-start gap-4 pl-8">
                  <div className="absolute left-1.5 top-1.5 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-slate-900 bg-emerald-500" />
                  <div className="flex-1 rounded-lg border border-slate-800/80 bg-slate-950/60 p-3">
                    <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                      <span className="font-semibold text-slate-200">
                        {ev.type.replace(/_/g, ' ')}
                      </span>
                      <span className="text-slate-500">
                        {tzFormatTime(ev.timestamp, {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    {ev.price && (
                      <div className="text-xs font-mono text-slate-300">
                        Price: {formatPrice(ev.price, trade.symbol)}{' '}
                        {ev.volume ? `· Vol: ${ev.volume}L` : ''}
                      </div>
                    )}
                    {ev.realizedPnl !== undefined && (
                      <div
                        className={`text-xs font-mono font-semibold ${
                          ev.realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        Realized: {formatCurrency(ev.realizedPnl)}
                      </div>
                    )}
                    {ev.note && <p className="mt-1 text-xs text-slate-400">{ev.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column (7 cols): Prominent Chart Screenshots Gallery */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                <Camera className="h-4 w-4 text-sky-400" />
                <span>
                  {isFa ? 'تصاویر و شات‌های چارت' : 'Chart Screenshots'} ({trade.screenshots?.length || 0})
                </span>
              </h2>

              <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-400 bg-sky-500/10 hover:bg-sky-500/20 rounded-lg border border-sky-500/30 cursor-pointer transition-colors shadow-xs">
                <Plus className="h-3.5 w-3.5" />
                <span>{isFa ? 'افزودن تصویر' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;

                    try {
                      const reader = new FileReader();
                      reader.onloadend = () => {
                        const base64Url = reader.result as string;
                        const newSc: ScreenshotMeta = {
                          id: `sc-${Date.now()}`,
                          type: (trade.screenshots?.length || 0) === 0 ? 'ENTRY' : 'EXIT',
                          timeframe: 'M5',
                          timestamp: new Date().toISOString(),
                          caption: `Manual Chart: ${file.name}`,
                          url: base64Url,
                        };
                        const updated = [...(trade.screenshots || []), newSc];
                        onSaveReview(trade.id, { screenshots: updated });
                      };
                      reader.readAsDataURL(file);
                    } catch (err) {
                      console.error('Failed to read file:', err);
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
                  {uniqueShots.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/80 overflow-hidden shadow-sm hover:border-slate-700 transition-all group"
                  >
                    {sc.url ? (
                      <div className="relative aspect-video w-full bg-slate-950 flex flex-col justify-between overflow-hidden">
                        <img
                          src={sc.url}
                          alt={sc.caption || `${trade.symbol} chart screenshot`}
                          className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-200"
                          loading="lazy"
                        />
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-xs text-[10px] font-mono text-slate-200 border border-slate-700/50">
                          {trade.symbol} · {sc.timeframe} · {sc.type}
                        </div>
                        <div className="absolute bottom-2 right-2">
                          <button
                            type="button"
                            onClick={() => setZoomedScreenshot(sc.url)}
                            className="flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-black/85 backdrop-blur-xs text-emerald-400 hover:text-emerald-300 border border-emerald-500/30 cursor-pointer shadow-sm transition-colors"
                          >
                            <Maximize2 className="h-3 w-3" />
                            <span>{isFa ? 'بزرگنمایی' : 'Zoom'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="relative aspect-video w-full bg-slate-950 flex flex-col justify-between p-3 border-b border-slate-800/60 overflow-hidden">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                          <span className="font-bold text-slate-200">
                            {trade.symbol} · {sc.timeframe} · {sc.type}
                          </span>
                          <span>{tzFormatTime(sc.timestamp)}</span>
                        </div>
                        <div className="flex items-center justify-center my-auto text-center">
                          <div className="text-xs text-slate-500 font-mono">
                            [MT5 Chart Capture: {trade.symbol} {sc.timeframe}]
                          </div>
                        </div>
                      </div>
                    )}
                    {sc.caption && (
                      <p className="p-2.5 text-xs text-slate-300 italic border-t border-slate-800/60 bg-slate-900/40">
                        {sc.caption}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center bg-slate-950/30">
                <Camera className="h-8 w-8 text-slate-600 mx-auto mb-2 opacity-50" />
                <p className="text-xs font-medium text-slate-400">
                  {t('tradeDetail.noScreenshots')}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
                  {isFa
                    ? 'تصاویر نمودار متاتریدر ۵ یا شات‌های دستی با کیفیت بالا در اینجا نمایش داده می‌شوند.'
                    : 'Screenshots uploaded manually or streamed from MT5 EA will appear here.'}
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
            className="max-w-5xl w-full rounded-2xl border border-slate-800 bg-slate-950 p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-slate-100 font-mono">
                {trade.symbol} — {t('tradeDetail.screenshots')}
              </h3>
              <button
                type="button"
                onClick={() => setZoomedScreenshot(null)}
                className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative max-h-[80vh] w-full rounded-xl bg-slate-900 flex items-center justify-center border border-slate-800 overflow-hidden p-1">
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
