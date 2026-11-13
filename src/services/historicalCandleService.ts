/**
 * TradeJournal Historical Candle Service
 * Coordinates cloud fetching from mt5_candle_bars, browser IndexedDB offline cache,
 * and high-fidelity deterministic candle generation for offline demo trades.
 */

import { CandleBar, CandleRangeCompleteness, ReplayDataset, ReplayTimeframe, Trade } from '../types';
import { replayCacheService } from './replayCacheService';
import {
  assessCandleRangeCompleteness,
  getTimeframeDurationSeconds,
  parseUtcTimestampSec,
  validateCandleBars,
} from '../utils/replayEngine';
import { supabase } from '../lib/supabase';

export interface CandleFetchResult {
  dataset: ReplayDataset;
  source: 'INDEXED_DB' | 'MT5_CLOUD' | 'DEMO_SEED';
  isOffline: boolean;
  completeness: CandleRangeCompleteness;
  error?: string;
}

const EMPTY_COMPLETENESS: CandleRangeCompleteness = {
  isComplete: false,
  coveragePct: 0,
  expectedBars: 1,
  actualBars: 0,
  missingBars: 1,
  missingReasons: ['NO_BARS'],
};

class HistoricalCandleService {
  /**
   * Main entry point to get validated historical OHLC candles for a trade.
   */
  async getCandlesForTrade(
    trade: Trade,
    timeframe: ReplayTimeframe,
    userId: string = 'demo_local'
  ): Promise<CandleFetchResult> {
    const entrySec = parseUtcTimestampSec(trade.entryTime);
    const isOpenTrade = trade.status === 'OPEN' || !trade.exitTime;
    const rawExitSec = trade.exitTime ? parseUtcTimestampSec(trade.exitTime) : 0;
    const exitSec = !isOpenTrade && rawExitSec > entrySec ? rawExitSec : Math.max(entrySec + 3600, Math.floor(Date.now() / 1000));

    const durationSec = getTimeframeDurationSeconds(timeframe);
    // Request 50 context bars before entry and 20 bars after exit
    const startSec = entrySec - 50 * durationSec;
    const endSec = (!isOpenTrade && rawExitSec > entrySec ? rawExitSec : entrySec + 3600) + 20 * durationSec;

    let cachedFallback: { bars: CandleBar[]; completeness: CandleRangeCompleteness } | null = null;

    // 1. Try IndexedDB offline cache first — ONLY short-circuit if dataset passes full range completeness or user is offline/demo
    try {
      const cachedBars = await replayCacheService.getCachedCandles(
        userId,
        trade.symbol,
        timeframe,
        startSec,
        endSec
      );

      if (cachedBars && cachedBars.length > 0) {
        const validation = validateCandleBars(cachedBars);
        if (validation.valid) {
          const completeness = assessCandleRangeCompleteness(
            cachedBars,
            entrySec,
            rawExitSec,
            timeframe,
            isOpenTrade
          );
          cachedFallback = { bars: cachedBars, completeness };

          if (completeness.isComplete || !navigator.onLine || userId === 'demo_local') {
            return {
              dataset: {
                id: `cached_${trade.symbol}_${timeframe}_${trade.id}`,
                userId,
                symbol: trade.symbol,
                timeframe,
                startTime: cachedBars[0].time,
                endTime: cachedBars[cachedBars.length - 1].time,
                bars: cachedBars,
                source: 'INDEXED_DB',
                cachedAt: new Date().toISOString(),
                completeness,
              },
              source: 'INDEXED_DB',
              isOffline: !navigator.onLine,
              completeness,
            };
          }
        }
      }
    } catch (e) {
      console.warn('Cache lookup failed, proceeding to cloud/generator:', e);
    }

    // 2. If online and Supabase is configured, fetch paginated historical bars from mt5_candle_bars
    if (navigator.onLine && supabase && userId !== 'demo_local') {
      try {
        const startDateIso = new Date(startSec * 1000).toISOString();
        const endDateIso = new Date(endSec * 1000).toISOString();
        const normalizedSymbol = trade.symbol.toUpperCase().trim();

        const rawRows: any[] = [];
        const pageSize = 1000;
        const maxRows = 5000;

        for (let offset = 0; offset < maxRows; offset += pageSize) {
          const { data, error } = await supabase
            .from('mt5_candle_bars')
            .select('bar_time, open, high, low, close, volume')
            .eq('user_id', userId)
            .eq('symbol', normalizedSymbol)
            .eq('timeframe', timeframe)
            .gte('bar_time', startDateIso)
            .lte('bar_time', endDateIso)
            .order('bar_time', { ascending: true })
            .range(offset, offset + pageSize - 1);

          if (error) {
            console.warn('Supabase mt5_candle_bars query error:', error.message);
            break;
          }
          if (!data || data.length === 0) break;
          rawRows.push(...data);
          if (data.length < pageSize) break;
        }

        if (rawRows.length > 0) {
          // Deduplicate and normalize strictly in UTC ascending order
          const barByTime = new Map<number, CandleBar>();
          for (const d of rawRows) {
            const barTimeSec = parseUtcTimestampSec(d.bar_time);
            if (!barTimeSec) continue;
            barByTime.set(barTimeSec, {
              time: barTimeSec,
              open: Number(d.open),
              high: Number(d.high),
              low: Number(d.low),
              close: Number(d.close),
              volume: Number(d.volume) || 0,
              isClosed: true,
            });
          }

          const cloudBars = Array.from(barByTime.values()).sort((a, b) => a.time - b.time);
          const validation = validateCandleBars(cloudBars);

          if (validation.valid) {
            const completeness = assessCandleRangeCompleteness(
              cloudBars,
              entrySec,
              rawExitSec,
              timeframe,
              isOpenTrade
            );

            // Persist into IndexedDB cache for offline access
            await replayCacheService.saveCandles(
              userId,
              trade.symbol,
              timeframe,
              startSec,
              endSec,
              cloudBars
            );

            return {
              dataset: {
                id: `cloud_${trade.symbol}_${timeframe}_${trade.id}`,
                userId,
                symbol: trade.symbol,
                timeframe,
                startTime: cloudBars[0].time,
                endTime: cloudBars[cloudBars.length - 1].time,
                bars: cloudBars,
                source: 'MT5_CLOUD',
                completeness,
              },
              source: 'MT5_CLOUD',
              isOffline: false,
              completeness,
            };
          }
        }
      } catch (cloudErr) {
        console.warn('Cloud candle fetch failed:', cloudErr);
      }
    }

    // If cloud returned nothing new but we have a partial cached dataset, surface it with its incomplete flag
    if (cachedFallback && cachedFallback.bars.length > 0) {
      return {
        dataset: {
          id: `cached_${trade.symbol}_${timeframe}_${trade.id}`,
          userId,
          symbol: trade.symbol,
          timeframe,
          startTime: cachedFallback.bars[0].time,
          endTime: cachedFallback.bars[cachedFallback.bars.length - 1].time,
          bars: cachedFallback.bars,
          source: 'INDEXED_DB',
          cachedAt: new Date().toISOString(),
          completeness: cachedFallback.completeness,
        },
        source: 'INDEXED_DB',
        isOffline: !navigator.onLine,
        completeness: cachedFallback.completeness,
      };
    }

    // 3. Fallback: Deterministic synthetic candles STRICTLY ONLY for local unauthenticated demo workspace trades
    // NEVER generate synthetic candles for real users or MT5 trades
    const isDemoTrade = userId === 'demo_local' && trade.source !== 'MT5_EA' && !trade.mt5Ticket;

    if (isDemoTrade) {
      const generatedBars = this.generateRealisticHistoricalBars(trade, timeframe, startSec, endSec);
      const completeness = assessCandleRangeCompleteness(
        generatedBars,
        entrySec,
        rawExitSec,
        timeframe,
        isOpenTrade
      );

      await replayCacheService.saveCandles(
        userId,
        trade.symbol,
        timeframe,
        startSec,
        endSec,
        generatedBars
      );

      return {
        dataset: {
          id: `demo_${trade.symbol}_${timeframe}_${trade.id}`,
          userId,
          symbol: trade.symbol,
          timeframe,
          startTime: generatedBars[0].time,
          endTime: generatedBars[generatedBars.length - 1].time,
          bars: generatedBars,
          source: 'DEMO_SEED',
          completeness,
        },
        source: 'DEMO_SEED',
        isOffline: !navigator.onLine,
        completeness,
      };
    }

    // For real user / MT5 trades without cloud candle sync, do NOT generate fake data
    return {
      dataset: {
        id: `empty_${trade.symbol}_${timeframe}_${trade.id}`,
        userId,
        symbol: trade.symbol,
        timeframe,
        startTime: 0,
        endTime: 0,
        bars: [],
        source: 'MT5_CLOUD',
        completeness: EMPTY_COMPLETENESS,
      },
      source: 'MT5_CLOUD',
      isOffline: !navigator.onLine,
      completeness: EMPTY_COMPLETENESS,
      error: 'NO_LIVE_CANDLES',
    };
  }

