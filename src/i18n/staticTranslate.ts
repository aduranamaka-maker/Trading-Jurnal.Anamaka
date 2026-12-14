import type { Language } from './LanguageContext';
import { en } from './locales/en';
import { fa } from './locales/fa';
import { ar } from './locales/ar';
import { zhCN } from './locales/zh-CN';

const STORAGE_KEY = 'tradejournal_language';
const SETTINGS_STORAGE_KEY = 'tradejournal_settings';

const dictionaries: Record<Language, Record<string, unknown>> = {
  en,
  fa,
  ar,
  'zh-CN': zhCN,
};

function isValidLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'fa' || value === 'ar' || value === 'zh-CN';
}

export function resolveDateLocale(lang: Language | string): string {
  switch (lang) {
    case 'fa':
      return 'fa-IR';
    case 'ar':
      return 'ar-EG';
    case 'zh-CN':
      return 'zh-CN';
    default:
      return 'en-US';
  }
}

export function getStoredLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isValidLanguage(saved)) return saved;

    const settingsRaw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (settingsRaw) {
      const parsed = JSON.parse(settingsRaw) as { language?: unknown };
      if (isValidLanguage(parsed?.language)) return parsed.language;
    }
  } catch {
    // ignore storage read failures
  }
  if (typeof document !== 'undefined') {
    const docLang = document.documentElement.lang;
    if (isValidLanguage(docLang)) return docLang;
  }
  return 'en';
}

function getNestedValue(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

export function translateForLanguage(
  lang: Language | string,
  keyPath: string,
  params?: Record<string, string | number>,
): string {
  const dict = (isValidLanguage(lang) ? dictionaries[lang] : undefined) || en;
  let value = getNestedValue(dict, keyPath);
  if (typeof value !== 'string') {
    value = getNestedValue(en, keyPath);
  }
  if (typeof value !== 'string') {
    return keyPath;
  }
  if (!params) return value;
  let text = value;
  for (const [k, v] of Object.entries(params)) {
    text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}

export function translateStatic(
  keyPath: string,
  params?: Record<string, string | number>,
): string {
  return translateForLanguage(getStoredLanguage(), keyPath, params);
}
