import React, { useState, useEffect } from 'react';
import {
  User,
  Sliders,
  DollarSign,
  Download,
  RotateCcw,
  Trash2,
  Save,
  CheckCircle2,
  Shield,
  Layers,
  FileSpreadsheet,
  FileJson,
  Globe,
  BookOpen,
  Plus,
  Edit2,
  LogOut,
  Check,
  Sun,
  Moon,
  Palette,
  Loader2,
} from 'lucide-react';
import { Journal, UserSettings } from '../types';
import { ConfirmationModal } from '../components/common/ConfirmationModal';
import { applyTheme } from '../utils/theme';
import { useTranslation, Language, SUPPORTED_LANGUAGES } from '../i18n';
import { formatCurrency } from '../utils/calculations';
import { TIMEZONE_OPTIONS } from '../utils/timezoneUtils';

interface SettingsPageProps {
  settings: UserSettings;
  onUpdateSettings: (newSettings: Partial<UserSettings>) => void | Promise<void>;
  onExportJSON: () => void | Promise<void>;
  onExportCSV: () => void | Promise<void>;
  onResetSeedData: () => void | Promise<void>;
  onClearAllData: () => void | Promise<void>;
  currentUser?: any | null;
  isCloudConfigured?: boolean;
  onImportLocalToCloud?: () => Promise<{ importedJournals: number; importedTrades: number }>;
  journals?: Journal[];
  selectedJournalId?: string;
  onSelectJournal?: (id: string) => void;
  onOpenNewJournal?: () => void;
  onEditJournal?: (journal: Journal) => void;
  onDeleteJournal?: (id: string) => void | Promise<void>;
  onSignOut?: () => void | Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  onExportJSON,
  onExportCSV,
  onResetSeedData,
  onClearAllData,
  currentUser,
  isCloudConfigured = false,
  onImportLocalToCloud,
  journals = [],
  selectedJournalId = 'all',
  onSelectJournal,
  onOpenNewJournal,
  onEditJournal,
  onDeleteJournal,
  onSignOut,
}) => {
  const { t, language, setLanguage } = useTranslation();

  const [traderName, setTraderName] = useState(
    settings.traderName || (currentUser?.email ? currentUser.email.split('@')[0] : 'Trader')
  );
  // Real registered user email (no mock/fake default email)
  const [email, setEmail] = useState(currentUser?.email || settings.email || '');
  // Empty bio by default (no prefilled mock ICT goals)
  const [tradingBio, setTradingBio] = useState(settings.tradingBio || '');
  const [experienceLevel, setExperienceLevel] = useState(settings.experienceLevel);
  const [currency, setCurrency] = useState(settings.currency);
  const [timeZone, setTimeZone] = useState(settings.timeZone);
  const [dateFormat, setDateFormat] = useState(settings.dateFormat);
  const [defaultRiskPercent, setDefaultRiskPercent] = useState(settings.defaultRiskPercent);
  const [theme, setTheme] = useState(settings.theme);

  const [savedNotice, setSavedNotice] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isImportConfirmOpen, setIsImportConfirmOpen] = useState(false);
  const [deletingJournalId, setDeletingJournalId] = useState<string | null>(null);
  const [isSignOutConfirmOpen, setIsSignOutConfirmOpen] = useState(false);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [isExportingJson, setIsExportingJson] = useState(false);

  // Sync state if settings prop or currentUser changes
  useEffect(() => {
    setTheme(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    if (currentUser?.email) {
      setEmail(currentUser.email);
    }
  }, [currentUser?.email]);

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingPrefs) return;
    setIsSavingPrefs(true);
    try {
      await onUpdateSettings({
        traderName,
        email,
        tradingBio,
        experienceLevel,
        currency,
        timeZone,
        dateFormat,
        defaultRiskPercent: Number(defaultRiskPercent),
        theme,
        language,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handleExportCsvClick = async () => {
    if (isExportingCsv) return;
    setIsExportingCsv(true);
    try {
      await onExportCSV();
    } finally {
      setIsExportingCsv(false);
    }
  };

  const handleExportJsonClick = async () => {
    if (isExportingJson) return;
    setIsExportingJson(true);
    try {
      await onExportJSON();
    } finally {
      setIsExportingJson(false);
    }
  };

  return (
    <div className="mx-auto space-y-6 pb-12 animate-in fade-in duration-150 max-w-4xl">
      {/* Save Notification Banner */}
      {savedNotice && (
        <div className="rounded-xl border border-[#EF233C]/40 bg-[#EF233C]/10 p-3.5 flex items-center gap-2 text-xs text-[#EF233C]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{t('settings.savedNotice')}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 0: APPEARANCE (DARK / LIGHT) & INTERFACE LANGUAGE                 */}
      {/* ========================================================================= */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 space-y-5">
        <div className="flex items-center gap-2.5 border-b border-[#252833] pb-3">
          <Palette className="h-4 w-4 text-[#EF233C]" />
          <div>
            <h2 className="text-sm font-semibold text-[#DFE5EB]">
              {t('settings.appearanceTitle')}
            </h2>
            <p className="text-[11px] text-[#98A1AD]">
              {t('settings.appearanceSubtitle')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Night / Day Theme Cards */}
          <div className="lg:col-span-5 space-y-2.5">
            <label className="block text-xs font-medium text-[#C8D0DA]">
              {t('settings.theme')}
            </label>
            <div className="grid grid-cols-2 gap-3">
              {/* Dark Mode Option */}
              <button
                type="button"
                onClick={() => {
                  setTheme('dark');
                  applyTheme('dark');
                  onUpdateSettings({ theme: 'dark' });
                }}
                aria-pressed={theme === 'dark'}
                className={`group relative flex flex-col gap-2.5 rounded-xl border p-3 text-start transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'border-[#EF233C] bg-[#EF233C]/10 ring-1 ring-[#EF233C]/35'
                    : 'border-[#252833] bg-[#0D0E12] hover:border-[#343847]'
                }`}
              >
                {/* Miniature Dark UI Preview */}
                <div className="w-full rounded-lg bg-[#121319] border border-[#2A2E3B] p-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="h-1.5 w-6 rounded-full bg-[#EF233C]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#9CA6B4]" />
                  </div>
                  <div className="rounded bg-[#1B1D26] p-1.5 space-y-1">
                    <div className="h-1.5 w-10 rounded bg-[#DFE5EB]/70" />
                    <div className="h-1 w-14 rounded bg-[#98A1AD]/45" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Moon className={`h-3.5 w-3.5 shrink-0 ${theme === 'dark' ? 'text-[#EF233C]' : 'text-[#98A1AD]'}`} />
                    <span className="text-xs font-semibold text-[#DFE5EB] truncate">
                      {t('settings.darkTheme')}
                    </span>
                  </div>
                  {theme === 'dark' && (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#EF233C] text-white">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </button>

              {/* Light Mode Option */}
              <button
                type="button"
                onClick={() => {
                  setTheme('light');
                  applyTheme('light');
                  onUpdateSettings({ theme: 'light' });
                }}
                aria-pressed={theme === 'light'}
                className={`group relative flex flex-col gap-2.5 rounded-xl border p-3 text-start transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'border-[#EF233C] bg-[#EF233C]/10 ring-1 ring-[#EF233C]/35'
                    : 'border-[#252833] bg-[#0D0E12] hover:border-[#343847]'
                }`}
              >
                {/* Miniature Light UI Preview */}
                <div className="w-full rounded-lg bg-[#EEF2F6] border border-[#CBD5E1] p-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="h-1.5 w-6 rounded-full bg-[#EF233C]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#64748B]" />
                  </div>
                  <div className="rounded bg-[#FFFFFF] border border-[#E2E8F0] p-1.5 space-y-1">
                    <div className="h-1.5 w-10 rounded bg-[#111217]/80" />
                    <div className="h-1 w-14 rounded bg-[#64748B]/45" />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Sun className={`h-3.5 w-3.5 shrink-0 ${theme === 'light' ? 'text-[#EF233C]' : 'text-[#98A1AD]'}`} />
                    <span className="text-xs font-semibold text-[#DFE5EB] truncate">
                      {t('settings.lightTheme')}
                    </span>
                  </div>
                  {theme === 'light' && (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#EF233C] text-white">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </button>
            </div>
          </div>

          {/* 5-Language Tactile Grid Selector */}
          <div className="lg:col-span-7 space-y-2.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-[#C8D0DA]">
              <Globe className="h-3.5 w-3.5 text-[#EF233C]" />
              <span>{t('settings.language')}</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {SUPPORTED_LANGUAGES.map((langItem) => {
                const isSelected = language === langItem.code;
                return (
                  <button
                    key={langItem.code}
                    type="button"
                    onClick={() => setLanguage(langItem.code)}
                    aria-pressed={isSelected}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-start transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#EF233C] bg-[#EF233C]/10 ring-1 ring-[#EF233C]/35'
                        : 'border-[#252833] bg-[#0D0E12] hover:border-[#343847]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-base leading-none shrink-0">{langItem.flag}</span>
                      <div className="min-w-0">
                        <span className={`block text-xs font-semibold truncate ${isSelected ? 'text-[#EF233C]' : 'text-[#DFE5EB]'}`}>
                          {langItem.nativeName}
                        </span>
                        <span className="block text-[10px] font-mono text-[#6C7482] truncate">
                          {langItem.shortCode}{langItem.isRtl ? ' · RTL' : ''}
                        </span>
                      </div>
                    </div>
                    {isSelected && (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#EF233C] text-white">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 1: JOURNAL MANAGEMENT & ACTIVE SELECTION (Item 1)                 */}
      {/* ========================================================================= */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252833] pb-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#EF233C]" />
            <div>
              <h2 className="text-sm font-semibold text-[#DFE5EB]">
                {language === 'fa' ? 'انتخاب ژورنال فعال و مدیریت حساب‌ها' : 'Active Journal & Account Management'}
              </h2>
              <p className="text-[11px] text-[#98A1AD]">
                {language === 'fa'
                  ? 'تمام محاسبات، تحلیل‌ها و معاملات نرم‌افزار بر اساس ژورنال فعال انتخابی زیر انجام می‌شود.'
                  : 'All dashboard calculations and trade records operate based on your selected active journal.'}
              </p>
            </div>
          </div>

          {onOpenNewJournal && (
            <button
              type="button"
              onClick={onOpenNewJournal}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors cursor-pointer shadow-[0_2px_10px_rgba(239,35,60,0.28)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{language === 'fa' ? 'ایجاد ژورنال جدید' : 'New Journal'}</span>
            </button>
          )}
        </div>

        {/* Journals List with Radio/Active Selector */}
        <div className="space-y-2 pt-1">
          {/* Option: All Journals */}
          <div
            onClick={() => onSelectJournal && onSelectJournal('all')}
            className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
              selectedJournalId === 'all'
                ? 'border-[#EF233C]/60 bg-[#EF233C]/10'
                : 'border-[#252833] bg-[#0D0E12] hover:border-[#343847]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                  selectedJournalId === 'all'
                    ? 'border-[#EF233C] bg-[#EF233C] text-white'
                    : 'border-[#343847] bg-[#181A21]'
                }`}
              >
                {selectedJournalId === 'all' && <Check className="h-3 w-3 stroke-[3]" />}
              </div>
              <div>
                <span className="font-semibold text-xs text-[#DFE5EB] block">
                  {t('header.allJournals')}
                </span>
                <span className="text-[11px] text-[#98A1AD]">
                  {language === 'fa'
                    ? `ترکیب کل حساب‌های معاملاتی (${journals.length} حساب)`
                    : `Consolidated view across all (${journals.length}) trading accounts`}
                </span>
              </div>
            </div>

            {selectedJournalId === 'all' && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#EF233C]/15 text-[#EF233C] border border-[#EF233C]/30">
                {language === 'fa' ? 'انتخاب فعلی' : 'Active'}
              </span>
            )}
          </div>

          {/* Individual User Journals */}
          {journals.map((j) => {
            const isSelected = selectedJournalId === j.id;
            return (
              <div
                key={j.id}
                onClick={() => onSelectJournal && onSelectJournal(j.id)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'border-[#EF233C]/60 bg-[#EF233C]/10'
                    : 'border-[#252833] bg-[#0D0E12] hover:border-[#343847]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-5 w-5 items-center justify-center rounded-full border shrink-0 ${
                      isSelected
                        ? 'border-[#EF233C] bg-[#EF233C] text-white'
                        : 'border-[#343847] bg-[#181A21]'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                  </div>

                  <div className="min-w-0 truncate">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-[#DFE5EB] truncate">
                        {j.name}
                      </span>
                      {j.accountLabel && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#20232C] text-[#98A1AD] font-mono">
                          {j.accountLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#98A1AD] flex items-center gap-3 mt-0.5 font-mono">
                      <span>{language === 'fa' ? 'موجودی' : 'Balance'}: {formatCurrency(j.currentBalance, j.currency)}</span>
                      <span>•</span>
                      <span>{language === 'fa' ? 'سرمایه اولیه' : 'Initial'}: {formatCurrency(j.initialBalance, j.currency)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {isSelected && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#EF233C]/15 text-[#EF233C] border border-[#EF233C]/30">
                      {language === 'fa' ? 'ژورنال فعال' : 'Active'}
                    </span>
                  )}
                  {onEditJournal && (
                    <button
                      type="button"
                      onClick={() => onEditJournal(j)}
                      title={language === 'fa' ? 'ویرایش ژورنال' : 'Edit Journal'}
                      className="p-1.5 text-[#98A1AD] hover:text-[#EF233C] rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {onDeleteJournal && (
                    <button
                      type="button"
                      onClick={() => setDeletingJournalId(j.id)}
                      title={language === 'fa' ? 'حذف ژورنال' : 'Delete Journal'}
                      className="p-1.5 text-[#98A1AD] hover:text-rose-400 rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 2: TRADER PROFILE (Item 4: Real Email & No Fake Bio)              */}
      {/* ========================================================================= */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[#252833] pb-3">
          <User className="h-4 w-4 text-[#EF233C]" />
          <h2 className="text-sm font-semibold text-[#DFE5EB]">
            {t('settings.traderProfile')}
          </h2>
        </div>

        <form onSubmit={handleSavePreferences} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[#C8D0DA] mb-1 font-medium">
                {t('settings.traderName')}
              </label>
              <input
                type="text"
                value={traderName}
                onChange={(e) => setTraderName(e.target.value)}
                placeholder="Trader"
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[#C8D0DA] mb-1 font-medium">
                {t('settings.email')}
              </label>
              <input
                type="email"
                value={email}
                readOnly={!!currentUser?.email}
                onChange={(e) => setEmail(e.target.value)}
                dir="ltr"
                placeholder="user@example.com"
                className={`w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] font-mono focus:border-[#EF233C] focus:outline-none ${
                  currentUser?.email ? 'opacity-85' : ''
                }`}
              />
            </div>
          </div>

          <div>
            <label className="block text-[#C8D0DA] mb-1 font-medium">
              {t('settings.bio')}
            </label>
            <textarea
              rows={2}
              value={tradingBio}
              onChange={(e) => setTradingBio(e.target.value)}
              placeholder={language === 'fa' ? 'اهداف، پلن و سبک معاملاتی خود را بنویسید (اختیاری)...' : 'Write your trading goals and edge (optional)...'}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none resize-none leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[#C8D0DA] mb-1 font-medium">
                {t('settings.experienceLevel')}
              </label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as any)}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
              >
                <option value="Beginner">{t('settings.experienceBeginner')}</option>
                <option value="Intermediate">{t('settings.experienceIntermediate')}</option>
                <option value="Advanced">{t('settings.experienceAdvanced')}</option>
                <option value="Professional">{t('settings.experienceProfessional')}</option>
              </select>
            </div>
            <div>
              <label className="block text-[#C8D0DA] mb-1 font-medium">
                {t('settings.defaultRisk')} (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="10"
                value={defaultRiskPercent}
                onChange={(e) => setDefaultRiskPercent(parseFloat(e.target.value) || 1)}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none font-mono"
              />
            </div>
          </div>

          {/* Section: Regional Preferences */}
          <div className="pt-3 border-t border-[#252833]">
            <h3 className="text-xs font-semibold text-[#DFE5EB] mb-3 flex items-center gap-2">
              <Sliders className="h-3.5 w-3.5 text-[#EF233C]" />
              <span>{t('settings.displayPreferences')}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[#C8D0DA] mb-1 font-medium">
                  {t('settings.baseCurrency')}
                </label>
                <input
                  type="text"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] font-mono focus:border-[#EF233C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#C8D0DA] mb-1 font-medium">
                  {t('settings.timeZone')}
                </label>
                <select
                  value={timeZone}
                  onChange={(e) => setTimeZone(e.target.value)}
                  className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] font-mono text-[11px] focus:border-[#EF233C] focus:outline-none cursor-pointer"
                >
                  {TIMEZONE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({opt.offsetLabel})
                    </option>
                  ))}
                  {!TIMEZONE_OPTIONS.some((o) => o.id === timeZone) && (
                    <option value={timeZone}>{timeZone}</option>
                  )}
                </select>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isSavingPrefs}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors cursor-pointer shadow-[0_2px_10px_rgba(239,35,60,0.28)] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSavingPrefs ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>
                {isSavingPrefs
                  ? language === 'fa'
                    ? 'در حال ذخیره...'
                    : 'Saving...'
                  : t('settings.saveChanges')}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 3: ACCOUNT SESSION & SIGN OUT (Item 2)                            */}
      {/* ========================================================================= */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#252833] pb-3">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[#EF233C]" />
            <h2 className="text-sm font-semibold text-[#DFE5EB]">
              {language === 'fa' ? 'حساب کاربری و وضعیت ورود' : 'Account & Session'}
            </h2>
          </div>

          {currentUser && (
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              {language === 'fa' ? 'متصل به حساب ابری' : 'Cloud Active'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div>
            <span className="text-[#98A1AD] block mb-0.5">
              {language === 'fa' ? 'ایمیل ثبت‌نام‌شده:' : 'Registered Email:'}
            </span>
            <span className="font-mono text-[#DFE5EB] font-semibold text-sm">
              {currentUser?.email || (language === 'fa' ? 'حساب دمو محلی' : 'Local Demo Session')}
            </span>
          </div>

          {onSignOut && currentUser && (
            <button
              type="button"
              onClick={() => setIsSignOutConfirmOpen(true)}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-xl transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{language === 'fa' ? 'خروج از حساب کاربری' : 'Sign Out'}</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 4: DATA EXPORT & HOUSEKEEPING                                     */}
      {/* ========================================================================= */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[#252833] pb-3">
          <Download className="h-4 w-4 text-[#EF233C]" />
          <h2 className="text-sm font-semibold text-[#DFE5EB]">
            {t('settings.dataManagement')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#252833] bg-[#0D0E12]">
            <div>
              <span className="text-xs font-semibold text-[#DFE5EB] block">
                {t('settings.exportCsv')}
              </span>
              <span className="text-[11px] text-[#6C7482]">
                {t('settings.exportCsvDesc')}
              </span>
            </div>
            <button
              type="button"
              disabled={isExportingCsv}
              onClick={handleExportCsvClick}
              className="p-2 text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExportingCsv ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#EF233C]" />
              ) : (
                <FileSpreadsheet className="h-4 w-4 text-[#EF233C]" />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#252833] bg-[#0D0E12]">
            <div>
              <span className="text-xs font-semibold text-[#DFE5EB] block">
                {t('settings.exportJson')}
              </span>
              <span className="text-[11px] text-[#6C7482]">
                {t('settings.exportJsonDesc')}
              </span>
            </div>
            <button
              type="button"
              disabled={isExportingJson}
              onClick={handleExportJsonClick}
              className="p-2 text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExportingJson ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#EF233C]" />
              ) : (
                <FileJson className="h-4 w-4 text-[#EF233C]" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Modals */}
      <ConfirmationModal
        isOpen={!!deletingJournalId}
        title={language === 'fa' ? 'حذف ژورنال معاملاتی' : 'Delete Journal'}
        message={
          language === 'fa'
            ? 'آیا از حذف این ژورنال و تمام سوابق معاملاتی مربوط به آن اطمینان دارید؟'
            : 'Are you sure you want to permanently delete this journal and its trades?'
        }
        confirmLabel={language === 'fa' ? 'حذف دائمی' : 'Delete Permanently'}
        isDestructive={true}
        onConfirm={async () => {
          if (deletingJournalId && onDeleteJournal) {
            await onDeleteJournal(deletingJournalId);
            setDeletingJournalId(null);
          }
        }}
        onCancel={() => setDeletingJournalId(null)}
      />

      <ConfirmationModal
        isOpen={isSignOutConfirmOpen}
        title={language === 'fa' ? 'خروج از حساب کاربری' : 'Sign Out Confirmation'}
        message={
          language === 'fa'
            ? 'آیا از خروج از حساب کاربری اطمینان دارید؟'
            : 'Are you sure you want to sign out of your account?'
        }
        confirmLabel={language === 'fa' ? 'خروج از حساب' : 'Sign Out'}
        isDestructive={true}
        onConfirm={async () => {
          if (onSignOut) await onSignOut();
          setIsSignOutConfirmOpen(false);
        }}
        onCancel={() => setIsSignOutConfirmOpen(false)}
      />

      <ConfirmationModal
        isOpen={isResetConfirmOpen}
        title={t('settings.resetConfirmTitle')}
        message={t('settings.resetConfirmMessage')}
        confirmLabel={t('settings.resetData')}
        isDestructive={false}
        onConfirm={async () => {
          await onResetSeedData();
          setIsResetConfirmOpen(false);
        }}
        onCancel={() => setIsResetConfirmOpen(false)}
      />

      <ConfirmationModal
        isOpen={isClearConfirmOpen}
        title={t('settings.clearConfirmTitle')}
        message={t('settings.clearConfirmMessage')}
        confirmLabel={t('settings.clearAll')}
        isDestructive={true}
        onConfirm={async () => {
          await onClearAllData();
          setIsClearConfirmOpen(false);
        }}
        onCancel={() => setIsClearConfirmOpen(false)}
      />
    </div>
  );
};
