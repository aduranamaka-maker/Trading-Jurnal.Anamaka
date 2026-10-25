import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  Sun,
  Moon,
  Database,
  Unplug,
  User,
  Plus,
  Globe,
  Check,
  ChevronDown,
} from 'lucide-react';
import { Journal, UserSettings } from '../../types';
import { NavPage } from './Sidebar';
import { useTranslation, SUPPORTED_LANGUAGES, Language } from '../../i18n';

interface HeaderProps {
  currentPage: NavPage;
  journals: Journal[];
  selectedJournalId: string;
  onSelectJournal: (id: string) => void;
  onOpenNewTrade: () => void;
  onToggleMobileMenu: () => void;
  settings: UserSettings;
  onToggleTheme: () => void;
  currentUser?: any | null;
  isCloudConfigured?: boolean;
  onOpenAuthModal?: () => void;
  onSignOut?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentPage,
  journals,
  selectedJournalId,
  onSelectJournal,
  onOpenNewTrade,
  onToggleMobileMenu,
  settings,
  onToggleTheme,
  currentUser,
  isCloudConfigured = false,
  onOpenAuthModal,
  onSignOut,
}) => {
  const { t, language, setLanguage, isRTL } = useTranslation();
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const title = t(`pages.${currentPage}.title`);
  const subtitle = t(`pages.${currentPage}.subtitle`);

  const currentLangInfo = SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  // Close language menu on outside click or escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setIsLangMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsLangMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-800 bg-[#0B0F17]/90 px-4 md:px-8 backdrop-blur-md">
      {/* Left / Start: Mobile hamburger & Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onToggleMobileMenu}
          aria-label="Open menu"
          className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 lg:hidden shrink-0 cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 truncate">
          <h1 className="text-base md:text-lg font-bold text-slate-100 tracking-tight truncate">
            {title}
          </h1>
          <p className="hidden md:block text-xs text-slate-400 truncate">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Right / End: Status Indicators + Language + Theme + Quick Actions */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">
        {/* MT5 Status Indicator */}
        <div
          title="MetaTrader 5 terminal connector is not connected in this prototype stage."
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 text-[11px] text-slate-400"
        >
          <Unplug className="h-3.5 w-3.5 text-amber-500" />
          <span className="font-medium text-slate-300">{t('header.mt5Status')}</span>
          <span className="text-amber-400 font-mono text-[10px]">{t('header.notConnected')}</span>
        </div>

        {/* Cloud Persistence / Demo Indicator */}
        {currentUser ? (
          <div
            title={`Connected to Supabase PostgreSQL as ${currentUser.email}`}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-400"
          >
            <Database className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono hidden sm:inline">{t('header.cloudSynced')}</span>
            <span className="font-mono sm:hidden">Cloud</span>
          </div>
        ) : (
          <button
            onClick={onOpenAuthModal}
            title={
              isCloudConfigured
                ? 'Click to sign in to your Supabase cloud account'
                : 'Running in local prototype mode with browser storage. Click to view cloud configuration.'
            }
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 hover:border-slate-700 text-[11px] text-slate-400 transition-colors cursor-pointer"
          >
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-cyan-300 font-mono">{t('header.demoMode')}</span>
            {isCloudConfigured && (
              <span className="text-[10px] text-emerald-400 font-medium underline ms-1">
                ({t('header.signIn')})
              </span>
            )}
          </button>
        )}

        {/* Active Journal Filter Selector */}
        <div className="hidden md:flex items-center gap-2">
          <select
            value={selectedJournalId}
            onChange={(e) => onSelectJournal(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
          >
            <option value="all">{t('header.allJournals')} ({journals.length})</option>
            {journals.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </div>

        {/* Quick Log Trade Button */}
        <button
          onClick={onOpenNewTrade}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-xs cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t('header.logTrade')}</span>
        </button>

        {/* 5-Language Dropdown Selector */}
        <div className="relative" ref={langMenuRef}>
          <button
            onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
            title={t('header.language')}
            aria-label={t('header.language')}
            aria-expanded={isLangMenuOpen}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span className="text-xs">{currentLangInfo.flag}</span>
            <span className="font-semibold text-[11px] font-mono hidden sm:inline">
              {currentLangInfo.shortCode}
            </span>
            <ChevronDown className={`h-3 w-3 text-slate-400 transition-transform duration-150 ${isLangMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          {isLangMenuOpen && (
            <div
              className={`absolute top-full mt-1.5 z-50 w-48 rounded-xl border border-slate-800 bg-[#0F172A] p-1.5 shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 ${
                isRTL ? 'left-0' : 'right-0'
              }`}
            >
              <div className="px-2 py-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase border-b border-slate-800/80 mb-1">
                {t('header.language')}
              </div>
              <div className="space-y-0.5">
                {SUPPORTED_LANGUAGES.map((langItem) => {
                  const isSelected = language === langItem.code;
                  return (
                    <button
                      key={langItem.code}
                      onClick={() => {
                        setLanguage(langItem.code);
                        setIsLangMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/15 text-emerald-300 font-semibold'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm">{langItem.flag}</span>
                        <div className="flex flex-col text-start">
                          <span className="leading-tight">{langItem.nativeName}</span>
                          <span className="text-[10px] text-slate-500 leading-tight">
                            {langItem.code.toUpperCase()} {langItem.isRtl ? '• RTL' : ''}
                          </span>
                        </div>
                      </div>
                      {isSelected && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          onClick={onToggleTheme}
          title={settings.theme === 'dark' ? t('header.switchToLight') : t('header.switchToDark')}
          aria-label={settings.theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors border border-slate-800 hover:border-slate-700 cursor-pointer"
        >
          {settings.theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {/* User profile avatar badge or Sign In / Out */}
        <div className="flex items-center gap-2 ltr:pl-1 ltr:border-l rtl:pr-1 rtl:border-r border-slate-800">
          <button
            onClick={currentUser ? onSignOut : onOpenAuthModal}
            title={currentUser ? `Signed in as ${currentUser.email}. Click to Sign Out.` : t('header.cloudLogin')}
            aria-label={currentUser ? 'Sign out' : 'Sign in to cloud'}
            className="flex items-center gap-2 text-start group cursor-pointer"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-slate-300 font-mono text-xs border border-slate-700 group-hover:border-emerald-500 transition-colors">
              {settings.traderName ? settings.traderName.charAt(0) : <User className="h-3.5 w-3.5" />}
            </div>
            <div className="hidden xl:flex flex-col text-[11px]">
              <span className="font-medium text-slate-200 truncate max-w-[100px]">
                {currentUser?.email?.split('@')[0] || settings.traderName.split(' ')[0]}
              </span>
              <span className="text-[10px] text-slate-500 group-hover:text-emerald-400 transition-colors">
                {currentUser ? t('header.signOut') : t('header.cloudLogin')}
              </span>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
