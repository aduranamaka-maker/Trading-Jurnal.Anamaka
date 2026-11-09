import { useState, useEffect, useMemo } from 'react';
import { MarketSessionConfig, MarketSessionState } from '../types/calendar';
import { formatTime24 } from '../utils/timezoneUtils';

export const MARKET_SESSIONS_CONFIG: MarketSessionConfig[] = [
  {
    id: 'sydney',
    name: 'Sydney',
    cityName: 'Sydney',
    timeZone: 'Australia/Sydney',
    openHour: 7,
    openMinute: 0,
    closeHour: 16,
    closeMinute: 0,
    countryCode: 'AU',
    flag: '🇦🇺',
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    cityName: 'Tokyo',
    timeZone: 'Asia/Tokyo',
    openHour: 9,
    openMinute: 0,
    closeHour: 18,
    closeMinute: 0,
    countryCode: 'JP',
    flag: '🇯🇵',
  },
  {
    id: 'london',
    name: 'London',
    cityName: 'London',
    timeZone: 'Europe/London',
    openHour: 8,
    openMinute: 0,
    closeHour: 17,
    closeMinute: 0,
    countryCode: 'GB',
    flag: '🇬🇧',
  },
  {
    id: 'newyork',
    name: 'New York',
    cityName: 'New York',
    timeZone: 'America/New_York',
    openHour: 8,
    openMinute: 0,
    closeHour: 17,
    closeMinute: 0,
    countryCode: 'US',
    flag: '🇺🇸',
  },
];

/**
 * Derives UTC timestamp corresponding to local session open/close hours on a given target day.
 */
function solveSessionUtcInstant(
  baseDate: Date,
  timeZone: string,
  targetHour: number,
  targetMinute: number
): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(baseDate);

  const p: Record<string, string> = {};
  for (const item of parts) p[item.type] = item.value;

  const guessIso = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T${String(targetHour).padStart(2, '0')}:${String(targetMinute).padStart(2, '0')}:00Z`;
  let guess = new Date(guessIso);

  // Iteratively converge to account for local DST and UTC offset
  for (let i = 0; i < 3; i++) {
    const curParts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(guess);
    const curP: Record<string, number> = {};
    for (const item of curParts) curP[item.type] = Number(item.value);
    const diffMinutes = targetHour * 60 + targetMinute - (curP.hour * 60 + curP.minute);
    if (diffMinutes === 0) break;
    guess = new Date(guess.getTime() + diffMinutes * 60000);
  }
  return guess;
}

/**
 * Pure calculation of a session's state at a given clock instant.
 */
export function calculateSessionState(
  config: MarketSessionConfig,
  now: Date,
  userTimezone: string = 'UTC'
): MarketSessionState {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: config.timeZone,
    weekday: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);

  const p: Record<string, string> = {};
  for (const item of parts) p[item.type] = item.value;

  const weekday = p.weekday; // "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"
  const curHour = Number(p.hour);
  const curMin = Number(p.minute);
  const curSec = Number(p.second);
  const curTotalSeconds = (curHour * 60 + curMin) * 60 + curSec;
  const openTotalSeconds = (config.openHour * 60 + config.openMinute) * 60;
  const closeTotalSeconds = (config.closeHour * 60 + config.closeMinute) * 60;

  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  const isOpen = !isWeekend && curTotalSeconds >= openTotalSeconds && curTotalSeconds < closeTotalSeconds;

  let actionText: 'Closes in' | 'Opens in' = isOpen ? 'Closes in' : 'Opens in';
  let remainingSeconds = 0;
  let progressPct = 0;

  if (isOpen) {
    remainingSeconds = Math.max(0, closeTotalSeconds - curTotalSeconds);
    const duration = closeTotalSeconds - openTotalSeconds;
    progressPct = duration > 0 ? Math.min(100, Math.round(((curTotalSeconds - openTotalSeconds) / duration) * 100)) : 0;
  } else {
    if (!isWeekend && curTotalSeconds < openTotalSeconds) {
      // Opens later today
      remainingSeconds = Math.max(0, openTotalSeconds - curTotalSeconds);
    } else if (!isWeekend && curTotalSeconds >= closeTotalSeconds) {
      // Closed for today
      const untilMidnight = 86400 - curTotalSeconds;
      if (weekday === 'Fri') {
        // Friday after close: opens Monday morning
        remainingSeconds = untilMidnight + 86400 * 2 + openTotalSeconds;
      } else {
        // Opens tomorrow morning
        remainingSeconds = untilMidnight + openTotalSeconds;
      }
    } else if (weekday === 'Sat') {
      const untilMidnight = 86400 - curTotalSeconds;
      remainingSeconds = untilMidnight + 86400 + openTotalSeconds;
    } else if (weekday === 'Sun') {
      const untilMidnight = 86400 - curTotalSeconds;
      remainingSeconds = untilMidnight + openTotalSeconds;
    }
  }

  const h = Math.floor(remainingSeconds / 3600);
  const m = Math.floor((remainingSeconds % 3600) / 60);
  const s = remainingSeconds % 60;
  const countdownFormatted = `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;

  // Local schedule format (e.g. 08:00 - 17:00)
  const openTimeStr = `${String(config.openHour).padStart(2, '0')}:${String(config.openMinute).padStart(2, '0')}`;
  const closeTimeStr = `${String(config.closeHour).padStart(2, '0')}:${String(config.closeMinute).padStart(2, '0')}`;
  const formattedLocalHours = `${openTimeStr} - ${closeTimeStr}`;

  // User timezone schedule format (convert today's open and close to user's timezone)
  const todayOpenUtc = solveSessionUtcInstant(now, config.timeZone, config.openHour, config.openMinute);
  const todayCloseUtc = solveSessionUtcInstant(now, config.timeZone, config.closeHour, config.closeMinute);
  const userOpenStr = formatTime24(todayOpenUtc, userTimezone);
  const userCloseStr = formatTime24(todayCloseUtc, userTimezone);
  const formattedUserHours = `${userOpenStr} - ${userCloseStr}`;

  let statusText: 'Open' | 'Closed' | 'Weekend' = isOpen ? 'Open' : isWeekend ? 'Weekend' : 'Closed';

  return {
    config,
    isOpen,
    isWeekend,
    statusText,
    actionText,
    formattedLocalHours,
    formattedUserHours,
    countdownFormatted,
    remainingSeconds,
    progressPct,
  };
}

/**
 * Hook providing live market session countdowns via a single shared timer.
 */
export function useMarketSessions(userTimezone: string = 'UTC') {
  const [clock, setClock] = useState<Date>(() => new Date());

  useEffect(() => {
    // Single 1-second shared ticker for all sessions
    const timer = setInterval(() => {
      // Pause updates if tab is hidden to save battery/resources
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      setClock(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const sessionStates = useMemo(() => {
    return MARKET_SESSIONS_CONFIG.map((cfg) => calculateSessionState(cfg, clock, userTimezone));
  }, [clock, userTimezone]);

  return {
    clock,
    sessions: sessionStates,
  };
}
