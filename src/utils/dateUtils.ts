/**
 * Timezone-aware date and time formatting utilities for TradeJournal.
 * Correctly formats dates according to user preferences and handles datetime-local conversions.
 */

export function formatDateTime(
  dateInput: string | number | Date | undefined | null,
  timeZone?: string,
  locale: string = 'en-US',
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return '—';
  const d = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '—';

  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
    ...options,
  };

  try {
    return d.toLocaleString(locale, defaultOptions);
  } catch {
    try {
      const fallbackOptions = { ...defaultOptions };
      delete fallbackOptions.timeZone;
      return d.toLocaleString(locale, fallbackOptions);
    } catch {
      return d.toISOString();
    }
  }
}

export function formatDate(
  dateInput: string | number | Date | undefined | null,
  timeZone?: string,
  locale: string = 'en-US',
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return '—';
  const d = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '—';

  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(timeZone ? { timeZone } : {}),
    ...options,
  };

  try {
    return d.toLocaleDateString(locale, defaultOptions);
  } catch {
    const fallbackOptions = { ...defaultOptions };
    delete fallbackOptions.timeZone;
    return d.toLocaleDateString(locale, fallbackOptions);
  }
}

export function formatTime(
  dateInput: string | number | Date | undefined | null,
  timeZone?: string,
  locale: string = 'en-US',
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return '—';
  const d = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return '—';

  const defaultOptions: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
    ...options,
  };

  try {
    return d.toLocaleTimeString(locale, defaultOptions);
  } catch {
    const fallbackOptions = { ...defaultOptions };
    delete fallbackOptions.timeZone;
    return d.toLocaleTimeString(locale, fallbackOptions);
  }
}

/**
 * Converts ISO/Date to datetime-local input string YYYY-MM-DDTHH:mm safely without offset drift.
 */
export function toDateTimeLocalString(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '';
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => n.toString().padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * Safely parses datetime-local input string to valid ISO string
 */
export function fromDateTimeLocalString(localStr?: string | null): string {
  if (!localStr) return new Date().toISOString();
  const d = new Date(localStr);
  if (isNaN(d.getTime())) return new Date().toISOString();
  return d.toISOString();
}
