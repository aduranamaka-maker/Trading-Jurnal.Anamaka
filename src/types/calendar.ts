/**
 * Types for Economic Calendar and Forex Market Sessions
 */

export type EventImpact = 'high' | 'medium' | 'low' | 'holiday';
export type EventStatus = 'scheduled' | 'moved' | 'tentative' | 'cancelled';

export interface EconomicCalendarEvent {
  id: string;
  ts: number; // Unix timestamp in seconds
  time: string; // ISO 8601 UTC timestamp
  currency: string; // USD, EUR, GBP, JPY, AUD, CAD, CHF, NZD, CNY
  impact: EventImpact;
  title: string;
  abbreviation?: string;
  fullTitle?: string;
  forecast: string;
  previous: string;
  actual: string;
  status: EventStatus;
  moved_from?: string;
  period?: string;
  confidence?: string;
}

export interface CalendarFeedMeta {
  revision: number | null;
  providerLastSyncedAt: string | null;
  localRefreshedAt: string;
}

export interface CalendarFetchResult {
  events: EconomicCalendarEvent[];
  meta: CalendarFeedMeta;
}

export type SupportedCalendarCurrency =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'JPY'
  | 'AUD'
  | 'CAD'
  | 'CHF'
  | 'NZD'
  | 'CNY';

export type CalendarDatePreset = 'today' | 'tomorrow' | 'this_week' | 'all' | 'custom';

export interface CalendarFilterState {
  currencies: string[]; // empty array means all currencies
  impacts: EventImpact[]; // empty array means all impacts
  datePreset: CalendarDatePreset;
  customDate?: string; // YYYY-MM-DD
  searchQuery: string;
  highImpactOnly: boolean;
}

export interface MarketSessionConfig {
  id: 'sydney' | 'tokyo' | 'london' | 'newyork';
  name: string;
  cityName: string;
  timeZone: string; // IANA timezone e.g. "Australia/Sydney"
  openHour: number; // 24h format in local session timezone
  openMinute: number;
  closeHour: number;
  closeMinute: number;
  countryCode: string;
  flag: string;
}

export interface MarketSessionState {
  config: MarketSessionConfig;
  isOpen: boolean;
  isWeekend: boolean;
  statusText: 'Open' | 'Closed' | 'Weekend';
  actionText: 'Closes in' | 'Opens in';
  formattedLocalHours: string; // e.g. "07:00 - 16:00 AEST"
  formattedUserHours: string; // converted to user's selected global timezone
  countdownFormatted: string; // "04h 18m 32s"
  remainingSeconds: number;
  progressPct: number; // 0 - 100% through the trading day
}
