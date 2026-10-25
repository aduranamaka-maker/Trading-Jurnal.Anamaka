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
} from 'lucide-react';
import { UserSettings } from '../types';
import { ConfirmationModal } from '../components/common/ConfirmationModal';
import { applyTheme } from '../utils/theme';
import { useTranslation, Language, SUPPORTED_LANGUAGES } from '../i18n';

interface SettingsPageProps {
  settings: UserSettings;
  onUpdateSettings: (newSettings: Partial<UserSettings>) => void;
  onExportJSON: () => void;
  onExportCSV: () => void;
  onResetSeedData: () => void;
  onClearAllData: () => void;
  currentUser?: any | null;
  isCloudConfigured?: boolean;
  onImportLocalToCloud?: () => Promise<{ importedJournals: number; importedTrades: number }>;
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
}) => {
  const { t, language, setLanguage } = useTranslation();

  const [traderName, setTraderName] = useState(settings.traderName);
  const [email, setEmail] = useState(settings.email);
  const [tradingBio, setTradingBio] = useState(settings.tradingBio);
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

  // Sync state if settings prop changes from outside (e.g. header theme or language toggle)
  useEffect(() => {
    setTheme(settings.theme);
  }, [settings.theme]);

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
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
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150 max-w-4xl">
      {/* Save Notification Banner */}
      {savedNotice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 flex items-center gap-2 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{t('settings.savedNotice')}</span>
        </div>
      )}

      {/* Section 1: Trader Profile */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
          <User className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            {t('settings.traderProfile')}
          </h2>
        </div>

        <form onSubmit={handleSavePreferences} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 mb-1 font-medium">
                {t('settings.traderName')}
              </label>
              <input
                type="text"
                value={traderName}
                onChange={(e) => setTraderName(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1 font-medium">
                {t('settings.email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                dir="ltr"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1 font-medium">
              {t('settings.bio')}
            </label>
            <textarea
              rows={2}
              value={tradingBio}
              onChange={(e) => setTradingBio(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none resize-none leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 mb-1 font-medium">
                {t('settings.experienceLevel')}
              </label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as any)}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="Beginner">Beginner (&lt; 1 year)</option>
                <option value="Intermediate">Intermediate (1-3 years)</option>
                <option value="Advanced">Advanced (3-5 years)</option>
                <option value="Professional">Professional (Full-time / Prop)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1 font-medium">
                {t('settings.defaultRisk')}
              </label>
              <input
                type="number"
                step="0.25"
                min="0.1"
                max="10"
                value={defaultRiskPercent}
                onChange={(e) => setDefaultRiskPercent(parseFloat(e.target.value) || 1)}
                dir="ltr"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{t('settings.saveChanges')}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Section 2: Display & Regional Preferences */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
          <Sliders className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            {t('settings.displayPreferences')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Base Currency */}
          <div>
            <label className="block text-slate-300 mb-1 font-medium">
              {t('settings.baseCurrency')}
            </label>
            <select
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                onUpdateSettings({ currency: e.target.value });
              }}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="USD">USD ($) - US Dollar</option>
              <option value="EUR">EUR (€) - Euro</option>
              <option value="GBP">GBP (£) - British Pound</option>
              <option value="JPY">JPY (¥) - Japanese Yen</option>
              <option value="AUD">AUD ($) - Australian Dollar</option>
              <option value="CAD">CAD ($) - Canadian Dollar</option>
            </select>
          </div>

          {/* Timezone */}
          <div>
            <label className="block text-slate-300 mb-1 font-medium">
              {t('settings.timeZone')}
            </label>
            <select
              value={timeZone}
              onChange={(e) => {
                setTimeZone(e.target.value);
                onUpdateSettings({ timeZone: e.target.value });
              }}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="America/New_York">New York (EST/EDT)</option>
              <option value="Europe/London">London (GMT/BST)</option>
              <option value="Europe/Frankfurt">Frankfurt / Paris (CET)</option>
              <option value="Asia/Tehran">Tehran (IRST/IRDT)</option>
              <option value="Asia/Tokyo">Tokyo (JST)</option>
              <option value="Asia/Singapore">Singapore (SGT)</option>
              <option value="UTC">UTC (Universal)</option>
            </select>
          </div>

          {/* Theme Selector */}
          <div>
            <label className="block text-slate-300 mb-1 font-medium">
              {t('settings.theme')}
            </label>
            <select
              value={theme}
              onChange={(e) => {
                const val = e.target.value as 'dark' | 'light';
                setTheme(val);
                applyTheme(val);
                onUpdateSettings({ theme: val });
              }}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="dark">{t('settings.darkTheme')}</option>
              <option value="light">{t('settings.lightTheme')}</option>
            </select>
          </div>

          {/* Language Selector */}
          <div>
            <label className="block text-slate-300 mb-1 font-medium flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 text-emerald-400" />
              <span>{t('settings.language')}</span>
            </label>
            <select
              value={language}
              onChange={(e) => {
                const val = e.target.value as Language;
                setLanguage(val);
                onUpdateSettings({ language: val });
              }}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none font-medium cursor-pointer"
            >
              {SUPPORTED_LANGUAGES.map((langItem) => (
                <option key={langItem.code} value={langItem.code}>
                  {langItem.flag} {langItem.nativeName} ({langItem.label})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Section 3: Data Management & Backup */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
          <Download className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            {t('settings.dataManagement')}
          </h2>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Export your complete trading history for tax reporting, personal spreadsheet analysis, or offline backup.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <button
            onClick={onExportCSV}
            className="flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-800 bg-slate-950/80 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            <span>{t('settings.exportCsv')}</span>
          </button>

          <button
            onClick={onExportJSON}
            className="flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-800 bg-slate-950/80 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
          >
            <FileJson className="h-4 w-4 text-cyan-400" />
            <span>{t('settings.exportJson')}</span>
          </button>
        </div>

        {/* Prototype Reset Controls */}
        <div className="mt-4 pt-4 border-t border-slate-800 space-y-3">
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Prototype Data Controls
          </h3>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setIsResetConfirmOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-400 hover:text-amber-300 rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('settings.resetData')}</span>
            </button>

            <button
              onClick={() => setIsClearConfirmOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-400 hover:text-rose-300 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t('settings.clearAll')}</span>
            </button>
          </div>
        </div>

        {/* Explicit Cloud Transition: Local Data to Cloud Account */}
        {currentUser && onImportLocalToCloud && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-semibold text-slate-200">
                  Import Local Demo Data to Cloud Account
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Explicitly migrate your local browser demo journals and trades to your authenticated Supabase PostgreSQL account ({currentUser.email}).
                </p>
              </div>
              <button
                onClick={() => setIsImportConfirmOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-lg transition-colors shrink-0"
              >
                Import Local Data
              </button>
            </div>
            {importNotice && (
              <p className="text-xs font-mono text-emerald-400">{importNotice}</p>
            )}
          </div>
        )}
      </div>

      {/* Section 4: Security & Cloud Integration Status */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-3">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
          <Shield className="h-4 w-4 text-purple-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Account Authentication & Cloud Security Status
          </h2>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          {currentUser
            ? `Signed in as ${currentUser.email}. All data modifications are committed directly to your private Supabase PostgreSQL tables protected by Row Level Security (RLS).`
            : isCloudConfigured
            ? 'Supabase client is configured in your environment. Click "Cloud Login" in the header to access your private PostgreSQL database.'
            : 'Currently running in Local Demo Mode. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your environment to activate authenticated cloud storage.'}
        </p>
      </div>

      {/* Confirmation Modals */}
      <ConfirmationModal
        isOpen={isResetConfirmOpen}
        title={t('settings.resetConfirmTitle')}
        message={t('settings.resetConfirmMessage')}
        confirmLabel={t('settings.resetData')}
        isDestructive={false}
        onConfirm={() => {
          onResetSeedData();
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
        onConfirm={() => {
          onClearAllData();
          setIsClearConfirmOpen(false);
        }}
        onCancel={() => setIsClearConfirmOpen(false)}
      />

      <ConfirmationModal
        isOpen={isImportConfirmOpen}
        title="Migrate Local Demo Records to Cloud"
        message={`Are you sure you want to copy your local demo journals and trades into your cloud account (${currentUser?.email})? This will create cloud records without modifying your local copy.`}
        confirmLabel="Proceed with Cloud Import"
        isDestructive={false}
        onConfirm={async () => {
          if (onImportLocalToCloud) {
            try {
              const res = await onImportLocalToCloud();
              setImportNotice(`Import complete: ${res.importedJournals} journals, ${res.importedTrades} trades copied to cloud.`);
            } catch (err: any) {
              setImportNotice(`Import failed: ${err?.message}`);
            }
          }
          setIsImportConfirmOpen(false);
        }}
        onCancel={() => setIsImportConfirmOpen(false)}
      />
    </div>
  );
};
