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
import {
  CalendarFeedMeta,
  CalendarFetchResult,
  EconomicCalendarEvent,
  EventImpact,
  EventStatus,
} from '../types/calendar';
import { resolveEventTitle } from '../utils/economicEventAbbreviations';
import { translateStatic } from '../i18n/staticTranslate';

const BACKEND_PROXY_URL = '/api/calendar';
const PUBLIC_FALLBACK_URL =
  'https://showmytrades.com/api/public/calendar/v1?currency=USD%2CEUR%2CGBP%2CJPY%2CAUD%2CCAD%2CCHF%2CNZD%2CCNY&impact=high%2Cmedium%2Clow&days=7';

const SESSION_STORAGE_KEY = 'tradejournal_economic_calendar_cache_v2';

let memoryCache: {
  timestamp: number;
  events: EconomicCalendarEvent[];
  meta: CalendarFeedMeta;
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

function cleanOptionalMetric(rawVal: unknown): string {
  if (rawVal === undefined || rawVal === null) return '';
  const str = String(rawVal).trim();
  if (!str || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined' || str.toLowerCase() === 'nan') {
    return '';
  }
  return str;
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

  // Critical Value Protection: empty string or null must NEVER overwrite an existing valid actual value,
  // and missing actuals must remain '' (never 0). Valid numeric/string releases such as '0%' are preserved.
  const incomingActual = cleanOptionalMetric(raw.actual);
  const finalActual = incomingActual !== '' ? incomingActual : existingEvent?.actual || '';

  const incomingForecast = cleanOptionalMetric(raw.forecast);
  const finalForecast = incomingForecast !== '' ? incomingForecast : existingEvent?.forecast || '';

  const incomingPrevious = cleanOptionalMetric(raw.previous);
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

function saveToCaches(now: number, events: EconomicCalendarEvent[], meta: CalendarFeedMeta) {
  memoryCache = { timestamp: now, events, meta };
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(memoryCache));
    } catch {}
  }
}

/**
 * Fetch calendar data along with provider sync metadata and local refresh timestamp.
 */
export async function fetchEconomicCalendarWithMeta(forceRefresh = false): Promise<CalendarFetchResult> {
  const now = Date.now();

  // Return memory cache if still fresh and not forcing refresh
  if (!forceRefresh && memoryCache && now - memoryCache.timestamp < CACHE_LIFETIME_MS) {
    return {
      events: memoryCache.events,
      meta: memoryCache.meta,
    };
  }

  // Check sessionStorage cache
  if (!forceRefresh && !memoryCache && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed.timestamp &&
          now - parsed.timestamp < CACHE_LIFETIME_MS &&
          Array.isArray(parsed.events) &&
          parsed.meta
        ) {
          memoryCache = parsed;
          return { events: parsed.events, meta: parsed.meta };
        }
      }
    } catch {}
  }

  const startOfTodayUtcIso = getStartOfTodayUtc().toISOString();
  const localRefreshedAt = new Date(now).toISOString();

  // 1. PRIMARY SOURCE: Query Supabase public.economic_events & public.economic_calendar_feed_meta
  if (supabase) {
    try {
      const [eventsRes, metaRes] = await Promise.all([
        supabase
          .from('economic_events')
          .select('*')
          .gte('event_timestamp', startOfTodayUtcIso)
          .order('event_timestamp', { ascending: true }),
        supabase
          .from('economic_calendar_feed_meta')
          .select('revision, last_changed_at, updated_at')
          .limit(1)
          .maybeSingle(),
      ]);

      const { data, error } = eventsRes;
      const metaRow: any = metaRes?.data || null;

      if (!error && Array.isArray(data) && data.length > 0) {
        const existingMap = new Map((memoryCache?.events || []).map((e) => [e.id, e]));
        const normalized = data.map((row) => normalizeEvent(row, existingMap.get(String(row.id))));

        let providerLastSyncedAt: string | null =
          metaRow?.last_changed_at || metaRow?.updated_at || null;
        if (!providerLastSyncedAt) {
          let latestMs = 0;
          for (const row of data as any[]) {
            if (row?.last_synced_at) {
              const ms = Date.parse(row.last_synced_at);
              if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
            }
          }
          if (latestMs > 0) providerLastSyncedAt = new Date(latestMs).toISOString();
        }

        const meta: CalendarFeedMeta = {
          revision: metaRow?.revision !== undefined && metaRow?.revision !== null ? Number(metaRow.revision) : null,
          providerLastSyncedAt,
          localRefreshedAt,
        };

        saveToCaches(now, normalized, meta);
        return { events: normalized, meta };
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

      const existingMap = new Map((memoryCache?.events || []).map((e) => [e.id, e]));
      const normalized = rawList
        .map((r: any) => normalizeEvent(r, existingMap.get(String(r.id))))
        .filter((ev: EconomicCalendarEvent) => ev.ts >= startOfTodaySec);

      normalized.sort((a: EconomicCalendarEvent, b: EconomicCalendarEvent) => a.ts - b.ts);

      const meta: CalendarFeedMeta = {
        revision: memoryCache?.meta?.revision ?? null,
        providerLastSyncedAt: json?.last_synced_at || memoryCache?.meta?.providerLastSyncedAt || null,
        localRefreshedAt,
      };
      saveToCaches(now, normalized, meta);
      return { events: normalized, meta };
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

      const existingMap = new Map((memoryCache?.events || []).map((e) => [e.id, e]));
      const normalized = rawList
        .map((r: any) => normalizeEvent(r, existingMap.get(String(r.id))))
        .filter((ev: EconomicCalendarEvent) => ev.ts >= startOfTodaySec);

      normalized.sort((a: EconomicCalendarEvent, b: EconomicCalendarEvent) => a.ts - b.ts);

      const meta: CalendarFeedMeta = {
        revision: memoryCache?.meta?.revision ?? null,
        providerLastSyncedAt: memoryCache?.meta?.providerLastSyncedAt || null,
        localRefreshedAt,
      };
      saveToCaches(now, normalized, meta);
      return { events: normalized, meta };
    }
  } catch (publicErr) {
    console.error('Failed to fetch from public calendar fallback:', publicErr);
  }

  // 4. Stale cache fallback if available
  if (memoryCache?.events && memoryCache.events.length > 0) {
    return { events: memoryCache.events, meta: memoryCache.meta };
  }

  throw new Error(translateStatic('economicCalendar.loadError'));
}

