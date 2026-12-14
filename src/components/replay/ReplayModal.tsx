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
        setFetchError(err?.message || t('replay.liveFeedError'));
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
      <div className="flex flex-col w-full max-w-6xl h-[92vh] rounded-2xl border border-[#252833] bg-[#111217] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between px-6 py-3.5 border-b border-[#252833] bg-[#181A21] gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[#DFE5EB] font-sans">
                  {t('replay.historicalReplayTitle')}
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded font-mono font-medium bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
                  {t('replay.zeroLookaheadBias')}
                </span>
              </div>
              <p className="text-xs text-[#98A1AD] font-mono">
                {trade.symbol} ·{' '}
                <span className={trade.direction === 'LONG' ? 'text-emerald-400' : 'text-rose-400'}>
                  {trade.direction === 'LONG' ? t('replay.longLabel') : t('replay.shortLabel')}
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
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0D0E12] border border-[#252833] text-[11px] font-mono text-[#98A1AD]">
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
                <span className="flex items-center gap-1 text-amber-400 ps-1 border-s border-[#252833]">
                  <WifiOff className="h-3 w-3" /> {t('replay.offline')}
                </span>
              )}
            </div>

            <button
              onClick={onClose}
              aria-label={t('replay.close')}
              className="p-1.5 text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Timing Rule Informational Strip */}
        <div className="px-6 py-2 bg-[#14161C] border-b border-[#252833] flex flex-wrap items-center justify-between text-[11px] font-mono text-[#98A1AD] gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Clock className="h-3.5 w-3.5 text-[#6C7482]" />
            <span>
              {t('replay.entryTime')}: <strong className="text-[#DFE5EB]">{formatUtcDateTime(entryTimeSec)}</strong>
            </span>
            <span className="text-[#6C7482]">|</span>
            <span>
              {t('replay.replayCursor')}: <strong className="text-[#EF233C]">{formatUtcDateTime(currentReplayTime)}</strong>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span>
              {t('replay.step')}:{' '}
              <strong className="text-[#DFE5EB]">
                {stepOffset} / {maxAvailableSteps}
              </strong>
            </span>
            {completeness && !completeness.isComplete && (
              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-300 font-semibold text-[10px] bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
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
          <div className="px-6 py-2 bg-amber-500/10 border-b border-amber-500/30 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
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
        <div className="relative flex-1 bg-[#111217] p-4 flex flex-col overflow-hidden">
          {loading ? (
            <div className="flex flex-1 flex-col items-center justify-center space-y-3 font-mono text-xs text-[#98A1AD]">
              <div className="h-7 w-7 border-2 border-[#EF233C] border-t-transparent rounded-full animate-spin" />
              <span>{t('replay.loadingHistoricalCandles')}</span>
            </div>
          ) : fetchError === 'NO_LIVE_CANDLES' || allBars.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-3 font-sans">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#20232C] text-amber-500 border border-[#2D313E]">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-[#DFE5EB]">{t('replay.noCandlesTitle')}</h3>
              <p className="text-xs text-[#98A1AD] max-w-md leading-relaxed">{t('replay.noCandlesDesc')}</p>
            </div>
          ) : fetchError ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-3">
              <AlertCircle className="h-8 w-8 text-[#EF233C]" />
              <h3 className="text-sm font-semibold text-[#DFE5EB]">{t('replay.historyError')}</h3>
              <p className="text-xs text-[#98A1AD] max-w-md">{fetchError}</p>
            </div>
          ) : initialIndex < 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center space-y-3 font-sans">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/30">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-semibold text-[#DFE5EB]">{t('replay.missingEntryCandlesTitle')}</h3>
              <p className="text-xs text-[#98A1AD] max-w-md leading-relaxed">{t('replay.missingEntryCandlesDesc')}</p>
            </div>
          ) : (
            <div className="flex-1 w-full h-full">
              <ReplayCandleChart
                bars={visibleBars}
                trade={trade}
                currentReplayTime={currentReplayTime}
                entryCandleTime={entryCandleTime}
                exitCandleTime={exitCandleTime}
                timeframe={selectedTimeframe}
                height={460}
                theme={theme}
              />
            </div>
          )}
        </div>

        {/* Bottom Playback & Timeframe Control Toolbar */}
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-[#252833] bg-[#181A21] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          {/* Timeframe Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-[#98A1AD]">{t('replay.timeframe')}:</span>
            <div className="inline-flex rounded-lg bg-[#0D0E12] p-1 border border-[#252833] font-mono text-xs">
              {(['M1', 'M5', 'M15'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setSelectedTimeframe(tf)}
                  className={`px-2.5 sm:px-3 py-1 font-semibold rounded-md transition-colors cursor-pointer ${
                    selectedTimeframe === tf
                      ? 'bg-[#EF233C] text-white shadow-xs'
                      : 'text-[#98A1AD] hover:text-[#DFE5EB]'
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
              className="p-2 rounded-lg bg-[#0D0E12] border border-[#252833] text-[#C8D0DA] hover:text-[#DFE5EB] hover:bg-[#20232C] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              onClick={handleStepBack}
              disabled={stepOffset <= 0}
              title={t('replay.stepBack')}
              aria-label={t('replay.stepBack')}
              className="p-2 rounded-lg bg-[#0D0E12] border border-[#252833] text-[#C8D0DA] hover:text-[#DFE5EB] hover:bg-[#20232C] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              title={isPlaying ? t('replay.pause') : t('replay.play')}
              aria-label={isPlaying ? t('replay.pause') : t('replay.play')}
              className="flex items-center gap-2 px-4 sm:px-5 py-2 rounded-lg bg-[#EF233C] hover:bg-[#D90429] text-white text-xs font-bold transition-colors shadow-sm cursor-pointer"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-white" />}
              <span>{isPlaying ? t('replay.pause') : t('replay.play')}</span>
            </button>
            <button
              onClick={handleStepForward}
              disabled={stepOffset >= maxAvailableSteps}
              title={t('replay.stepForward')}
              aria-label={t('replay.stepForward')}
              className="p-2 rounded-lg bg-[#0D0E12] border border-[#252833] text-[#C8D0DA] hover:text-[#DFE5EB] hover:bg-[#20232C] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          {/* Playback Speed Controls */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-[#98A1AD] flex items-center gap-1">
              <Gauge className="h-3.5 w-3.5 text-[#6C7482]" /> {t('replay.speed')}:
            </span>
            <div className="inline-flex rounded-lg bg-[#0D0E12] p-1 border border-[#252833] font-mono text-xs">
              {(['0.25x', '0.5x', '1x', '2x', '5x', '10x'] as const).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-1.5 sm:px-2 py-0.5 rounded transition-colors text-[11px] cursor-pointer ${
                    playbackSpeed === spd
                      ? 'bg-[#20232C] text-[#EF233C] font-bold'
                      : 'text-[#98A1AD] hover:text-[#DFE5EB]'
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
