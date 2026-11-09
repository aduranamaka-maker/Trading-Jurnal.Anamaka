import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { TIMEZONE_OPTIONS, TimezoneOption, formatWithTimezone } from '../utils/timezoneUtils';
import { useTranslation } from '../i18n';

interface TimezoneContextValue {
  timeZone: string;
  setTimeZone: (tz: string) => Promise<void>;
  currentOption: TimezoneOption;
  formatDateTime: (dateInput: string | number | Date | null | undefined, options?: Intl.DateTimeFormatOptions) => string;
  formatDate: (dateInput: string | number | Date | null | undefined, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (dateInput: string | number | Date | null | undefined, options?: Intl.DateTimeFormatOptions) => string;
}

const TimezoneContext = createContext<TimezoneContextValue | null>(null);

const STORAGE_KEY = 'tradejournal_timezone';

interface TimezoneProviderProps {
  children: React.ReactNode;
  initialTimezone?: string;
  onUpdateTimezone?: (newTimezone: string) => Promise<void> | void;
}

export const TimezoneProvider: React.FC<TimezoneProviderProps> = ({
  children,
  initialTimezone,
  onUpdateTimezone,
}) => {
  const { language } = useTranslation();

  const [timeZone, setTimeZoneState] = useState<string>(() => {
    if (initialTimezone) return initialTimezone;
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return saved;
    }
    return 'America/New_York';
  });

  // Synchronize when initialTimezone prop changes from server settings load
  useEffect(() => {
    if (initialTimezone && initialTimezone !== timeZone) {
      setTimeZoneState(initialTimezone);
    }
  }, [initialTimezone]);

  const currentOption = useMemo<TimezoneOption>(() => {
    const found = TIMEZONE_OPTIONS.find((opt) => opt.id === timeZone);
    if (found) return found;
    return {
      id: timeZone,
      label: timeZone,
      offsetLabel: timeZone,
      isIana: !timeZone.startsWith('UTC'),
      category: 'regional',
    };
  }, [timeZone]);

  const setTimeZone = useCallback(async (newTz: string) => {
    setTimeZoneState(newTz);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.setItem(STORAGE_KEY, newTz);
      } catch {}
    }
    if (onUpdateTimezone) {
      try {
        await onUpdateTimezone(newTz);
      } catch (err) {
        console.error('Failed to persist timezone update:', err);
      }
    }
  }, [onUpdateTimezone]);

  const formatDateTime = useCallback((
    dateInput: string | number | Date | null | undefined,
    options?: Intl.DateTimeFormatOptions
  ) => {
    return formatWithTimezone(
      dateInput,
      timeZone,
      {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        ...options,
      },
      language === 'fa' ? 'fa-IR' : language === 'ar' ? 'ar-SA' : 'en-US'
    );
  }, [timeZone, language]);

  const formatDate = useCallback((
    dateInput: string | number | Date | null | undefined,
    options?: Intl.DateTimeFormatOptions
  ) => {
    return formatWithTimezone(
      dateInput,
      timeZone,
      {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        ...options,
      },
      language === 'fa' ? 'fa-IR' : language === 'ar' ? 'ar-SA' : 'en-US'
    );
  }, [timeZone, language]);

  const formatTime = useCallback((
    dateInput: string | number | Date | null | undefined,
    options?: Intl.DateTimeFormatOptions
  ) => {
    return formatWithTimezone(
      dateInput,
      timeZone,
      {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        ...options,
      },
      language === 'fa' ? 'fa-IR' : language === 'ar' ? 'ar-SA' : 'en-US'
    );
  }, [timeZone, language]);

  const value = useMemo(() => ({
    timeZone,
    setTimeZone,
    currentOption,
    formatDateTime,
    formatDate,
    formatTime,
  }), [timeZone, setTimeZone, currentOption, formatDateTime, formatDate, formatTime]);

  return (
    <TimezoneContext.Provider value={value}>
      {children}
    </TimezoneContext.Provider>
  );
};

export function useTimezone(): TimezoneContextValue {
  const context = useContext(TimezoneContext);
  if (!context) {
    throw new Error('useTimezone must be used within a TimezoneProvider');
  }
  return context;
}
