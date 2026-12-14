/**
 * Comprehensive Timezone Utility for TradeJournal
 * Supports both named IANA timezones (with automatic daylight-saving adjustment)
 * and fixed UTC offsets (e.g. UTC+3:30, UTC+0, UTC-5).
 */

export type TimezoneLabelKey =
  | 'ny'
  | 'london'
  | 'tokyo'
  | 'sydney'
  | 'frankfurt'
  | 'singapore'
  | 'dubai'
  | 'tehran'
  | 'utc'
  | 'utcPlus0'
  | 'utcPlus1'
  | 'utcPlus2'
  | 'utcPlus3'
  | 'utcPlus330'
  | 'utcPlus4'
  | 'utcPlus5'
  | 'utcPlus530'
  | 'utcPlus8'
  | 'utcPlus9'
  | 'utcMinus4'
  | 'utcMinus5'
  | 'utcMinus8'
  | 'chicago'
  | 'denver'
  | 'la'
  | 'istanbul'
  | 'kolkata'
  | 'auckland';

export interface TimezoneOption {
  id: string;
  labelKey?: TimezoneLabelKey;
  label: string;
  offsetLabel: string;
  isIana: boolean;
  category: 'financial' | 'fixed' | 'regional';
}

export const TIMEZONE_OPTIONS: TimezoneOption[] = [
  // Major Financial Centers (Auto-DST)
  { id: 'America/New_York', labelKey: 'ny', label: 'New York (Wall Street, EST/EDT)', offsetLabel: 'UTC-5 / -4', isIana: true, category: 'financial' },
  { id: 'Europe/London', labelKey: 'london', label: 'London (City, GMT/BST)', offsetLabel: 'UTC+0 / +1', isIana: true, category: 'financial' },
  { id: 'Asia/Tokyo', labelKey: 'tokyo', label: 'Tokyo (JST)', offsetLabel: 'UTC+9', isIana: true, category: 'financial' },
  { id: 'Australia/Sydney', labelKey: 'sydney', label: 'Sydney (AEST/AEDT)', offsetLabel: 'UTC+10 / +11', isIana: true, category: 'financial' },
  { id: 'Europe/Frankfurt', labelKey: 'frankfurt', label: 'Frankfurt / Paris (CET/CEST)', offsetLabel: 'UTC+1 / +2', isIana: true, category: 'financial' },
  { id: 'Asia/Singapore', labelKey: 'singapore', label: 'Singapore / Hong Kong (SGT/HKT)', offsetLabel: 'UTC+8', isIana: true, category: 'financial' },
  { id: 'Asia/Dubai', labelKey: 'dubai', label: 'Dubai (GST)', offsetLabel: 'UTC+4', isIana: true, category: 'financial' },
  { id: 'Asia/Tehran', labelKey: 'tehran', label: 'Tehran (IRST)', offsetLabel: 'UTC+3:30', isIana: true, category: 'financial' },

  // Fixed UTC Offsets (as requested in spec)
  { id: 'UTC', labelKey: 'utc', label: 'UTC (Coordinated Universal Time)', offsetLabel: 'UTC+0', isIana: true, category: 'fixed' },
  { id: 'UTC+0', labelKey: 'utcPlus0', label: 'UTC+0', offsetLabel: 'UTC+0', isIana: false, category: 'fixed' },
  { id: 'UTC+1', labelKey: 'utcPlus1', label: 'UTC+1', offsetLabel: 'UTC+1', isIana: false, category: 'fixed' },
  { id: 'UTC+2', labelKey: 'utcPlus2', label: 'UTC+2', offsetLabel: 'UTC+2', isIana: false, category: 'fixed' },
  { id: 'UTC+3', labelKey: 'utcPlus3', label: 'UTC+3', offsetLabel: 'UTC+3', isIana: false, category: 'fixed' },
  { id: 'UTC+3:30', labelKey: 'utcPlus330', label: 'UTC+3:30 (Iran Standard Time)', offsetLabel: 'UTC+3:30', isIana: false, category: 'fixed' },
  { id: 'UTC+4', labelKey: 'utcPlus4', label: 'UTC+4 (Gulf Standard Time)', offsetLabel: 'UTC+4', isIana: false, category: 'fixed' },
  { id: 'UTC+5', labelKey: 'utcPlus5', label: 'UTC+5 (Pakistan Standard Time)', offsetLabel: 'UTC+5', isIana: false, category: 'fixed' },
  { id: 'UTC+5:30', labelKey: 'utcPlus530', label: 'UTC+5:30 (India Standard Time)', offsetLabel: 'UTC+5:30', isIana: false, category: 'fixed' },
  { id: 'UTC+8', labelKey: 'utcPlus8', label: 'UTC+8 (China / Singapore Standard Time)', offsetLabel: 'UTC+8', isIana: false, category: 'fixed' },
  { id: 'UTC+9', labelKey: 'utcPlus9', label: 'UTC+9 (Japan Standard Time)', offsetLabel: 'UTC+9', isIana: false, category: 'fixed' },
  { id: 'UTC-4', labelKey: 'utcMinus4', label: 'UTC-4 (Atlantic / US Eastern Summer)', offsetLabel: 'UTC-4', isIana: false, category: 'fixed' },
  { id: 'UTC-5', labelKey: 'utcMinus5', label: 'UTC-5 (US Eastern Standard)', offsetLabel: 'UTC-5', isIana: false, category: 'fixed' },
  { id: 'UTC-8', labelKey: 'utcMinus8', label: 'UTC-8 (US Pacific Standard)', offsetLabel: 'UTC-8', isIana: false, category: 'fixed' },

  // Regional Named Timezones
  { id: 'America/Chicago', labelKey: 'chicago', label: 'Chicago / Central Time', offsetLabel: 'UTC-6 / -5', isIana: true, category: 'regional' },
  { id: 'America/Denver', labelKey: 'denver', label: 'Denver / Mountain Time', offsetLabel: 'UTC-7 / -6', isIana: true, category: 'regional' },
  { id: 'America/Los_Angeles', labelKey: 'la', label: 'Los Angeles / Pacific Time', offsetLabel: 'UTC-8 / -7', isIana: true, category: 'regional' },
  { id: 'Europe/Istanbul', labelKey: 'istanbul', label: 'Istanbul / Turkey Time', offsetLabel: 'UTC+3', isIana: true, category: 'regional' },
  { id: 'Asia/Kolkata', labelKey: 'kolkata', label: 'Mumbai / India Time', offsetLabel: 'UTC+5:30', isIana: true, category: 'regional' },
  { id: 'Pacific/Auckland', labelKey: 'auckland', label: 'Auckland / New Zealand Time', offsetLabel: 'UTC+12 / +13', isIana: true, category: 'regional' },
];

