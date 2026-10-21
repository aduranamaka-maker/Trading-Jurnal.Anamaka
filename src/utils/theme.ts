/**
 * Theme Management Utility for TradeJournal
 * Supports 'dark' (Refined Dark - default) and 'light' (Clean Light) themes.
 * Handles DOM synchronization, localStorage persistence, and system preference detection.
 */

export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'tradejournal_theme';

/**
 * Resolves the initial theme based on:
 * 1. Explicitly stored theme in localStorage
 * 2. Theme inside stored user settings
 * 3. Operating system preference
 * 4. Default: 'dark'
 */
export function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';

  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }

    const settingsRaw = localStorage.getItem('tradejournal_settings');
    if (settingsRaw) {
      const parsed = JSON.parse(settingsRaw);
      if (parsed?.theme === 'light' || parsed?.theme === 'dark') {
        return parsed.theme;
      }
    }

    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
  } catch (e) {
    console.warn('Failed to resolve initial theme from storage', e);
  }

  return 'dark';
}

/**
 * Applies the theme to document.documentElement and persists it.
 */
export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(theme);
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch (e) {
    // Ignore storage quota issues in strict environments
  }

  // Dispatch custom event for non-React canvas listeners or chart instances
  window.dispatchEvent(new CustomEvent('tradejournal-theme-change', { detail: { theme } }));
}

/**
 * Returns true if the current active theme is dark
 */
export function isDarkTheme(): boolean {
  if (typeof document === 'undefined') return true;
  return document.documentElement.classList.contains('dark') ||
    (!document.documentElement.classList.contains('light') && getInitialTheme() === 'dark');
}
