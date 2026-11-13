/**
 * TradeJournal Replay Engine & Candle Timing Logic
 * Implements strict candle open/close boundary math, progressive reveal, and zero-lookahead bias.
 */

import { CandleBar, CandleRangeCompleteness, ReplayPlaybackSpeed, ReplayTimeframe } from '../types';

/**
 * Parses an ISO string, DB timestamp string, Date, or epoch seconds/ms strictly in UTC
 * and returns whole Unix epoch seconds.
 */
export function parseUtcTimestampSec(value: string | number | Date | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return value > 1e12 ? Math.floor(value / 1000) : Math.floor(value);
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  }
  const raw = String(value).trim();
  if (!raw) return 0;
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    return Number.isFinite(num) && num > 0
      ? (num > 1e12 ? Math.floor(num / 1000) : Math.floor(num))
      : 0;
  }
  // If string omits timezone offset / Z (e.g. "2026-11-10 12:30:00"), treat strictly as UTC
  let isoCandidate = raw.includes('T') ? raw : raw.replace(' ', 'T');
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(isoCandidate)) {
    isoCandidate = `${isoCandidate}Z`;
  }
  const parsedMs = Date.parse(isoCandidate);
  return Number.isFinite(parsedMs) && parsedMs > 0 ? Math.floor(parsedMs / 1000) : 0;
}

/**
 * Formats a Unix epoch (seconds) or ISO string strictly in UTC: "YYYY-MM-DD HH:mm:ss UTC".
 */
export function formatUtcDateTime(value: string | number | Date | null | undefined): string {
  const sec = parseUtcTimestampSec(value);
  if (!sec) return '—';
  const iso = new Date(sec * 1000).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;
}

/**
 * Formats a Unix epoch (seconds) strictly in UTC time: "HH:mm:ss UTC".
 */
export function formatUtcTime(epochSec: number | null | undefined): string {
  if (!epochSec || !Number.isFinite(epochSec) || epochSec <= 0) return '—';
  return `${new Date(epochSec * 1000).toISOString().slice(11, 19)} UTC`;
}

/**
 * Returns true if the given UTC epoch second falls inside the standard Forex weekend closure
 * (Friday 22:00 UTC through Sunday 21:00 UTC).
 */
export function isForexWeekendUtc(epochSec: number): boolean {
  const d = new Date(epochSec * 1000);
  const day = d.getUTCDay();
  const hour = d.getUTCHours();
  if (day === 6) return true;
  if (day === 5 && hour >= 22) return true;
  if (day === 0 && hour < 21) return true;
  return false;
}

/**
 * Returns timeframe duration in seconds.
 */
export function getTimeframeDurationSeconds(tf: ReplayTimeframe): number {
  switch (tf) {
    case 'M1':
      return 60;
    case 'M5':
      return 300;
    case 'M15':
      return 900;
    default:
      return 300;
  }
}

/**
 * Given a candle bar open time in seconds and the timeframe, compute the candle's closing time.
 * In MT5, candle timestamps represent the OPEN time of the bar.
 */
export function getCandleCloseTime(barOpenTimeSec: number, tf: ReplayTimeframe): number {
  return barOpenTimeSec + getTimeframeDurationSeconds(tf);
}

/**
 * Find the initial replay candle index according to the rule:
 * "The initial replay candle must be the last fully closed candle whose closing time
 * is less than or equal to the trade's actual entry timestamp. Never reveal a candle that
 * was still forming at entry."
 *
 * @param bars Sorted chronological array of CandleBars
 * @param entryTimeSec Trade entry timestamp in seconds (Unix epoch)
 * @param tf Timeframe ('M1', 'M5', 'M15')
 * @returns Index of the last fully closed candle, or -1 if no closed candle exists
 */
export function findInitialReplayCandleIndex(
  bars: CandleBar[],
  entryTimeSec: number,
  tf: ReplayTimeframe
): number {
  if (!bars || bars.length === 0) return -1;

  let candidateIdx = -1;

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const closeTime = getCandleCloseTime(bar.time, tf);

    // Candle is fully closed on or before trade entry time
    if (closeTime <= entryTimeSec) {
      candidateIdx = i;
    } else {
      // Since bars are chronologically sorted, once closeTime > entryTimeSec,
      // all subsequent bars are also in the future
      break;
    }
  }

  return candidateIdx;
}

/**
 * Find the exit candle index (the candle whose close covers or exceeds the exit time).
 */
export function findExitCandleIndex(
  bars: CandleBar[],
  exitTimeSec: number,
  tf: ReplayTimeframe
): number {
  if (!bars || bars.length === 0 || !exitTimeSec) return bars.length - 1;

  for (let i = 0; i < bars.length; i++) {
    const closeTime = getCandleCloseTime(bars[i].time, tf);
    if (closeTime >= exitTimeSec) {
      return i;
    }
  }

  return bars.length - 1;
}

/**
 * Assesses whether the historical candle dataset covers the entire trade interval
 * (entry context, trade hold duration, and exit candle for closed trades) without unflagged gaps.
 */