  /**
   * Deterministically synthesizes realistic OHLC market data aligned with the trade's
   * entry price, exit price, direction, stop loss, take profit, and volatility.
   */
  private generateRealisticHistoricalBars(
    trade: Trade,
    tf: ReplayTimeframe,
    startSec: number,
    endSec: number
  ): CandleBar[] {
    const duration = getTimeframeDurationSeconds(tf);
    const entrySec = parseUtcTimestampSec(trade.entryTime);
    const exitSec = trade.exitTime
      ? parseUtcTimestampSec(trade.exitTime)
      : entrySec + 3600;

    // Align startSec to clean timeframe boundary
    const alignedStartSec = Math.floor(startSec / duration) * duration;
    const alignedEndSec = Math.ceil(endSec / duration) * duration;

    const bars: CandleBar[] = [];
    const basePrice = trade.entryPrice;
    const exitPrice = trade.exitPrice || (trade.direction === 'LONG' ? basePrice * 1.004 : basePrice * 0.996);

    // Volatility pip factor based on symbol
    const isJpy = trade.symbol.includes('JPY');
    const isCrypto = trade.symbol.includes('BTC') || trade.symbol.includes('ETH');
    const isIndices = trade.symbol.includes('NAS') || trade.symbol.includes('US30') || trade.symbol.includes('SPX');
    const isGold = trade.symbol.includes('XAU');

    let pipStep = 0.0001;
    if (isJpy) pipStep = 0.01;
    else if (isGold) pipStep = 0.1;
    else if (isIndices) pipStep = 1.0;
    else if (isCrypto) pipStep = 5.0;

    // Seed pseudo-random generator with trade id for deterministic replay
    let seed = 0;
    for (let c = 0; c < trade.id.length; c++) {
      seed = (seed * 31 + trade.id.charCodeAt(c)) & 0xffffffff;
    }
    const pseudoRand = () => {
      seed = (seed * 1664525 + 1013904223) & 0xffffffff;
      return (seed >>> 0) / 4294967296;
    };

    let currentPrice = basePrice - (trade.direction === 'LONG' ? 12 : -12) * pipStep;

    for (let t = alignedStartSec; t <= alignedEndSec; t += duration) {
      let targetPrice = currentPrice;

      if (t < entrySec) {
        // Pre-entry drift towards entry price
        const progress = Math.max(0, (t - alignedStartSec) / (entrySec - alignedStartSec));
        targetPrice = currentPrice + (basePrice - currentPrice) * progress * 0.2;
      } else if (t <= exitSec) {
        // Active trade interval: gravitate toward exit price with realistic intraday oscillations
        const progress = (t - entrySec) / Math.max(duration, exitSec - entrySec);
        targetPrice = basePrice + (exitPrice - basePrice) * progress;
      } else {
        // Post-exit continuation
        targetPrice = exitPrice;
      }

      const noise = (pseudoRand() - 0.49) * pipStep * (tf === 'M1' ? 4 : tf === 'M5' ? 8 : 15);
      const open = Number(currentPrice.toFixed(5));
      const close = Number(Math.max(pipStep, targetPrice + noise).toFixed(5));

      const wickHigh = (pseudoRand() * 5 + 1) * pipStep;
      const wickLow = (pseudoRand() * 5 + 1) * pipStep;

      let high = Number(Math.max(open, close, open + wickHigh, close + wickHigh).toFixed(5));
      let low = Number(Math.min(open, close, open - wickLow, close - wickLow).toFixed(5));

      // Guard high/low consistency
      if (high < Math.max(open, close)) high = Math.max(open, close) + pipStep;
      if (low > Math.min(open, close)) low = Math.max(pipStep, Math.min(open, close) - pipStep);

      const volume = Math.floor(100 + pseudoRand() * 850);

      bars.push({
        time: t,
        open,
        high,
        low,
        close,
        volume,
        isClosed: true,
      });

      currentPrice = close;
    }

    return bars;
  }
}

export const historicalCandleService = new HistoricalCandleService();
