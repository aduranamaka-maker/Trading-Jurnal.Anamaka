import { parseTimezoneOffsetMinutes, formatWithTimezone, isTodayInTimezone, isTomorrowInTimezone, getDateStringInTimezone } from '../timezoneUtils';
import { calculateSessionState, MARKET_SESSIONS_CONFIG } from '../../hooks/useMarketSessions';
import { normalizeEvent } from '../../services/calendarService';
import { MarketSessionConfig } from '../../types/calendar';

export function runCalendarAndSessionsTests(): { passed: number; total: number; failed: number } {
  console.log('\n======================================================');
  console.log('TradeJournal Market Sessions & Economic Calendar Test Suite');
  console.log('======================================================\n');

  let passed = 0;
  let failed = 0;
  let total = 0;

  function assert(condition: boolean, msg: string, detail?: string) {
    total++;
    if (condition) {
      passed++;
      console.log(`  ✓ PASS: ${msg}`);
    } else {
      failed++;
      console.error(`  ✗ FAIL: ${msg} ${detail ? `(${detail})` : ''}`);
    }
  }

  // --- 1. Timezone Offset Parser & Formatters ---
  console.log('--- 1. Timezone Parsing and Fixed Offsets ---');
  assert(parseTimezoneOffsetMinutes('UTC+3:30') === 210, 'Parses half-hour positive offset UTC+3:30 into +210 min');
  assert(parseTimezoneOffsetMinutes('UTC+03:30') === 210, 'Parses padded offset UTC+03:30 into +210 min');
  assert(parseTimezoneOffsetMinutes('UTC-5') === -300, 'Parses negative offset UTC-5 into -300 min');
  assert(parseTimezoneOffsetMinutes('UTC-08:00') === -480, 'Parses negative offset UTC-08:00 into -480 min');
  assert(parseTimezoneOffsetMinutes('UTC+0') === 0, 'Parses zero offset UTC+0 into 0 min');
  assert(parseTimezoneOffsetMinutes('America/New_York') === null, 'Returns null for IANA named timezone America/New_York');
  assert(parseTimezoneOffsetMinutes('UTC') === null, 'Returns null for standard UTC name');

  // --- 2. Timezone Formatting with Auto-DST and Offsets ---
  console.log('\n--- 2. Date Formatting Across IANA Zones and Fixed Offsets ---');
  const sampleUtc = new Date('2026-11-09T13:30:00Z'); // 13:30 UTC

  // In New York (Standard time in Nov, UTC-5): 13:30 UTC -> 08:30 AM
  const nyFormatted = formatWithTimezone(sampleUtc, 'America/New_York', { hour: '2-digit', minute: '2-digit', hour12: false });
  assert(nyFormatted === '08:30', `America/New_York formats 13:30 UTC as 08:30 EST (got: ${nyFormatted})`);

  // In fixed UTC+3:30: 13:30 UTC -> 17:00
  const tehranFixedFormatted = formatWithTimezone(sampleUtc, 'UTC+3:30', { hour: '2-digit', minute: '2-digit', hour12: false });
  assert(tehranFixedFormatted === '17:00', `UTC+3:30 formats 13:30 UTC as 17:00 (got: ${tehranFixedFormatted})`);

  // In fixed UTC-5: 13:30 UTC -> 08:30
  const utcMinus5Formatted = formatWithTimezone(sampleUtc, 'UTC-5', { hour: '2-digit', minute: '2-digit', hour12: false });
  assert(utcMinus5Formatted === '08:30', `UTC-5 formats 13:30 UTC as 08:30 (got: ${utcMinus5Formatted})`);

  // Zero RangeError test on edge case timezones
  let threwRangeError = false;
  try {
    formatWithTimezone(sampleUtc, 'UTC+5:30', { hour: 'numeric', minute: 'numeric' });
    formatWithTimezone(sampleUtc, 'UTC-4', { hour: 'numeric', minute: 'numeric' });
    formatWithTimezone(sampleUtc, 'Invalid/Zone', { hour: 'numeric', minute: 'numeric' });
  } catch {
    threwRangeError = true;
  }
  assert(!threwRangeError, 'formatWithTimezone safely handles half-hour offsets and invalid zones without RangeError');

  // --- 3. Date Boundary & Presets in Active Timezone ---
  console.log('\n--- 3. Timezone Boundary Calculation ---');
  // At 23:00 UTC on Nov 9: In UTC it is Nov 9, but in UTC+3:30 it is already 02:30 AM on Nov 10!
  const nearMidnightUtc = '2026-11-09T23:00:00Z';
  const utcDateStr = getDateStringInTimezone(nearMidnightUtc, 'UTC');
  const tehranDateStr = getDateStringInTimezone(nearMidnightUtc, 'UTC+3:30');
  assert(utcDateStr === '2026-11-09', `Date in UTC is 2026-11-09 (got: ${utcDateStr})`);
  assert(tehranDateStr === '2026-11-10', `Date in UTC+3:30 crossed midnight to 2026-11-10 (got: ${tehranDateStr})`);

  // --- 4. Market Session State & Countdown Transitions ---
  console.log('\n--- 4. Market Sessions Calculation ---');
  const londonConfig = MARKET_SESSIONS_CONFIG.find((s) => s.id === 'london')!;
  const nyConfig = MARKET_SESSIONS_CONFIG.find((s) => s.id === 'newyork')!;

  // During London trading hours: Monday at 10:00 UTC (10:00 GMT London time) -> London is OPEN
  const mondayMiddayLondon = new Date('2026-11-09T10:00:00Z');
  const londonOpenState = calculateSessionState(londonConfig, mondayMiddayLondon, 'UTC');
  assert(londonOpenState.isOpen === true, 'London session is OPEN on Monday at 10:00 GMT');
  assert(londonOpenState.actionText === 'Closes in', 'Open session displays "Closes in"');
  assert(londonOpenState.remainingSeconds === 7 * 3600, `London closes at 17:00, remaining = 7h (got: ${londonOpenState.remainingSeconds / 3600}h)`);
  assert(londonOpenState.countdownFormatted === '07h 00m 00s', `Countdown matches 07h 00m 00s (got: ${londonOpenState.countdownFormatted})`);

  // Monday at 05:00 UTC (05:00 London time) -> London is CLOSED (opens at 08:00)
  const mondayEarlyLondon = new Date('2026-11-09T05:00:00Z');
  const londonClosedState = calculateSessionState(londonConfig, mondayEarlyLondon, 'UTC');
  assert(londonClosedState.isOpen === false, 'London session is CLOSED on Monday at 05:00 GMT');
  assert(londonClosedState.actionText === 'Opens in', 'Closed session displays "Opens in"');
  assert(londonClosedState.remainingSeconds === 3 * 3600, `London opens at 08:00, remaining = 3h (got: ${londonClosedState.remainingSeconds / 3600}h)`);

  // Weekend session test: Saturday 12:00 UTC
  const saturdayUtc = new Date('2026-11-14T12:00:00Z');
  const nyWeekendState = calculateSessionState(nyConfig, saturdayUtc, 'UTC');
  assert(nyWeekendState.isOpen === false, 'New York is CLOSED on Saturday');
  assert(nyWeekendState.isWeekend === true, 'Correctly flags Saturday as Weekend');
  assert(nyWeekendState.statusText === 'Weekend', 'Status text is Weekend on Saturday');
  assert(nyWeekendState.actionText === 'Opens in', 'Displays "Opens in" on Weekend');

  // --- 5. Economic Event Normalization & Zero-Value Preservation ---
  console.log('\n--- 5. Economic Event Normalization & Empty Actual Handling ---');
  const rawScheduledEvent = {
    id: 'usd-cpi-mom.20261112T1330',
    ts: 1794490200,
    time: '2026-11-12T13:30:00Z',
    currency: 'USD',
    impact: 'high',
    title: 'Consumer Price Index MoM',
    forecast: '0.2%',
    previous: '0.3%',
    actual: '', // Not yet published! Must NOT be converted to 0
    status: 'scheduled',
  };

  const normScheduled = normalizeEvent(rawScheduledEvent);
  assert(normScheduled.actual === '', 'Preserves empty string for unpublished actual (does NOT turn into 0 or "0")');
  assert(normScheduled.forecast === '0.2%', 'Preserves original forecast formatting "0.2%"');
  assert(normScheduled.previous === '0.3%', 'Preserves original previous formatting "0.3%"');
  assert(normScheduled.id === 'usd-cpi-mom.20261112T1330', 'Preserves stable event ID');
  assert(normScheduled.impact === 'high', 'Normalizes impact to "high"');
  assert(normScheduled.status === 'scheduled', 'Normalizes status to "scheduled"');

  const rawPublishedEvent = {
    id: 'cny-cpi.20261109T0130',
    ts: 1794187800,
    time: '2026-11-09T01:30:00Z',
    currency: 'CNY',
    impact: 'medium',
    title: 'CPI YoY',
    forecast: '0.1%',
    previous: '0.4%',
    actual: '0.3%', // Newly published!
    status: 'scheduled',
  };
  const normPublished = normalizeEvent(rawPublishedEvent);
  assert(normPublished.actual === '0.3%', 'Preserves newly published actual value "0.3%"');

  const normZeroActual = normalizeEvent({ ...rawPublishedEvent, actual: '0%' });
  assert(normZeroActual.actual === '0%', 'Preserves legitimate numeric zero release "0%" without stripping it');

  const rawMovedEvent = {
    id: 'jpy-ip.20261116T0430',
    time: '2026-11-16T04:30:00Z',
    currency: 'jpy',
    impact: 'low',
    title: 'Industrial Production',
    actual: '',
    status: 'moved',
    moved_from: '2026-11-13T04:30:00Z',
  };
  const normMoved = normalizeEvent(rawMovedEvent);
  assert(normMoved.status === 'moved', 'Normalizes moved status');
  assert(normMoved.moved_from === '2026-11-13T04:30:00Z', 'Preserves moved_from original timestamp');
  assert(normMoved.currency === 'JPY', 'Uppercases currency code to JPY');

  console.log(`\nCalendar & Sessions Summary: ${passed}/${total} passed (${failed} failed).\n`);
  return { passed, total, failed };
}

// Auto-run when executed directly via tsx
if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('calendarAndSessions')) {
  const result = runCalendarAndSessionsTests();
  if (result.failed > 0) {
    process.exit(1);
  }
}
