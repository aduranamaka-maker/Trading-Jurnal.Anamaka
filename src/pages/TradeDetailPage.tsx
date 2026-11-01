import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Play,
  CheckCircle2,
  AlertCircle,
  Camera,
  Layers,
  Sparkles,
  Save,
  Tag,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Maximize2,
  X,
  Plus,
  Edit2,
} from 'lucide-react';
import { EmotionalTag, MarketCondition, RuleAdherence, ScreenshotMeta, Trade } from '../types';
import {
  formatCurrency,
  formatDuration,
  formatPercent,
  formatPrice,
  formatRMultiple,
} from '../utils/calculations';
import { useTranslation } from '../i18n';

interface TradeDetailPageProps {
  trade: Trade;
  journalName: string;
  onBack: () => void;
  onSaveReview: (tradeId: string, updatedTrade: Partial<Trade>) => void;
  onOpenReplay: (trade: Trade) => void;
  onEditTrade?: (trade: Trade) => void;
  timeZone?: string;
}

const ALL_EMOTIONAL_TAGS: EmotionalTag[] = [
  'Disciplined',
  'Confidence',
  'Patient',
  'FOMO',
  'Greed',
  'Fear',
  'Hesitation',
  'Revenge',
  'Overtrading',
];

const ALL_MARKET_CONDITIONS: MarketCondition[] = [
  'Trending Bullish',
  'Trending Bearish',
  'Range-Bound',
  'High Volatility',
  'Consolidation',
  'News Release',
];

