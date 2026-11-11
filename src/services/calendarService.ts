/**
 * Economic Calendar Service
 *
 * Implements resilient multi-tier data loading:
 * 1. Primary Source: Supabase `public.economic_events` table (filtered from start of today UTC onwards).
 * 2. Realtime Sync: Supabase Realtime channel listening to updates (actual values, status, time changes).
 * 3. Graceful Fallback: Backend proxy /api/calendar, then public showmytrades feed.
 * 4. Value Protection: Empty values never overwrite existing valid actual/forecast values.
 * 5. Event Title Normalization: Integrates standard financial acronyms (NFP, CPI, etc.).
 */

import { supabase } from '../lib/supabase';
import { EconomicCalendarEvent, EventImpact, EventStatus } from '../types/calendar';
import { resolveEventTitle } from '../utils/economicEventAbbreviations';

const BACKEND_PROXY_URL = '/api/calendar';
const PUBLIC_FALLBACK_URL =
  'https://showmytrades.com/api/public/calendar/v1?currency=USD%2CEUR%2CGBP%2CJPY%2CAUD%2CCAD%2CCHF%2CNZD%2CCNY&impact=high%2Cmedium%2Clow&days=7';

const SESSION_STORAGE_KEY = 'tradejournal_economic_calendar_cache';

let memoryCache: {
  timestamp: number;
  events: EconomicCalendarEvent[];
} | null = null;

const CACHE_LIFETIME_MS = 3 * 60 * 1000; // 3 minutes

/**
 * Returns UTC start-of-today timestamp (00:00:00.000Z)
 */
export function getStartOfTodayUtc(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/**
 * Normalizes raw event row from Supabase or external feed into EconomicCalendarEvent
 */
export function normalizeEvent(raw: any, existingEvent?: EconomicCalendarEvent): EconomicCalendarEvent {
  const impactRaw = (raw.impact || '').toLowerCase();
  let impact: EventImpact = 'low';
  if (impactRaw.includes('high')) impact = 'high';
  else if (impactRaw.includes('med')) impact = 'medium';
  else if (impactRaw.includes('hol')) impact = 'holiday';

  const statusRaw = (raw.status || '').toLowerCase();
  let status: EventStatus = 'scheduled';
  if (statusRaw.includes('cancel')) status = 'cancelled';
  else if (statusRaw.includes('move')) status = 'moved';
  else if (statusRaw.includes('tent')) status = 'tentative';

  const rawTitle = String(raw.title || 'Economic Event').trim();
  const currency = String(raw.currency || 'USD').toUpperCase();
  const { abbreviation, fullTitle, periodSuffix } = resolveEventTitle(rawTitle, currency);

  // Time handling: accept ISO string or event_timestamp or ts
  const rawIso = raw.event_timestamp || raw.time;
  const time = typeof rawIso === 'string' ? rawIso : new Date((raw.ts || 0) * 1000).toISOString();
  const ts = typeof raw.ts === 'number' ? raw.ts : Math.floor(new Date(time).getTime() / 1000);

  // Critical Value Protection: empty string or null must NEVER overwrite an existing valid actual value
  const incomingActual = raw.actual !== undefined && raw.actual !== null ? String(raw.actual).trim() : '';
  const finalActual = incomingActual !== '' ? incomingActual : existingEvent?.actual || '';

  const incomingForecast = raw.forecast !== undefined && raw.forecast !== null ? String(raw.forecast).trim() : '';
  const finalForecast = incomingForecast !== '' ? incomingForecast : existingEvent?.forecast || '';

  const incomingPrevious = raw.previous !== undefined && raw.previous !== null ? String(raw.previous).trim() : '';
  const finalPrevious = incomingPrevious !== '' ? incomingPrevious : existingEvent?.previous || '';

  const period = raw.period ? String(raw.period) : periodSuffix;

  return {
    id: String(raw.id || `${currency}-${rawTitle}-${time}`),
    ts,
    time,
    currency,
    impact,
    title: fullTitle,
    abbreviation,
    fullTitle,
    forecast: finalForecast,
    previous: finalPrevious,
    actual: finalActual,
    status,
    moved_from: raw.moved_from ? String(raw.moved_from) : undefined,
    period,
    confidence: raw.confidence ? String(raw.confidence) : undefined,
  };
}

/**
 * Fetch calendar data with Supabase primary source and resilient fallbacks
 */
export async function fetchEconomicCalendar(forceRefresh = false): Promise<EconomicCalendarEvent[]> {
  const now = Date.now();

  // Return memory cache if still fresh and not forcing refresh
  if (!forceRefresh && memoryCache && now - memoryCache.timestamp < CACHE_LIFETIME_MS) {
    return memoryCache.events;
  }

  // Check sessionStorage cache
  if (!forceRefresh && !memoryCache && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.timestamp && now - parsed.timestamp < CACHE_LIFETIME_MS && Array.isArray(parsed.events)) {
          memoryCache = parsed;
          return parsed.events;
        }
      }
    } catch {}
  }

  const startOfTodayUtcIso = getStartOfTodayUtc().toISOString();

  // 1. PRIMARY SOURCE: Query Supabase public.economic_events
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('economic_events')
        .select('*')
        .gte('event_timestamp', startOfTodayUtcIso)
        .order('event_timestamp', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const normalized = data.map((row) => normalizeEvent(row));
        memoryCache = { timestamp: now, events: normalized };

        if (typeof window !== 'undefined' && window.sessionStorage) {
          try {
            sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(memoryCache));
          } catch {}
        }
        return normalized;
      }
    } catch (supabaseErr) {
      console.warn('Supabase economic_events query failed, proceeding to proxy fallback:', supabaseErr);
    }
  }

  // 2. BACKEND PROXY FALLBACK: /api/calendar
  try {
    const url = forceRefresh ? `${BACKEND_PROXY_URL}?refresh=true` : BACKEND_PROXY_URL;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    if (res.ok) {
      const json = await res.json();
      const rawList = Array.isArray(json) ? json : json.events || json.data || [];
      const startOfTodaySec = Math.floor(getStartOfTodayUtc().getTime() / 1000);

      // Filter out events before today UTC
      const normalized = rawList
        .map((r: any) => normalizeEvent(r))
        .filter((ev: EconomicCalendarEvent) => ev.ts >= startOfTodaySec);

      normalized.sort((a: EconomicCalendarEvent, b: EconomicCalendarEvent) => a.ts - b.ts);

      memoryCache = { timestamp: now, events: normalized };
      if (typeof window !== 'undefined' && window.sessionStorage) {
        try {
          sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(memoryCache));
        } catch {}
      }
      return normalized;
    }
  } catch (backendErr) {
    console.warn('Backend proxy /api/calendar unavailable, trying public fallback:', backendErr);
  }

  // 3. PUBLIC FEED FALLBACK
  try {
    const res = await fetch(PUBLIC_FALLBACK_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const json = await res.json();
      const rawList = Array.isArray(json) ? json : json.events || json.data || [];
      const startOfTodaySec = Math.floor(getStartOfTodayUtc().getTime() / 1000);

      const normalized = rawList
        .map((r: any) => normalizeEvent(r))
        .filter((ev: EconomicCalendarEvent) => ev.ts >= startOfTodaySec);

      normalized.sort((a: EconomicCalendarEvent, b: EconomicCalendarEvent) => a.ts - b.ts);

      memoryCache = { timestamp: now, events: normalized };
      if (typeof window !== 'undefined' && window.sessionStorage) {
        try {
          sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(memoryCache));
        } catch {}
      }
      return normalized;
    }
  } catch (publicErr) {
    console.error('Failed to fetch from public calendar fallback:', publicErr);
  }

  // 4. Stale cache fallback if available
  if (memoryCache?.events && memoryCache.events.length > 0) {
    return memoryCache.events;
  }

  throw new Error('Unable to retrieve economic calendar data. Check network connection.');
}

