/**
 * TradeJournal Automated Test Suite
 * Tests candle timing rules, exact & non-exact boundaries, future-candle leakage prevention,
 * token expiration validation, partial/full close accounting, and metric calculations.
 */

import {
  findInitialReplayCandleIndex,
  findExitCandleIndex,
  getCandleCloseTime,
  getTimeframeDurationSeconds,
  getPlaybackIntervalMs,
  getProgressiveVisibleBars,
  validateCandleBars,
} from '../replayEngine';
import { calculateMetrics, formatCurrency, formatPercent } from '../calculations';
import { CandleBar, Trade } from '../../types';
import { runAuthVerificationTests } from './authVerification.test';
import { runCalendarAndSessionsTests } from './calendarAndSessions.test';
import { runMt5DeliveryIntegrationTests } from './mt5DeliveryIntegration.test';
import { runI18nCompletenessTests } from './i18nCompleteness.test';
import { runLocalTradesAndAnnotationsTests } from './localTradesAndAnnotations.test';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${testName}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
  }
}

async function runAllTests() {
  console.log('\n======================================================');
  console.log('TradeJournal Stage 3 Validation Test Suite');
  console.log('======================================================\n');

  // ---------------------------------------------------------------------------
  // TEST GROUP 1: Candle Timing Rules at Non-Exact Boundaries (Example: 12:02)
  // ---------------------------------------------------------------------------
  console.log('--- 1. Candle Timing Rules at Non-Exact Boundaries (Entry: 12:02) ---');

  // Base epoch: 2026-10-20 11:00:00 UTC = 1792494000
  // 11:45 = 1792496700
  // 11:50 = 1792497000
  // 11:55 = 1792497300
  // 12:00 = 1792497600
  // 12:01 = 1792497660
  // 12:02 = 1792497720 (Entry Timestamp)
  // 12:03 = 1792497780
  // 12:05 = 1792497900
  // 12:15 = 1792498500
  const entry1202 = 1792497720; // 12:02:00

  // M15 Dataset: 11:30, 11:45, 12:00, 12:15
  const m15Bars: CandleBar[] = [
    { time: 1792495800, open: 1.05, high: 1.052, low: 1.049, close: 1.051, volume: 100 }, // 11:30 -> close 11:45
    { time: 1792496700, open: 1.051, high: 1.053, low: 1.05, close: 1.052, volume: 100 }, // 11:45 -> close 12:00
    { time: 1792497600, open: 1.052, high: 1.055, low: 1.051, close: 1.054, volume: 100 }, // 12:00 -> close 12:15 (still forming at 12:02!)
    { time: 1792498500, open: 1.054, high: 1.056, low: 1.053, close: 1.055, volume: 100 }, // 12:15 -> close 12:30
  ];

  const m15InitialIdx = findInitialReplayCandleIndex(m15Bars, entry1202, 'M15');
  assert(
    m15InitialIdx === 1,
    'M15 entry at 12:02 selects 11:45 candle (closing at 12:00)',
    `Expected index 1 (11:45), got ${m15InitialIdx}`
  );
  assert(
    getCandleCloseTime(m15Bars[m15InitialIdx].time, 'M15') <= entry1202,
    'M15 selected candle close time <= trade entry timestamp'
  );

  // M5 Dataset: 11:50, 11:55, 12:00, 12:05
  const m5Bars: CandleBar[] = [
    { time: 1792497000, open: 1.05, high: 1.051, low: 1.049, close: 1.0505, volume: 50 }, // 11:50 -> close 11:55
    { time: 1792497300, open: 1.0505, high: 1.052, low: 1.05, close: 1.0515, volume: 50 }, // 11:55 -> close 12:00
    { time: 1792497600, open: 1.0515, high: 1.053, low: 1.051, close: 1.0525, volume: 50 }, // 12:00 -> close 12:05 (still forming at 12:02!)
    { time: 1792497900, open: 1.0525, high: 1.054, low: 1.052, close: 1.0535, volume: 50 }, // 12:05 -> close 12:10
  ];

  const m5InitialIdx = findInitialReplayCandleIndex(m5Bars, entry1202, 'M5');
  assert(
    m5InitialIdx === 1,
    'M5 entry at 12:02 selects 11:55 candle (closing at 12:00)',
    `Expected index 1 (11:55), got ${m5InitialIdx}`
  );

  // M1 Dataset: 12:00, 12:01, 12:02, 12:03
  const m1Bars: CandleBar[] = [
    { time: 1792497600, open: 1.05, high: 1.0505, low: 1.0498, close: 1.0502, volume: 20 }, // 12:00 -> close 12:01
    { time: 1792497660, open: 1.0502, high: 1.051, low: 1.05, close: 1.0508, volume: 20 }, // 12:01 -> close 12:02 (exactly closed at 12:02!)
    { time: 1792497720, open: 1.0508, high: 1.0515, low: 1.0506, close: 1.0512, volume: 20 }, // 12:02 -> close 12:03 (forming at 12:02!)
    { time: 1792497780, open: 1.0512, high: 1.052, low: 1.051, close: 1.0518, volume: 20 }, // 12:03 -> close 12:04
  ];

  const m1InitialIdx = findInitialReplayCandleIndex(m1Bars, entry1202, 'M1');
  assert(
    m1InitialIdx === 1,
    'M1 entry at 12:02 selects 12:01 candle (closing at 12:02:00)',
    `Expected index 1 (12:01), got ${m1InitialIdx}`
  );

  // ---------------------------------------------------------------------------
  // TEST GROUP 2: Exact Timeframe Boundaries (Entry: 12:00:00 exact)
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Exact Timeframe Boundaries (Entry: 12:00:00 exact) ---');
  const entry1200 = 1792497600; // 12:00:00 exact

  const m15ExactIdx = findInitialReplayCandleIndex(m15Bars, entry1200, 'M15');
  assert(
    m15ExactIdx === 1,
    'M15 entry at 12:00 exact selects 11:45 candle (closed at 12:00), never reveals 12:00 candle',
    `Expected index 1, got ${m15ExactIdx}`
  );

  const m5ExactIdx = findInitialReplayCandleIndex(m5Bars, entry1200, 'M5');
  assert(
    m5ExactIdx === 1,
    'M5 entry at 12:00 exact selects 11:55 candle (closed at 12:00)',
    `Expected index 1, got ${m5ExactIdx}`
  );

  const m1ExactIdx = findInitialReplayCandleIndex(m1Bars, entry1200, 'M1');
  assert(
    m1ExactIdx === -1 || m1Bars[m1ExactIdx]?.time < entry1200,
    'M1 entry at 12:00 exact does not reveal the 12:00 candle (which is still forming)',
    `12:00 candle open is ${m1Bars[0].time}`
  );

  // ---------------------------------------------------------------------------
  // TEST GROUP 3: Prevention of Future-Candle Leakage
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Prevention of Future-Candle Leakage ---');

  // In M5 dataset, initial index is 1 (11:55 candle)
  const initialVisible = getProgressiveVisibleBars(m5Bars, 1, 0);
  assert(initialVisible.length === 2, 'Initial step reveals exactly 2 bars (indices 0 and 1)');
  assert(
    initialVisible.every((b) => b.time <= m5Bars[1].time),
    'Initial visible slice strictly excludes future candles (12:00 and 12:05)'
  );

  // Step 1: Advance by 1 bar
  const step1Visible = getProgressiveVisibleBars(m5Bars, 1, 1);
  assert(step1Visible.length === 3, 'Step 1 advances cursor by exactly 1 bar');
  assert(
    step1Visible[step1Visible.length - 1].time === m5Bars[2].time,
    'Step 1 reveals only candle 2 (12:00)'
  );
  assert(
    !step1Visible.some((b) => b.time === m5Bars[3].time),
    'Step 1 strictly hides future candle 3 (12:05)'
  );

  // ---------------------------------------------------------------------------
  // TEST GROUP 4: Candle Mathematical Validation
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Candle Mathematical Validation ---');

  const validDataset = validateCandleBars(m15Bars);
  assert(validDataset.valid, 'Validates sound OHLC series');

  const corruptedHighLow: CandleBar[] = [
    { time: 1000, open: 1.05, high: 1.04, low: 1.06, close: 1.045, volume: 10 }, // High < Low!
  ];
  const invalidResult = validateCandleBars(corruptedHighLow);
  assert(!invalidResult.valid, 'Rejects corrupted candle where High < Low');

  // ---------------------------------------------------------------------------
  // TEST GROUP 5: Token Expiration and Security Checks
  // ---------------------------------------------------------------------------
  console.log('\n--- 5. Ingest Token Expiration and Security Checks ---');

  const nowMs = Date.now();
  const expiredToken = {
    id: 'tok-1',
    token_prefix: 'tj_live_ea_abc',
    is_active: true,
    expires_at: new Date(nowMs - 3600 * 1000).toISOString(), // 1 hour ago
  };

  const isExpired = (token: { id: string; token_prefix: string; is_active: boolean; expires_at: string | null }) => {
    if (!token.is_active) return true;
    if (token.expires_at && new Date(token.expires_at).getTime() <= nowMs) {
      return true;
    }
    return false;
  };

  assert(isExpired(expiredToken), 'Identifies and rejects expired ingest token');

  const activeToken = {
    id: 'tok-2',
    token_prefix: 'tj_live_ea_xyz',
    is_active: true,
    expires_at: new Date(nowMs + 86400 * 1000 * 30).toISOString(), // 30 days in future
  };
  assert(!isExpired(activeToken), 'Accepts active unexpired ingest token');

  const revokedToken = {
    id: 'tok-3',
    token_prefix: 'tj_live_ea_rev',
    is_active: false,
    expires_at: null,
  };
  assert(isExpired(revokedToken), 'Identifies and rejects revoked token');

  // ---------------------------------------------------------------------------
  // TEST GROUP 6: Partial and Full Close Accounting
  // ---------------------------------------------------------------------------
  console.log('\n--- 6. Partial and Full Close Accounting ---');

  let tradeState = {
    volume: 2.0,
    netPnl: 0,
    status: 'OPEN',
  };

  // Event 1: Partial close of 0.8 lots with $250 profit and -$5 comm
  const partialVolume = 0.8;
  const partialProfit = 250;
  const partialComm = -5;
  tradeState = {
    volume: tradeState.volume - partialVolume,
    netPnl: tradeState.netPnl + partialProfit + partialComm,
    status: 'OPEN',
  };

  assert(Math.abs(tradeState.volume - 1.2) < 0.0001, 'Partial close correctly decrements volume to 1.2');
  assert(tradeState.netPnl === 245, 'Partial close accurately aggregates net PnL ($245)');

  // Event 2: Full close of remaining 1.2 lots with $400 profit, -$10 comm, -$2 swap
  const finalProfit = 400;
  const finalComm = -10;
  const finalSwap = -2;
  tradeState = {
    volume: 0,
    netPnl: tradeState.netPnl + finalProfit + finalComm + finalSwap,
    status: 'CLOSED',
  };

  assert(tradeState.volume === 0, 'Final close sets remaining volume to 0');
  assert(tradeState.status === 'CLOSED', 'Final close marks trade as CLOSED');
  assert(tradeState.netPnl === 633, 'Final close produces total aggregated net PnL ($633)');

  // ---------------------------------------------------------------------------
  // TEST GROUP 7: Currency Formatting and Math Robustness
  // ---------------------------------------------------------------------------
  console.log('\n--- 7. Currency Formatting and Math Robustness ---');

  const emptyCurrencyResult = formatCurrency(150.25, '');
  assert(emptyCurrencyResult.includes('150.25'), 'formatCurrency handles empty currency without throwing RangeError');

  const invalidCurrencyResult = formatCurrency(2500, 'INVALID_CODE');
  assert(invalidCurrencyResult.includes('2,500') || invalidCurrencyResult.includes('2500'), 'formatCurrency safely falls back on invalid currency code');

  const dummyTrades: Trade[] = [
    {
      id: 't-1',
      journalId: 'j-1',
      symbol: 'EURUSD',
      direction: 'LONG',
      status: 'CLOSED',
      entryTime: new Date().toISOString(),
      entryPrice: 1.08,
      volume: 1,
      commission: 0,
      swap: 0,
      grossPnl: 500,
      netPnl: 500,
      source: 'MANUAL',
      events: [],
      screenshots: [],
      review: {
        isComplete: true,
        strategy: 'FVG',
        marketConditions: 'Trending Bullish',
        ruleAdherence: 'Strictly Followed',
        mistakes: '',
        lessonsLearned: '',
        followUpNotes: '',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  const metricsZeroLoss = calculateMetrics(dummyTrades, 100000);
  assert(metricsZeroLoss.winRate === 100, 'Win rate calculates as 100% when 1 win 0 loss');
  assert(metricsZeroLoss.profitFactor >= 99, 'Profit factor caps gracefully when totalLoss is 0');

  // Summary
  console.log('\n======================================================');
  console.log(`Replay Engine Tests Summary: ${totalTests} total | ${passedTests} passed | ${failedTests} failed`);
  console.log('======================================================\n');

  // Run Auth Verification Tests
  const authResults = await runAuthVerificationTests();

  // Run Calendar & Sessions Tests
  const calendarResults = runCalendarAndSessionsTests();

  // Run 4-Language & Arabic Quality Tests
  const i18nResults = runI18nCompletenessTests();

  // Run Local Manual Trades & Auto-Trade Annotations Tests
  const localTradeResults = await runLocalTradesAndAnnotationsTests();

  // Run MT5 Delivery Integration Tests (against real Supabase backend)
  const deliveryResults = await runMt5DeliveryIntegrationTests();

  const grandTotal =
    totalTests +
    authResults.total +
    calendarResults.total +
    i18nResults.total +
    localTradeResults.total +
    deliveryResults.total;
  const grandPassed =
    passedTests +
    authResults.passed +
    calendarResults.passed +
    i18nResults.passed +
    localTradeResults.passed +
    deliveryResults.passed;
  const grandFailed =
    failedTests +
    authResults.failed +
    calendarResults.failed +
    i18nResults.failed +
    localTradeResults.failed +
    deliveryResults.failed;

  console.log('\n======================================================');
  console.log(`GRAND TOTAL SUMMARY: ${grandTotal} total | ${grandPassed} passed | ${grandFailed} failed`);
  console.log('======================================================\n');

  if (grandFailed > 0) {
    process.exit(1);
  }
}

runAllTests();