/**
 * Parses fixed UTC offset string into minutes (e.g. "UTC+3:30" -> 210, "UTC-5" -> -300)
 * Returns null if not a fixed offset string.
 */
export function parseTimezoneOffsetMinutes(tz: string): number | null {
  if (!tz) return null;
  const trimmed = tz.trim();
  const match = trimmed.match(/^(?:UTC|GMT)?\s*([+-])(\d{1,2})(?::(\d{2}))?$/i);
  if (match) {
    const sign = match[1] === '-' ? -1 : 1;
    const hours = parseInt(match[2], 10);
    const minutes = match[3] ? parseInt(match[3], 10) : 0;
    return sign * (hours * 60 + minutes);
  }
  return null;
}

/**
 * Robust date/time formatter supporting both named IANA zones and fixed offsets.
 */
export function formatWithTimezone(
  dateInput: string | number | Date | null | undefined,
  timeZone: string = 'UTC',
  options: Intl.DateTimeFormatOptions = {},
  locale: string = 'en-US'
): string {
  if (!dateInput) return '—';
  const d = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '—';

  const fixedOffset = parseTimezoneOffsetMinutes(timeZone);
  if (fixedOffset !== null) {
    // Shift date by fixed offset minutes and format as UTC
    const shifted = new Date(d.getTime() + fixedOffset * 60000);
    try {
      return shifted.toLocaleString(locale, {
        ...options,
        timeZone: 'UTC',
      });
    } catch {
      return shifted.toUTCString();
    }
  }

  // Named IANA zone
  try {
    return d.toLocaleString(locale, {
      ...options,
      timeZone: timeZone || 'UTC',
    });
  } catch {
    try {
      // Fallback: try default without timezone if invalid IANA name
      return d.toLocaleString(locale, options);
    } catch {
      return d.toISOString();
    }
  }
}