/**
 * Realtime Subscription to Supabase economic_events table
 * Broadcasts row-level changes (e.g. newly released Actual value) immediately to listeners.
 */
export function subscribeToEconomicCalendarRealtime(
  onEventUpdated: (updatedEvent: EconomicCalendarEvent) => void,
  onFullReloadNeeded?: () => void
): () => void {
  if (!supabase) {
    return () => {};
  }

  const channelName = `economic_events_live_${Date.now()}`;
  let pollingFallbackTimer: ReturnType<typeof setInterval> | null = null;

  const startLightPolling = () => {
    if (pollingFallbackTimer) return;
    pollingFallbackTimer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        if (onFullReloadNeeded) onFullReloadNeeded();
      } catch {}
    }, 60000); // 1-minute fallback polling
  };

  const stopLightPolling = () => {
    if (pollingFallbackTimer) {
      clearInterval(pollingFallbackTimer);
      pollingFallbackTimer = null;
    }
  };

  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'economic_events',
      },
      (payload) => {
        if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
          const row = payload.new;
          if (row && row.id) {
            // Find existing event in memory cache to avoid wiping valid actuals
            const existing = memoryCache?.events.find((e) => e.id === row.id);
            const normalized = normalizeEvent(row, existing);

            // Update in-memory cache
            if (memoryCache?.events) {
              const idx = memoryCache.events.findIndex((e) => e.id === normalized.id);
              if (idx !== -1) {
                memoryCache.events[idx] = normalized;
              } else {
                memoryCache.events.push(normalized);
                memoryCache.events.sort((a, b) => a.ts - b.ts);
              }
            }

            onEventUpdated(normalized);
          }
        } else if (payload.eventType === 'DELETE') {
          if (onFullReloadNeeded) {
            onFullReloadNeeded();
          }
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        stopLightPolling();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        console.warn(`[Realtime] Economic events channel status: ${status}, engaging light polling fallback.`);
        startLightPolling();
      }
    });

  return () => {
    stopLightPolling();
    supabase?.removeChannel(channel).catch(() => {});
  };
}

/**
 * Background auto-refresh polling subscription (runs every intervalMs)
 */
export function subscribeToCalendarUpdates(
  onUpdate: (events: EconomicCalendarEvent[]) => void,
  intervalMs = 180000
): () => void {
  const timer = setInterval(async () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    try {
      const freshEvents = await fetchEconomicCalendar(true);
      onUpdate(freshEvents);
    } catch (err) {
      console.warn('Background calendar update skipped:', err);
    }
  }, intervalMs);

  return () => clearInterval(timer);
}
