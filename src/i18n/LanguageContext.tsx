import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { en, TranslationKeys } from './locales/en';
import { fa } from './locales/fa';
import { zhCN } from './locales/zh-CN';
import { fr } from './locales/fr';
import { ar } from './locales/ar';

export type Language = 'en' | 'fa' | 'zh-CN' | 'fr' | 'ar';

export const LANGUAGE_STORAGE_KEY = 'tradejournal_language';

export interface LanguageInfo {
  code: Language;
  label: string;
  nativeName: string;
  shortCode: string;
  flag: string;
  isRtl: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageInfo[] = [
  {
    code: 'en',
    label: 'English (US)',
    nativeName: 'English',
    shortCode: 'EN',
    flag: '🇺🇸',
    isRtl: false,
  },
  {
    code: 'fa',
    label: 'فارسی (Persian)',
    nativeName: 'فارسی',
    shortCode: 'FA',
    flag: '🇮🇷',
    isRtl: true,
  },
  {
    code: 'zh-CN',
    label: '简体中文 (Chinese)',
    nativeName: '简体中文',
    shortCode: 'ZH',
    flag: '🇨🇳',
    isRtl: false,
  },
  {
    code: 'fr',
    label: 'Français (French)',
    nativeName: 'Français',
    shortCode: 'FR',
    flag: '🇫🇷',
    isRtl: false,
  },
  {
    code: 'ar',
    label: 'العربية (Arabic)',
    nativeName: 'العربية',
    shortCode: 'AR',
    flag: '🇸🇦',
    isRtl: true,
  },
];

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  isRTL: boolean;
  isRtl: boolean;
  languages: LanguageInfo[];
  t: (keyPath: string, params?: Record<string, string | number>) => string;
}

const translations: Record<Language, TranslationKeys> = {
  en,
  fa,
  'zh-CN': zhCN,
  fr,
  ar,
};

export const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  isRTL: false,
  isRtl: false,
  languages: SUPPORTED_LANGUAGES,
  t: (key) => key,
});

/**
 * Checks if a language code has Right-To-Left directionality
 */
export function isRtlLanguage(lang: Language): boolean {
  return lang === 'fa' || lang === 'ar';
}

/**
 * Resolves initial language from:
 * 1. Explicitly saved in localStorage
 * 2. User settings in localStorage
 * 3. Browser language
 * 4. Default: 'en'
 */
export function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'en';

  const validLangs: Language[] = ['en', 'fa', 'zh-CN', 'fr', 'ar'];

  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY) as Language;
    if (saved && validLangs.includes(saved)) {
      return saved;
    }

    const settingsRaw = localStorage.getItem('tradejournal_settings');
    if (settingsRaw) {
      const parsed = JSON.parse(settingsRaw);
      if (parsed?.language && validLangs.includes(parsed.language)) {
        return parsed.language;
      }
    }

    const browserLang = navigator.language?.toLowerCase() || '';
    if (browserLang.startsWith('fa')) return 'fa';
    if (browserLang.startsWith('ar')) return 'ar';
    if (browserLang.startsWith('zh')) return 'zh-CN';
    if (browserLang.startsWith('fr')) return 'fr';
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

  const isRtl = isRtlLanguage(lang);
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

  window.dispatchEvent(
    new CustomEvent('tradejournal-language-change', {
      detail: { language: lang, isRTL: isRtl },
    })
  );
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

  const handleSetLanguage = useCallback(
    (newLang: Language) => {
      setLanguageState(newLang);
      applyLanguage(newLang);
      if (onLanguageChange) {
        onLanguageChange(newLang);
      }
    },
    [onLanguageChange]
  );

  // Synchronize on mount and when language changes
  useEffect(() => {
    applyLanguage(language);
  }, [language]);

  // Translation helper function with nested key resolution and fallback
  const t = useCallback(
    (keyPath: string, params?: Record<string, string | number>): string => {
      const parts = keyPath.split('.');
      const currentDict = translations[language] || translations.en;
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

      // Parameter interpolation (e.g. {current}, {total}, {count})
      if (params && typeof value === 'string') {
        for (const [k, v] of Object.entries(params)) {
          value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }

      return typeof value === 'string' ? value : keyPath;
    },
    [language]
  );

  const isRTL = isRtlLanguage(language);

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage: handleSetLanguage,
        isRTL,
        isRtl: isRTL,
        languages: SUPPORTED_LANGUAGES,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useTranslation = () => useContext(LanguageContext);
