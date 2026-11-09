/**
 * Economic Calendar Service
 * Consumes normalized calendar data from backend proxy /api/calendar,
 * with resilient fallback to cached storage and public endpoint.
 */

import { EconomicCalendarEvent, EventImpact, EventStatus } from '../types/calendar';

const BACKEND_PROXY_URL = '/api/calendar';
const PUBLIC_FALLBACK_URL =
  'https://showmytrades.com/api/public/calendar/v1?currency=USD%2CEUR%2CGBP%2CJPY%2CAUD%2CCAD%2CCHF%2CNZD%2CCNY&impact=high%2Cmedium%2Clow&days=7';

const SESSION_STORAGE_KEY = 'tradejournal_economic_calendar_cache';

let memoryCache: {
  timestamp: number;
  events: EconomicCalendarEvent[];
} | null = null;

const CACHE_LIFETIME_MS = 3 * 60 * 1000; // 3 minutes

export function normalizeEvent(raw: any): EconomicCalendarEvent {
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

  return {
    id: String(raw.id || `${raw.currency}-${raw.title}-${raw.time || raw.ts}`),
    ts: typeof raw.ts === 'number' ? raw.ts : Math.floor(new Date(raw.time || Date.now()).getTime() / 1000),
    time: typeof raw.time === 'string' ? raw.time : new Date((raw.ts || 0) * 1000).toISOString(),
    currency: String(raw.currency || 'USD').toUpperCase(),
    impact,
    title: String(raw.title || 'Economic Event').trim(),
    forecast: raw.forecast !== undefined && raw.forecast !== null ? String(raw.forecast) : '',
    previous: raw.previous !== undefined && raw.previous !== null ? String(raw.previous) : '',
    actual: raw.actual !== undefined && raw.actual !== null ? String(raw.actual) : '',
    status,
    moved_from: raw.moved_from ? String(raw.moved_from) : undefined,
    period: raw.period ? String(raw.period) : undefined,
    confidence: raw.confidence ? String(raw.confidence) : undefined,
  };
}

export async function fetchEconomicCalendar(forceRefresh = false): Promise<EconomicCalendarEvent[]> {
  const now = Date.now();

  // Return memory cache if still fresh and not forcing refresh
  if (!forceRefresh && memoryCache && now - memoryCache.timestamp < CACHE_LIFETIME_MS) {
    return memoryCache.events;
  }

  // Check sessionStorage cache if memory cache is cold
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

  // 1. Try our own backend proxy endpoint first (/api/calendar)
  try {
    const url = forceRefresh ? `${BACKEND_PROXY_URL}?refresh=true` : BACKEND_PROXY_URL;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (res.ok) {
      const json = await res.json();
      const rawList = Array.isArray(json) ? json : json.events || json.data || [];
      const normalized = rawList.map(normalizeEvent);

      // Sort chronologically by timestamp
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
    console.warn('Backend proxy /api/calendar unavailable, trying fallback:', backendErr);
  }

  // 2. Resilient fallback: direct fetch from public endpoint if backend proxy was unavailable
  try {
    const res = await fetch(PUBLIC_FALLBACK_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const json = await res.json();
      const rawList = Array.isArray(json) ? json : json.events || json.data || [];
      const normalized = rawList.map(normalizeEvent);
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

  // 3. If network failed completely, return stale cached events if present
  if (memoryCache?.events && memoryCache.events.length > 0) {
    return memoryCache.events;
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.events) && parsed.events.length > 0) {
          return parsed.events;
        }
      }
    } catch {}
  }

  throw new Error('Unable to retrieve economic calendar data. Check network connection.');
}

/**
 * Subscribes to calendar updates at a specified interval (default 3 minutes).
 * Only fires callback when tab is active and visible.
 */
export function subscribeToCalendarUpdates(
  onUpdate: (events: EconomicCalendarEvent[]) => void,
  intervalMs = 180000
): () => void {
  const timer = setInterval(async () => {
    // Only poll when tab is visible to conserve client CPU and network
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
