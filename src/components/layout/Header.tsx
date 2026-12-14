import React, { useState, useRef, useEffect } from 'react';
import {
  TrendingUp,
  Sun,
  Moon,
  User,
  Plus,
  Globe,
  Check,
  ChevronDown,
} from 'lucide-react';
import { Journal, UserSettings } from '../../types';
import { NavPage } from './Sidebar';
import { MainSection } from './BottomNav';
import { useTranslation, SUPPORTED_LANGUAGES, Language } from '../../i18n';

interface HeaderProps {
  currentPage: NavPage;
  mainSection?: MainSection;
  journals: Journal[];
  selectedJournalId: string;
  onSelectJournal: (id: string) => void;
  onOpenNewTrade: () => void;
  onToggleMobileMenu?: () => void;
  settings: UserSettings;
  onToggleTheme: () => void;
  currentUser?: any | null;
  isCloudConfigured?: boolean;
  onOpenAuthModal?: () => void;
  onSignOut?: () => void;
  onNavigateToProfile?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentPage,
  mainSection = 'journal',
  journals,
  selectedJournalId,
  onSelectJournal,
  onOpenNewTrade,
  settings,
  onToggleTheme,
  currentUser,
  isCloudConfigured = false,
  onOpenAuthModal,
  onSignOut,
  onNavigateToProfile,
}) => {
  const { t, language, setLanguage, isRTL } = useTranslation();
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  // Compute title based on section and subpage
  let title = t(`pages.${currentPage}.title`);
  let subtitle = t(`pages.${currentPage}.subtitle`);

  if (mainSection !== 'journal' && mainSection !== 'settings') {
    title = t(`placeholder.${mainSection}Title`);
    subtitle = t(`placeholder.${mainSection}Desc`);
  }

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
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-[#252833] bg-[#111217]/95 px-4 md:px-8 backdrop-blur-md">
      {/* Left / Start: Brand Logo & Page Title */}
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EF233C] text-white shadow-[0_2px_10px_rgba(239,35,60,0.35)]">
            <TrendingUp className="h-4.5 w-4.5 stroke-[2.25]" />
          </div>
          <span className="hidden sm:inline font-bold text-base tracking-tight text-[#DFE5EB] font-sans">
            {t('app.name')}
          </span>
        </div>

        <div className="h-5 w-px bg-[#252833] hidden sm:block shrink-0" />

        <div className="min-w-0 truncate">
          <h1 className="text-sm sm:text-base md:text-lg font-bold text-[#DFE5EB] tracking-tight truncate">
            {title}
          </h1>
          <p className="hidden md:block text-[11px] text-[#98A1AD] truncate">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Right / End: Language + Theme + Quick Actions */}
      <div className="flex items-center gap-2 sm:gap-3 md:gap-4 shrink-0">

        {/* Quick Log Trade Button */}
        <button
          onClick={onOpenNewTrade}
          className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-all shadow-[0_2px_10px_rgba(239,35,60,0.3)] whitespace-nowrap shrink-0 cursor-pointer"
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
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[#C8D0DA] hover:text-[#111217] dark:hover:text-white rounded-lg bg-[#181A21] hover:bg-[#20232C] border border-[#252833] hover:border-[#343847] transition-colors cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-[#EF233C] shrink-0" />
            <span className="text-xs">{currentLangInfo.flag}</span>
            <span className="font-semibold text-[11px] font-mono hidden sm:inline">
              {currentLangInfo.shortCode}
            </span>
            <ChevronDown className={`h-3 w-3 text-[#98A1AD] transition-transform duration-150 ${isLangMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          {isLangMenuOpen && (
            <div
              className={`absolute top-full mt-1.5 z-50 w-48 rounded-xl border border-[#252833] bg-[#181A21] p-1.5 shadow-2xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 ${
                isRTL ? 'left-0' : 'right-0'
              }`}
            >
              <div className="px-2 py-1 text-[10px] font-semibold tracking-wider text-[#6C7482] uppercase border-b border-[#252833] mb-1">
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
                          ? 'bg-[#EF233C]/12 text-[#EF233C] font-semibold'
                          : 'text-[#C8D0DA] hover:bg-[#20232C] hover:text-[#DFE5EB]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm">{langItem.flag}</span>
                        <div className="flex flex-col text-start">
                          <span className="leading-tight">{langItem.nativeName}</span>
                          <span className="text-[10px] text-[#6C7482] leading-tight">
                            {langItem.code.toUpperCase()} {langItem.isRtl ? '• RTL' : ''}
                          </span>
                        </div>
                      </div>
                      {isSelected && <Check className="h-3.5 w-3.5 text-[#EF233C] shrink-0" />}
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
          aria-label={settings.theme === 'dark' ? t('header.switchToLight') : t('header.switchToDark')}
          className="p-1.5 text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg bg-[#181A21] hover:bg-[#20232C] transition-colors border border-[#252833] hover:border-[#343847] cursor-pointer"
        >
          {settings.theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {/* User profile avatar badge -> Navigates to Settings */}
        <div className="flex items-center gap-2 ltr:pl-1 ltr:border-l rtl:pr-1 rtl:border-r border-[#252833]">
          <button
            onClick={currentUser ? onNavigateToProfile : onOpenAuthModal}
            title={currentUser ? `${currentUser.email} • ${t('nav.settings')}` : t('header.cloudLogin')}
            aria-label={currentUser ? t('nav.settings') : t('header.cloudLogin')}
            className="flex items-center gap-2 text-start group cursor-pointer"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1F222A] text-[#DFE5EB] font-mono text-xs border border-[#343847] group-hover:border-[#EF233C] transition-colors">
              {settings.traderName ? settings.traderName.charAt(0) : <User className="h-3.5 w-3.5" />}
            </div>
            <div className="hidden xl:flex flex-col text-[11px]">
              <span className="font-medium text-[#DFE5EB] truncate max-w-[100px]">
                {currentUser?.email?.split('@')[0] || settings.traderName.split(' ')[0]}
              </span>
              <span className="text-[10px] text-[#6C7482] group-hover:text-[#EF233C] transition-colors">
                {currentUser ? t('nav.settings') : t('header.cloudLogin')}
              </span>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