/**
 * Formats time in HH:mm 24-hour format in the specified timezone
 */
export function formatTime24(
  dateInput: string | number | Date | null | undefined,
  timeZone: string = 'UTC'
): string {
  return formatWithTimezone(dateInput, timeZone, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * Returns YYYY-MM-DD date string representing the date of `dateInput` in the given `timeZone`.
 */
export function getDateStringInTimezone(
  dateInput: string | number | Date,
  timeZone: string = 'UTC'
): string {
  const d = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '';

  const fixedOffset = parseTimezoneOffsetMinutes(timeZone);
  const targetDate = fixedOffset !== null ? new Date(d.getTime() + fixedOffset * 60000) : d;
  const tzToUse = fixedOffset !== null ? 'UTC' : timeZone;

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tzToUse,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(targetDate);

    let year = '';
    let month = '';
    let day = '';
    for (const part of parts) {
      if (part.type === 'year') year = part.value;
      if (part.type === 'month') month = part.value;
      if (part.type === 'day') day = part.value;
    }
    return `${year}-${month}-${day}`;
  } catch {
    return targetDate.toISOString().slice(0, 10);
  }
}

/**
 * Day name in active language / timezone (e.g. "Monday, Nov 9" or "دوشنبه، ۹ نوامبر")
 */
export function formatDayHeader(
  dateStr: string, // YYYY-MM-DD
  timeZone: string = 'UTC',
  locale: string = 'en-US'
): string {
  // Use noon to avoid any midnight boundary shifts
  const d = new Date(`${dateStr}T12:00:00Z`);
  return formatWithTimezone(
    d,
    timeZone,
    {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    },
    locale
  );
}

/**
 * Checks if an event ISO timestamp falls on Today in user's timezone
 */
export function isTodayInTimezone(isoString: string, userTimezone: string = 'UTC'): boolean {
  const eventDateStr = getDateStringInTimezone(isoString, userTimezone);
  const todayStr = getDateStringInTimezone(new Date(), userTimezone);
  return eventDateStr === todayStr;
}

/**
 * Checks if an event ISO timestamp falls on Tomorrow in user's timezone
 */
export function isTomorrowInTimezone(isoString: string, userTimezone: string = 'UTC'): boolean {
  const eventDateStr = getDateStringInTimezone(isoString, userTimezone);
  const tomorrow = new Date(Date.now() + 86400000);
  const tomorrowStr = getDateStringInTimezone(tomorrow, userTimezone);
  return eventDateStr === tomorrowStr;
}

/**
 * Checks if an event ISO timestamp falls within This Week (Monday to Sunday) in user's timezone
 */
export function isThisWeekInTimezone(isoString: string, userTimezone: string = 'UTC'): boolean {
  const eventDateStr = getDateStringInTimezone(isoString, userTimezone);
  const now = new Date();
  const todayStr = getDateStringInTimezone(now, userTimezone);

  // Compute Monday of current week
  const fixedOffset = parseTimezoneOffsetMinutes(userTimezone);
  const targetDate = fixedOffset !== null ? new Date(now.getTime() + fixedOffset * 60000) : now;
  const dayOfWeek = targetDate.getUTCDay(); // 0 = Sun, 1 = Mon ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(targetDate.getTime() + diffToMonday * 86400000);
  const sunday = new Date(monday.getTime() + 6 * 86400000);

  const mondayStr = getDateStringInTimezone(monday, 'UTC');
  const sundayStr = getDateStringInTimezone(sunday, 'UTC');

  return eventDateStr >= mondayStr && eventDateStr <= sundayStr;
}