export function assessCandleRangeCompleteness(
  bars: CandleBar[],
  entryTimeSec: number,
  exitTimeSec: number,
  tf: ReplayTimeframe,
  isOpenTrade: boolean = false
): CandleRangeCompleteness {
  const duration = getTimeframeDurationSeconds(tf);
  if (!bars || bars.length === 0) {
    return {
      isComplete: false,
      coveragePct: 0,
      expectedBars: 1,
      actualBars: 0,
      missingBars: 1,
      missingReasons: ['NO_BARS'],
    };
  }

  const reasons = new Set<string>();
  const alignedEntryBarSec = Math.floor(entryTimeSec / duration) * duration;
  const entryClosedBarSec = alignedEntryBarSec - duration;
  const effectiveExitSec = !isOpenTrade && exitTimeSec > entryTimeSec ? exitTimeSec : entryTimeSec;
  const alignedExitBarSec = Math.floor(effectiveExitSec / duration) * duration;

  const initialIdx = findInitialReplayCandleIndex(bars, entryTimeSec, tf);
  if (initialIdx < 0 || bars[0].time > entryClosedBarSec) {
    reasons.add('MISSING_ENTRY_CONTEXT');
  }

  if (!isOpenTrade && exitTimeSec > entryTimeSec) {
    const lastBarCloseSec = getCandleCloseTime(bars[bars.length - 1].time, tf);
    if (lastBarCloseSec < exitTimeSec) {
      reasons.add('MISSING_EXIT_RANGE');
    }
  }

  const bucketSet = new Set<number>();
  for (const b of bars) {
    bucketSet.add(Math.floor(b.time / duration) * duration);
  }

  let expectedBars = 0;
  let actualBarsInRange = 0;
  let missingBars = 0;

  const spanBars = Math.floor((alignedExitBarSec - alignedEntryBarSec) / duration) + 1;
  if (spanBars <= 20000) {
    for (let t = alignedEntryBarSec; t <= alignedExitBarSec; t += duration) {
      if (isForexWeekendUtc(t)) continue;
      expectedBars++;
      if (bucketSet.has(t)) {
        actualBarsInRange++;
      } else {
        missingBars++;
      }
    }
  } else {
    // Fast consecutive gap scan for ultra-long multi-month trades
    const inRangeBars = bars.filter((b) => b.time >= alignedEntryBarSec && b.time <= alignedExitBarSec);
    actualBarsInRange = inRangeBars.length;
    let gapMissing = 0;
    for (let i = 1; i < inRangeBars.length; i++) {
      const prev = Math.floor(inRangeBars[i - 1].time / duration) * duration;
      const curr = Math.floor(inRangeBars[i].time / duration) * duration;
      if (curr - prev > duration) {
        for (let step = prev + duration; step < curr; step += duration) {
          if (!isForexWeekendUtc(step)) gapMissing++;
        }
      }
    }
    missingBars = gapMissing;
    expectedBars = Math.max(1, actualBarsInRange + missingBars);
  }

  // Flag internal gaps if more than 1 bar or >5% of active-session bars inside the trade are missing
  if (missingBars > 0 && (missingBars > 2 || (expectedBars > 0 && missingBars / expectedBars > 0.05))) {
    reasons.add('INTERNAL_GAPS');
  }

  if (expectedBars === 0) {
    expectedBars = 1;
    actualBarsInRange = bars.length > 0 ? 1 : 0;
  }

  const coveragePct = Math.max(0, Math.min(100, Math.round((actualBarsInRange / expectedBars) * 100)));
  const isComplete = reasons.size === 0;

  return {
    isComplete,
    coveragePct,
    expectedBars,
    actualBars: actualBarsInRange,
    missingBars,
    missingReasons: Array.from(reasons),
  };
}

/**
 * Converts playback speed string to timer interval in milliseconds.
 */
export function getPlaybackIntervalMs(speed: ReplayPlaybackSpeed): number {
  switch (speed) {
    case '0.25x':
      return 4000;
    case '0.5x':
      return 2000;
    case '1x':
      return 1000;
    case '2x':
      return 500;
    case '5x':
      return 200;
    case '10x':
      return 100;
    default:
      return 1000;
  }
}

/**
 * Extract progressive slice of visible candles at current step.
 * Strictly guarantees that candles ahead of the replay cursor are NEVER in the returned array.
 */
export function getProgressiveVisibleBars(
  bars: CandleBar[],
  initialIndex: number,
  stepOffset: number
): CandleBar[] {
  if (!bars || bars.length === 0 || initialIndex < 0) return [];

  const maxIndex = Math.min(bars.length - 1, initialIndex + stepOffset);
  // Slice from beginning of dataset up to maxIndex (inclusive)
  return bars.slice(0, maxIndex + 1);
}

/**
 * Validate candle array for mathematical integrity.
 */
export function validateCandleBars(bars: CandleBar[]): { valid: boolean; error?: string } {
  if (!bars || bars.length === 0) {
    return { valid: false, error: 'Empty candle dataset' };
  }

  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (isNaN(b.time) || b.time <= 0) {
      return { valid: false, error: `Invalid bar timestamp at index ${i}` };
    }
    if (isNaN(b.open) || isNaN(b.high) || isNaN(b.low) || isNaN(b.close)) {
      return { valid: false, error: `NaN price value at index ${i}` };
    }
    if (b.high < b.low) {
      return { valid: false, error: `High < Low at index ${i}: high=${b.high}, low=${b.low}` };
    }
    if (b.high < b.open || b.high < b.close) {
      return { valid: false, error: `High lower than Open/Close at index ${i}` };
    }
    if (b.low > b.open || b.low > b.close) {
      return { valid: false, error: `Low higher than Open/Close at index ${i}` };
    }
    if (i > 0 && b.time <= bars[i - 1].time) {
      return { valid: false, error: `Bar timestamps out of chronological order at index ${i}` };
    }
  }

  return { valid: true };
}