/**
 * Fetch calendar events list (backwards-compatible helper).
 */
export async function fetchEconomicCalendar(forceRefresh = false): Promise<EconomicCalendarEvent[]> {
  const result = await fetchEconomicCalendarWithMeta(forceRefresh);
  return result.events;
}

/**
 * Realtime Subscription to Supabase `public.economic_calendar_feed_meta`.
 * Listens for `revision` changes on feed metadata instead of per-row `economic_events` churn,
 * then triggers a clean calendar refetch.
 */
export function subscribeToEconomicCalendarRealtime(
  onRevisionChanged: (meta?: CalendarFeedMeta) => void,
  onMetaUpdated?: (meta: CalendarFeedMeta) => void
): () => void {
  if (!supabase) {
    return () => {};
  }

  const channelName = `economic_calendar_feed_meta_live_${Date.now()}`;
  let pollingFallbackTimer: ReturnType<typeof setInterval> | null = null;
  let lastKnownRevision: number | null = memoryCache?.meta?.revision ?? null;

  const startLightPolling = () => {
    if (pollingFallbackTimer) return;
    pollingFallbackTimer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        onRevisionChanged();
      } catch {}
    }, 60000); // 1-minute fallback polling only when Realtime is disconnected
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
        table: 'economic_calendar_feed_meta',
      },
      (payload) => {
        const row: any = payload.new;
        if (!row) {
          onRevisionChanged();
          return;
        }

        const nextRevision =
          row.revision !== undefined && row.revision !== null ? Number(row.revision) : null;
        const providerLastSyncedAt: string | null = row.last_changed_at || row.updated_at || null;
        const nextMeta: CalendarFeedMeta = {
          revision: nextRevision,
          providerLastSyncedAt,
          localRefreshedAt: new Date().toISOString(),
        };

        if (nextRevision !== null && lastKnownRevision !== null && nextRevision === lastKnownRevision) {
          if (onMetaUpdated) onMetaUpdated(nextMeta);
          return;
        }

        if (nextRevision !== null) {
          lastKnownRevision = nextRevision;
        }

        onRevisionChanged(nextMeta);
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        stopLightPolling();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        console.warn(`[Realtime] Economic calendar feed meta status: ${status}, engaging light polling fallback.`);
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
  onUpdate: (result: CalendarFetchResult) => void,
  intervalMs = 180000
): () => void {
  const timer = setInterval(async () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    try {
      const freshResult = await fetchEconomicCalendarWithMeta(true);
      onUpdate(freshResult);
    } catch (err) {
      console.warn('Background calendar update skipped:', err);
    }
  }, intervalMs);

  return () => clearInterval(timer);
}
