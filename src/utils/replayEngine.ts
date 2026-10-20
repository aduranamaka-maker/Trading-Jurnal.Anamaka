/**
 * TradeJournal Replay Engine & Candle Timing Logic
 * Implements strict candle open/close boundary math, progressive reveal, and zero-lookahead bias.
 */

import { CandleBar, ReplayPlaybackSpeed, ReplayTimeframe } from '../types';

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