const ALL_RULE_ADHERENCE: RuleAdherence[] = [
  'Strictly Followed',
  'Minor Slip',
  'Plan Broken',
];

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
  const [strategy, setStrategy] = useState(trade.review?.strategy || '');
  const [entryRationale, setEntryRationale] = useState(trade.review?.entryRationale || '');
  const [marketConditions, setMarketConditions] = useState<MarketCondition>(
    trade.review?.marketConditions || 'Trending Bullish'
  );
  const [emotionalState, setEmotionalState] = useState<EmotionalTag[]>(
    trade.review?.emotionalState || ['Disciplined']
  );
  const [ruleAdherence, setRuleAdherence] = useState<RuleAdherence>(
    trade.review?.ruleAdherence || 'Strictly Followed'
  );
  const [mistakes, setMistakes] = useState(trade.review?.mistakes || '');
  const [lessonsLearned, setLessonsLearned] = useState(trade.review?.lessonsLearned || '');
  const [followUpNotes, setFollowUpNotes] = useState(trade.review?.followUpNotes || '');
  const [isComplete, setIsComplete] = useState(trade.review?.isComplete || false);
  const [rating, setRating] = useState<number>(trade.review?.rating || 4);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [zoomedScreenshot, setZoomedScreenshot] = useState<string | null>(null);

  const durationMin =
    trade.entryTime && trade.exitTime
      ? Math.max(0, (new Date(trade.exitTime).getTime() - new Date(trade.entryTime).getTime()) / 60000)
      : 0;

  const toggleEmotionalTag = (tag: EmotionalTag) => {
    if (emotionalState.includes(tag)) {
      setEmotionalState(emotionalState.filter((t) => t !== tag));
    } else {
      setEmotionalState([...emotionalState, tag]);
    }
  };

  const getMarketConditionLabel = (cond: MarketCondition) => {
    switch (cond) {
      case 'Trending Bullish': return t('marketConditions.trendingBullish');
      case 'Trending Bearish': return t('marketConditions.trendingBearish');
      case 'Range-Bound': return t('marketConditions.rangeBound');
      case 'High Volatility': return t('marketConditions.highVolatility');
      case 'Consolidation': return t('marketConditions.consolidation');
      case 'News Release': return t('marketConditions.newsRelease');
      default: return cond;
    }
  };

  const getEmotionalTagLabel = (tag: EmotionalTag) => {
    switch (tag) {
      case 'Disciplined': return t('emotionalTags.disciplined');
      case 'Confidence': return t('emotionalTags.confidence');
      case 'Patient': return t('emotionalTags.patient');
      case 'FOMO': return t('emotionalTags.fomo');
      case 'Greed': return t('emotionalTags.greed');
      case 'Fear': return t('emotionalTags.fear');
      case 'Hesitation': return t('emotionalTags.hesitation');
      case 'Revenge': return t('emotionalTags.revenge');
      case 'Overtrading': return t('emotionalTags.overtrading');
      default: return tag;
    }
  };

  const getRuleAdherenceLabel = (rule: RuleAdherence) => {
    switch (rule) {
      case 'Strictly Followed': return t('ruleAdherence.strictlyFollowed');
      case 'Minor Slip': return t('ruleAdherence.minorSlip');
      case 'Plan Broken': return t('ruleAdherence.planBroken');
      default: return rule;
    }
  };

  const handleSave = () => {
    const updatedReview = {
      isComplete,
      strategy: strategy.trim(),
      entryRationale: entryRationale.trim(),
      marketConditions,
      emotionalState,
      ruleAdherence,
      mistakes: mistakes.trim(),
      lessonsLearned: lessonsLearned.trim(),
      followUpNotes: followUpNotes.trim(),
      rating,
    };

    onSaveReview(trade.id, { review: updatedReview });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const isWin = trade.netPnl > 0.001;
  const isLoss = trade.netPnl < -0.001;

  const dateLocale = language === 'fa' ? 'fa-IR' : language === 'ar' ? 'ar-SA' : language === 'zh-CN' ? 'zh-CN' : language === 'fr' ? 'fr-FR' : 'en-US';

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150">
      {/* Top Breadcrumb & Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors"
        >
          <ArrowLeft className={`h-4 w-4 ${isRtl ? 'rotate-180' : ''}`} /> {t('tradeDetail.backToTrades')}
        </button>

        <div className="flex items-center gap-3">
          {/* Edit Trade */}
          {onEditTrade && (
            <button
              onClick={() => onEditTrade(trade)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 hover:text-white border border-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>{t('trades.edit')}</span>
            </button>
          )}

          {/* Replay Entry Point */}
          <button
            onClick={() => onOpenReplay(trade)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 rounded-lg transition-colors"
          >
            <Play className="h-3.5 w-3.5 fill-indigo-400" />
            <span>{t('tradeDetail.replayButton')}</span>
          </button>

          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savedSuccess ? t('common.success') : t('tradeDetail.saveReview')}</span>
          </button>
        </div>
      </div>

      {/* Main Trade Summary Banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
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
                <TrendingUp className="h-6 w-6" />
              ) : (
                <TrendingDown className="h-6 w-6" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-100">
                  {trade.symbol}
                </h1>
                <span
                  className={`px-2 py-0.5 text-xs font-mono font-semibold rounded-md ${
                    trade.direction === 'LONG'
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                  }`}
                >
                  {trade.direction}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 font-mono">
                  {trade.status}
                </span>
                <span className="text-xs text-slate-400">· {journalName}</span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-slate-400 font-mono">
                <span>{t('tradeDetail.entryTime')}: {new Date(trade.entryTime).toLocaleString(dateLocale, { timeZone: timeZone || undefined })}</span>
                {trade.exitTime && (
                  <>
                    <span>·</span>
                    <span>{t('tradeDetail.exitTime')}: {new Date(trade.exitTime).toLocaleString(dateLocale, { timeZone: timeZone || undefined })}</span>
                    <span>·</span>
                    <span>{t('tradeDetail.duration')}: {formatDuration(durationMin)}</span>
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
                  className={`font-mono text-3xl font-bold tracking-tight tabular-nums ${
                    isWin ? 'text-emerald-400' : isLoss ? 'text-rose-400' : 'text-slate-300'
                  }`}
                >
                  {trade.netPnl >= 0 ? '+' : ''}
                  {formatCurrency(trade.netPnl)}
                </div>
                <div className="mt-1 flex items-center justify-end gap-2 text-xs font-mono text-slate-400">
                  <span>{formatRMultiple(trade.rMultiple)}</span>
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

        {/* Quick stats strip */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 pt-4 border-t border-slate-800/80 font-mono text-xs">
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('replay.entryPrice')}</span>
            <span className="text-slate-200">{formatPrice(trade.entryPrice, trade.symbol)}</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('replay.exitPrice')}</span>
            <span className="text-slate-200">
              {trade.exitPrice ? formatPrice(trade.exitPrice, trade.symbol) : `— (${t('common.open')})`}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('trades.volume')}</span>
            <span className="text-slate-200">{trade.volume.toFixed(2)} Lots</span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('trades.stopLoss')}</span>
            <span className="text-rose-400">
              {trade.stopLoss ? formatPrice(trade.stopLoss, trade.symbol) : '—'}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('trades.takeProfit')}</span>
            <span className="text-emerald-400">
              {trade.takeProfit ? formatPrice(trade.takeProfit, trade.symbol) : '—'}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-slate-500 block uppercase">{t('tradeDetail.commission')} / {t('tradeDetail.swap')}</span>
            <span className="text-slate-400">
              -{formatCurrency(trade.commission)} / {formatCurrency(trade.swap)}
            </span>
          </div>
        </div>
      </div>

      {/* Two Column Section: Broker-Recorded Facts vs Trader Reflections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (5 cols): Broker Facts, Timeline, Screenshots */}
        <div className="lg:col-span-5 space-y-6">
          {/* Section A: Execution Metadata & Data Source */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {t('tradeDetail.executionDetails')}
              </h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                {trade.source}
              </span>
            </div>

            <div className="space-y-2.5 text-xs text-slate-300 font-mono">
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-500">{t('tradeDetail.ticket')}:</span>
                <span>{trade.mt5Ticket || 'Manual-Logged'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-500">{t('connections.terminalName')}:</span>
                <span>{trade.brokerServer || trade.mt5Account || 'Local Manual'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-500">{t('tradeDetail.grossPnl')}:</span>
                <span>{formatCurrency(trade.grossPnl)}</span>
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
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
              {t('tradeDetail.executionDetails')} ({trade.events?.length || 0})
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
                        {new Date(ev.timestamp).toLocaleTimeString([], {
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

          {/* Section C: Chart Screenshots Area */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5" />
                Chart Screenshots ({trade.screenshots?.length || 0})
              </h2>
              <label className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-md border border-emerald-500/30 cursor-pointer transition-colors">
                <Plus className="h-3 w-3" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;

                    let fileUrl = '';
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

            {trade.screenshots && trade.screenshots.length > 0 ? (
              <div className="grid grid-cols-1 gap-3">
                {trade.screenshots.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/80 overflow-hidden"
                  >
                    {/* Render image if URL/data is present, else render mock preview */}
                    {sc.url && sc.url.startsWith('data:') ? (
                      <div className="relative aspect-video w-full bg-slate-950 flex flex-col justify-between overflow-hidden group">
                        <img
                          src={sc.url}
                          alt={sc.caption || 'Chart screenshot'}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-slate-200">
                          {trade.symbol} · {sc.timeframe} · {sc.type}
                        </div>
                        <div className="absolute bottom-2 right-2">
                          <button
                            onClick={() => setZoomedScreenshot(sc.url)}
                            className="flex items-center gap-1 text-[11px] px-2 py-1 rounded bg-black/80 text-emerald-400 hover:text-emerald-300"
                          >
                            <Maximize2 className="h-3 w-3" /> Zoom
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="relative aspect-video w-full bg-slate-950 flex flex-col justify-between p-3 border-b border-slate-800/60 overflow-hidden group">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                          <span className="font-bold text-slate-200">
                            {trade.symbol} · {sc.timeframe} · {sc.type}
                          </span>
                          <span>{new Date(sc.timestamp).toLocaleTimeString()}</span>
                        </div>

                        {/* Mock Chart Graphic Background */}
                        <div className="flex items-center justify-center my-auto text-center">
                          <div className="text-xs text-slate-500 font-mono">
                            [MT5 Chart Capture: {trade.symbol} {sc.timeframe}]
                            <div className="text-[10px] text-slate-600 mt-1">
                              Entry: {formatPrice(trade.entryPrice, trade.symbol)} · Target: {trade.takeProfit ? formatPrice(trade.takeProfit, trade.symbol) : 'N/A'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>Captured via Terminal MQL5</span>
                          <button
                            onClick={() => setZoomedScreenshot(sc.caption || sc.id)}
                            className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                          >
                            <Maximize2 className="h-3 w-3" /> Zoom
                          </button>
                        </div>
                      </div>
                    )}
                    {sc.caption && (
                      <p className="p-2.5 text-xs text-slate-300 italic">{sc.caption}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center">
                <Camera className="h-6 w-6 text-slate-600 mx-auto mb-2" />
                <p className="text-xs text-slate-400">
                  {t('tradeDetail.noScreenshots')}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {t('tradeDetail.noScreenshotsHelp')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column (7 cols): Trader Written Reflections */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                {t('tradeDetail.tradeReviewNotes')}
              </h2>

              {/* Review Complete Toggle */}
              <button
                type="button"
                onClick={() => setIsComplete(!isComplete)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  isComplete
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{isComplete ? t('tradeDetail.reviewed') : t('tradeDetail.markAsReviewed')}</span>
              </button>
            </div>

            {/* Strategy & Technical Rationale */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t('tradeDetail.strategy')}
                </label>
                <input
                  type="text"
                  value={strategy}
                  onChange={(e) => setStrategy(e.target.value)}
                  placeholder={t('tradeDetail.strategyPlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t('tradeDetail.entryRationale')}
                </label>
                <textarea
                  rows={3}
                  value={entryRationale}
                  onChange={(e) => setEntryRationale(e.target.value)}
                  placeholder={t('tradeDetail.entryRationalePlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none resize-none leading-relaxed"
                />
              </div>
            </div>

            {/* Market Conditions */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t('tradeDetail.marketConditions')}
              </label>
              <div className="flex flex-wrap gap-2">
                {ALL_MARKET_CONDITIONS.map((cond) => (
                  <button
                    key={cond}
                    type="button"
                    onClick={() => setMarketConditions(cond)}
                    className={`px-3 py-1 text-xs rounded-lg border transition-colors ${
                      marketConditions === cond
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300 font-medium'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {getMarketConditionLabel(cond)}
                  </button>
                ))}
              </div>
            </div>

            {/* Emotional Tags */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center justify-between">
                <span>{t('tradeDetail.emotionalState')}</span>
                <span className="text-[11px] text-slate-500">{t('tradeDetail.tags')}</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {ALL_EMOTIONAL_TAGS.map((tag) => {
                  const isSelected = emotionalState.includes(tag);
                  const isNegativeEmotion = ['FOMO', 'Greed', 'Fear', 'Hesitation', 'Revenge', 'Overtrading'].includes(tag);

                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleEmotionalTag(tag)}
                      className={`px-3 py-1 text-xs rounded-lg border transition-colors ${
                        isSelected
                          ? isNegativeEmotion
                            ? 'border-rose-500/50 bg-rose-500/10 text-rose-300 font-medium'
                            : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300 font-medium'
                          : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {getEmotionalTagLabel(tag)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rule Adherence */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {t('tradeDetail.ruleAdherence')}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {ALL_RULE_ADHERENCE.map((rule) => (
                  <button
                    key={rule}
                    type="button"
                    onClick={() => setRuleAdherence(rule)}
                    className={`py-2 text-xs font-medium rounded-lg border transition-colors ${
                      ruleAdherence === rule
                        ? rule === 'Strictly Followed'
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : rule === 'Minor Slip'
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                          : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {getRuleAdherenceLabel(rule)}
                  </button>
                ))}
              </div>
            </div>

            {/* Mistakes & Lessons Learned */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t('tradeDetail.mistakes')}
                </label>
                <textarea
                  rows={3}
                  value={mistakes}
                  onChange={(e) => setMistakes(e.target.value)}
                  placeholder={t('tradeDetail.mistakesPlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t('tradeDetail.lessonsLearned')}
                </label>
                <textarea
                  rows={3}
                  value={lessonsLearned}
                  onChange={(e) => setLessonsLearned(e.target.value)}
                  placeholder={t('tradeDetail.lessonsLearnedPlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none resize-none"
                />
              </div>
            </div>

            {/* Follow-up Notes & Execution Rating */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t('tradeDetail.followUpNotes')}
                </label>
                <input
                  type="text"
                  value={followUpNotes}
                  onChange={(e) => setFollowUpNotes(e.target.value)}
                  placeholder={t('tradeDetail.followUpNotesPlaceholder')}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t('tradeDetail.executionRating')}
                </label>
                <div className="flex items-center gap-1.5 pt-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className={`h-7 w-7 rounded-md font-mono text-xs font-semibold border transition-colors ${
                        rating >= star
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-800 bg-slate-950 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {star}★
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Save Button */}
            <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {savedSuccess ? t('tradeDetail.savedNotice') : ''}
              </span>
              <button
                type="button"
                onClick={handleSave}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
              >
                <Save className="h-4 w-4" />
                <span>{t('tradeDetail.saveReview')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Screenshot Zoom Modal */}
      {zoomedScreenshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm"
          onClick={() => setZoomedScreenshot(null)}
        >
          <div
            className="max-w-4xl w-full rounded-xl border border-slate-800 bg-slate-950 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                {trade.symbol} Screenshot Preview
              </h3>
              <button
                onClick={() => setZoomedScreenshot(null)}
                className="p-1 text-slate-400 hover:text-slate-100 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="aspect-video w-full rounded-lg bg-slate-900 flex items-center justify-center border border-slate-800 p-8 text-center text-slate-400 font-mono text-xs">
              <div>
                <p className="text-slate-200 text-sm font-semibold mb-2">
                  Full Chart Screenshot Display ({trade.symbol})
                </p>
                <p className="text-slate-400">
                  {zoomedScreenshot}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
