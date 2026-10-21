import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { en, TranslationKeys } from './locales/en';
import { fa } from './locales/fa';

export type Language = 'en' | 'fa';

export const LANGUAGE_STORAGE_KEY = 'tradejournal_language';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  isRTL: boolean;
  t: (keyPath: string, params?: Record<string, string | number>) => string;
}

const translations: Record<Language, TranslationKeys> = {
  en,
  fa,
};

export const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  isRTL: false,
  t: (key) => key,
});

/**
 * Resolves initial language from:
 * 1. Explicitly saved in localStorage
 * 2. User settings in localStorage
 * 3. Browser language
 * 4. Default: 'en'
 */
export function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';

  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'en' || saved === 'fa') {
      return saved;
    }

    const settingsRaw = localStorage.getItem('tradejournal_settings');
    if (settingsRaw) {
      const parsed = JSON.parse(settingsRaw);
      if (parsed?.language === 'en' || parsed?.language === 'fa') {
        return parsed.language;
      }
    }

    const browserLang = navigator.language?.toLowerCase() || '';
    if (browserLang.startsWith('fa')) {
      return 'fa';
    }
  } catch (e) {
    console.warn('Failed to resolve initial language', e);
  }

  return 'en';
}

/**
 * Applies language and direction attributes to document.documentElement
 */
export function applyLanguage(lang: Language): void {
  if (typeof document === 'undefined') return;

  const isRtl = lang === 'fa';
  document.documentElement.lang = lang;
  document.documentElement.dir = isRtl ? 'rtl' : 'ltr';

  if (isRtl) {
    document.documentElement.classList.add('rtl');
    document.documentElement.classList.remove('ltr');
  } else {
    document.documentElement.classList.add('ltr');
    document.documentElement.classList.remove('rtl');
  }

  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch (e) {
    // Ignore storage quota
  }

  window.dispatchEvent(new CustomEvent('tradejournal-language-change', { detail: { language: lang, isRTL: isRtl } }));
}

interface LanguageProviderProps {
  children: React.ReactNode;
  initialLang?: Language;
  onLanguageChange?: (lang: Language) => void;
}

export const LanguageProvider: React.FC<LanguageProviderProps> = ({
  children,
  initialLang,
  onLanguageChange,
}) => {
  const [language, setLanguageState] = useState<Language>(() => initialLang || getInitialLanguage());

  const handleSetLanguage = useCallback((newLang: Language) => {
    setLanguageState(newLang);
    applyLanguage(newLang);
    if (onLanguageChange) {
      onLanguageChange(newLang);
    }
  }, [onLanguageChange]);

  // Synchronize on mount and when language changes
  useEffect(() => {
    applyLanguage(language);
  }, [language]);

  // Translation helper function
  const t = useCallback((keyPath: string, params?: Record<string, string | number>): string => {
    const parts = keyPath.split('.');
    const currentDict = translations[language];
    const fallbackDict = translations.en;

    let value: any = currentDict;
    for (const part of parts) {
      if (value && typeof value === 'object' && part in value) {
        value = value[part];
      } else {
        value = undefined;
        break;
      }
    }

    // Fallback to English if missing in target locale
    if (value === undefined || typeof value !== 'string') {
      let fallbackVal: any = fallbackDict;
      for (const part of parts) {
        if (fallbackVal && typeof fallbackVal === 'object' && part in fallbackVal) {
          fallbackVal = fallbackVal[part];
        } else {
          fallbackVal = undefined;
          break;
        }
      }
      value = typeof fallbackVal === 'string' ? fallbackVal : keyPath;
    }

    // Parameter interpolation (e.g. {count})
    if (params && typeof value === 'string') {
      for (const [k, v] of Object.entries(params)) {
        value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }

    return typeof value === 'string' ? value : keyPath;
  }, [language]);

  const isRTL = language === 'fa';

  return (
    <LanguageContext.Provider value={{ language, setLanguage: handleSetLanguage, isRTL, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useTranslation = () => useContext(LanguageContext);
