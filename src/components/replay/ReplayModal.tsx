import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  SkipBack,
  SkipForward,
  Clock,
  Layers,
  X,
  Gauge,
  Database,
  WifiOff,
  Wifi,
  Sparkles,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { CandleBar, CandleRangeCompleteness, ReplayPlaybackSpeed, ReplayTimeframe, Trade } from '../../types';
import { formatCurrency, formatPrice, formatRMultiple } from '../../utils/calculations';
import {
  findInitialReplayCandleIndex,
  findExitCandleIndex,
  formatUtcDateTime,
  getCandleCloseTime,
  getPlaybackIntervalMs,
  getProgressiveVisibleBars,
  parseUtcTimestampSec,
} from '../../utils/replayEngine';
import { historicalCandleService } from '../../services/historicalCandleService';
import { ReplayCandleChart } from './ReplayCandleChart';
import { useTranslation } from '../../i18n';

interface ReplayModalProps {
  trade: Trade | null;
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  theme?: 'dark' | 'light';
}

export const ReplayModal: React.FC<ReplayModalProps> = ({
  trade,
  isOpen,
  onClose,
  userId = 'demo_local',
  theme = 'dark',
}) => {
  const { t } = useTranslation();
  const [selectedTimeframe, setSelectedTimeframe] = useState<ReplayTimeframe>('M5');
  const [playbackSpeed, setPlaybackSpeed] = useState<ReplayPlaybackSpeed>('1x');
  const [isPlaying, setIsPlaying] = useState(false);
  const [stepOffset, setStepOffset] = useState<number>(0);

  // Data fetching state
  const [allBars, setAllBars] = useState<CandleBar[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<'INDEXED_DB' | 'MT5_CLOUD' | 'DEMO_SEED'>('DEMO_SEED');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [completeness, setCompleteness] = useState<CandleRangeCompleteness | null>(null);

  const playbackTimerRef = useRef<number | null>(null);

  // Online / offline window listener
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Fetch candle data whenever trade or timeframe changes
  useEffect(() => {
    if (!isOpen || !trade) return;

    let isMounted = true;
    setLoading(true);
    setFetchError(null);
    setCompleteness(null);
    setIsPlaying(false);
    setStepOffset(0);

    historicalCandleService
      .getCandlesForTrade(trade, selectedTimeframe, userId)
      .then((res) => {
        if (!isMounted) return;
        setCompleteness(res.completeness);
        if (res.error === 'NO_LIVE_CANDLES' || res.dataset.bars.length === 0) {
          setAllBars([]);
          setDataSource(res.source);
          setIsOffline(res.isOffline);
          setFetchError('NO_LIVE_CANDLES');
          setLoading(false);
          return;
        }
        setAllBars(res.dataset.bars);
        setDataSource(res.source);
        setIsOffline(res.isOffline);
        setLoading(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        setFetchError(err?.message || 'Failed to retrieve historical candle data');
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, trade, selectedTimeframe, userId]);

  // Candle timing calculations strictly in UTC
  const entryTimeSec = useMemo(() => {
    return trade ? parseUtcTimestampSec(trade.entryTime) : 0;
  }, [trade]);

  const exitTimeSec = useMemo(() => {
    return trade?.exitTime ? parseUtcTimestampSec(trade.exitTime) : 0;
  }, [trade]);

  // Initial candle index: last fully closed candle before/at trade entry
  const initialIndex = useMemo(() => {
    return findInitialReplayCandleIndex(allBars, entryTimeSec, selectedTimeframe);
  }, [allBars, entryTimeSec, selectedTimeframe]);

  // Exit candle index: covers or exceeds exit time
  const exitIndex = useMemo(() => {
    return findExitCandleIndex(allBars, exitTimeSec, selectedTimeframe);
  }, [allBars, exitTimeSec, selectedTimeframe]);

  const maxAvailableSteps = useMemo(() => {
    if (initialIndex < 0 || allBars.length === 0) return 0;
    return allBars.length - 1 - initialIndex;
  }, [allBars, initialIndex]);

  // Visible bars revealed up to cursor
  const visibleBars = useMemo(() => {
    return getProgressiveVisibleBars(allBars, initialIndex, stepOffset);
  }, [allBars, initialIndex, stepOffset]);

  // Current replay timestamp
  const currentReplayTime = useMemo(() => {
    if (visibleBars.length === 0) return entryTimeSec;
    const latestVisible = visibleBars[visibleBars.length - 1];
    return getCandleCloseTime(latestVisible.time, selectedTimeframe);
  }, [visibleBars, entryTimeSec, selectedTimeframe]);

  const entryCandleTime = useMemo(() => {
    if (initialIndex >= 0 && allBars[initialIndex]) {
      return allBars[initialIndex].time;
    }
    return undefined;
  }, [allBars, initialIndex]);

  const exitCandleTime = useMemo(() => {
    if (exitIndex >= 0 && allBars[exitIndex]) {
      return allBars[exitIndex].time;
    }
    return undefined;
  }, [allBars, exitIndex]);

  // Replay playback loop
  const handleStepForward = useCallback(() => {
    setStepOffset((prev) => {
      if (prev >= maxAvailableSteps) {
        setIsPlaying(false);
        return prev;
      }
      return prev + 1;
    });
  }, [maxAvailableSteps]);

  const handleStepBack = useCallback(() => {
    setStepOffset((prev) => Math.max(0, prev - 1));
  }, []);

  const handleRestart = useCallback(() => {
    setIsPlaying(false);
    setStepOffset(0);
  }, []);

  useEffect(() => {
    if (isPlaying) {
      const intervalMs = getPlaybackIntervalMs(playbackSpeed);
      playbackTimerRef.current = window.setInterval(() => {
        setStepOffset((prev) => {
          if (prev >= maxAvailableSteps) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, intervalMs);
    } else {
      if (playbackTimerRef.current) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
    }

    return () => {
      if (playbackTimerRef.current !== null) {
        clearInterval(playbackTimerRef.current);
        playbackTimerRef.current = null;
      }
    };
  }, [isPlaying, playbackSpeed, maxAvailableSteps]);

  if (!isOpen || !trade) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/90 backdrop-blur-xs">
      <div className="flex flex-col w-full max-w-6xl h-[92vh] rounded-2xl border border-slate-800 bg-[#0B0F17] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between px-6 py-3.5 border-b border-slate-800 bg-slate-900/70 gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-100 font-sans">
                  {t('replay.historicalReplayTitle')}
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {t('replay.zeroLookaheadBias')}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono">
                {trade.symbol} ·{' '}
                <span className={trade.direction === 'LONG' ? 'text-emerald-400' : 'text-rose-400'}>
                  {trade.direction}
                </span>{' '}
                · {t('replay.entry')}: {formatPrice(trade.entryPrice, trade.symbol)} · {t('replay.result')}:{' '}
                <strong className={trade.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {trade.netPnl >= 0 ? '+' : ''}
                  {formatCurrency(trade.netPnl)}
                </strong>{' '}
                ({formatRMultiple(trade.rMultiple)})
              </p>
            </div>
          </div>

          {/* Right Header Status Badges */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-400">
              {dataSource === 'INDEXED_DB' ? (
                <>
                  <Database className="h-3 w-3 text-cyan-400" />
                  <span>{t('replay.offline')}</span>
                </>
              ) : dataSource === 'MT5_CLOUD' ? (
                <>
                  <Wifi className="h-3 w-3 text-emerald-400" />
                  <span>{t('replay.mt5CloudFeed')}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3 w-3 text-amber-400" />
                  <span>{t('replay.demoDataset')}</span>
                </>
              )}
              {isOffline && (
                <span className="flex items-center gap-1 text-amber-400 pl-1 border-l border-slate-800">
                  <WifiOff className="h-3 w-3" /> {t('replay.offline')}
                </span>
              )}
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Timing Rule Informational Strip */}
        <div className="px-6 py-2 bg-slate-900/40 border-b border-slate-800 flex flex-wrap items-center justify-between text-[11px] font-mono text-slate-400 gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            <span>
              {t('replay.entryTime')}: <strong className="text-slate-200">{formatUtcDateTime(entryTimeSec)}</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span>
              {t('replay.replayCursor')}: <strong className="text-cyan-400">{formatUtcDateTime(currentReplayTime)}</strong>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span>
              {t('replay.step')}:{' '}
              <strong className="text-slate-200">
                {stepOffset} / {maxAvailableSteps}
              </strong>
            </span>
            {completeness && !completeness.isComplete && (
              <span className="flex items-center gap-1 text-amber-300 font-semibold text-[10px] bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                <AlertTriangle className="h-3 w-3" /> {t('replay.incompleteBadge')} ({completeness.coveragePct}%)
              </span>
            )}
            {exitTimeSec > 0 && currentReplayTime >= exitTimeSec && (
              <span className="flex items-center gap-1 text-emerald-400 font-semibold text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                <CheckCircle2 className="h-3 w-3" /> {t('replay.tradeExitReached')}
              </span>
            )}
          </div>
        </div>

        {/* Incomplete Historical Candle Range Warning */}
        {!loading && !fetchError && completeness && !completeness.isComplete && (
          <div className="px-6 py-2 bg-amber-950/40 border-b border-amber-500/30 flex items-center gap-2 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              {t('replay.incompleteDataWarning', {
                coverage: completeness.coveragePct,
                actual: completeness.actualBars,
                expected: completeness.expectedBars,
              })}
            </span>
          </div>
        )}

        {/* Center Canvas Area */}
        <div className="relative flex-1 bg-[#070A0F] p-4 flex flex-col overflow-hidden">
          {loading ? (
            <div className="flex flex-1 flex-col items-center justify-center space-y-3 font-mono text-xs text-slate-400">
              <div className="h-7 w-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
              <span>{t('replay.loadingHistoricalCandles')}</span>
            </div>
          ) : fetchError === 'NO_LIVE_CANDLES' || allBars.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-3 font-sans">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-800/80 text-amber-400 border border-slate-700">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-200">{t('replay.noCandlesTitle')}</h3>
              <p className="text-xs text-slate-400 max-w-md leading-relaxed">{t('replay.noCandlesDesc')}</p>
            </div>
          ) : fetchError ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-3">
              <AlertCircle className="h-8 w-8 text-rose-400" />
              <h3 className="text-sm font-semibold text-slate-200">{t('replay.historyError')}</h3>
              <p className="text-xs text-slate-400 max-w-md">{fetchError}</p>
            </div>
          ) : initialIndex < 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-3 font-sans">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-slate-200">{t('replay.missingEntryCandlesTitle')}</h3>
              <p className="text-xs text-slate-400 max-w-md leading-relaxed">{t('replay.missingEntryCandlesDesc')}</p>
            </div>
          ) : (
            <div className="flex-1 w-full h-full">
              <ReplayCandleChart
                bars={visibleBars}
                trade={trade}
                currentReplayTime={currentReplayTime}
                entryCandleTime={entryCandleTime}
                exitCandleTime={exitCandleTime}
                height={460}
                theme={theme}
              />
            </div>
          )}
        </div>

        {/* Bottom Playback & Timeframe Control Toolbar */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-800 bg-[#0F172A] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          {/* Timeframe Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400">{t('replay.timeframe')}:</span>
            <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800 font-mono text-xs">
              {(['M1', 'M5', 'M15'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setSelectedTimeframe(tf)}
                  className={`px-2.5 sm:px-3 py-1 font-semibold rounded-md transition-colors ${
                    selectedTimeframe === tf
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Transport Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={handleRestart}
              title={t('replay.restart')}
              aria-label={t('replay.restart')}
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              onClick={handleStepBack}
              disabled={stepOffset <= 0}
              title={t('replay.stepBack')}
              aria-label={t('replay.stepBack')}
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              title={isPlaying ? t('replay.pause') : t('replay.play')}
              aria-label={isPlaying ? t('replay.pause') : t('replay.play')}
              className="flex items-center gap-2 px-4 sm:px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shadow-sm"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-white" />}
              <span>{isPlaying ? t('replay.pause') : t('replay.play')}</span>
            </button>
            <button
              onClick={handleStepForward}
              disabled={stepOffset >= maxAvailableSteps}
              title={t('replay.stepForward')}
              aria-label={t('replay.stepForward')}
              className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          {/* Playback Speed Controls */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-400 flex items-center gap-1">
              <Gauge className="h-3.5 w-3.5 text-slate-500" /> {t('replay.speed')}:
            </span>
            <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800 font-mono text-xs">
              {(['0.25x', '0.5x', '1x', '2x', '5x', '10x'] as const).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-1.5 sm:px-2 py-0.5 rounded transition-colors text-[11px] ${
                    playbackSpeed === spd
                      ? 'bg-slate-800 text-emerald-400 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {spd}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
