import React, { useState } from 'react';
import { DollarSign, Layers, ArrowRight, Building, FileText, AlertCircle, ShieldCheck, Sun, Moon, Loader2 } from 'lucide-react';
import { useTranslation } from '../i18n';
import { AccountType } from '../types';
import { BackgroundWaves } from '../components/common/BackgroundWaves';

interface OnboardingAccountPageProps {
  onCreateAccount: (data: {
    name: string;
    initialBalance: number;
    accountType: AccountType;
    broker: string;
    description: string;
  }) => Promise<void>;
  onSignOut: () => void;
  userEmail?: string;
  currentTheme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const OnboardingAccountPage: React.FC<OnboardingAccountPageProps> = ({
  onCreateAccount,
  onSignOut,
  userEmail,
  currentTheme = 'dark',
  onToggleTheme,
}) => {
  const { t, isRTL } = useTranslation();

  const [name, setName] = useState('');
  const [initialBalance, setInitialBalance] = useState('10000');
  const [accountType, setAccountType] = useState<AccountType>('prop_firm');
  const [broker, setBroker] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const balanceNum = parseFloat(initialBalance);

    if (!trimmedName) {
      setErrorMsg(t('onboarding.accountNameLabel'));
      return;
    }

    if (isNaN(balanceNum) || balanceNum < 0) {
      setErrorMsg(t('onboarding.initialBalanceLabel'));
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      await onCreateAccount({
        name: trimmedName,
        initialBalance: balanceNum,
        accountType,
        broker: broker.trim(),
        description: notes.trim(),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || t('common.error'));
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between overflow-x-hidden bg-[var(--background)] text-[var(--foreground)] transition-colors">
      <BackgroundWaves />
      {/* Top Header */}
      <header className="relative z-20 w-full border-b border-[#252833] px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EF233C] text-white font-bold font-mono shadow-[0_2px_10px_rgba(239,35,60,0.3)]">
            TJ
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-[#DFE5EB]">
              {t('app.name')}
            </h1>
            <p className="text-[11px] text-[#98A1AD]">
              {t('pages.onboarding.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onToggleTheme && (
            <button
              onClick={onToggleTheme}
              title={currentTheme === 'dark' ? t('header.switchToLight') : t('header.switchToDark')}
              aria-label="Toggle Theme"
              className="p-1.5 text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg hover:bg-[#20232C] border border-[#252833] transition-colors cursor-pointer"
            >
              {currentTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          )}

          <button
            onClick={onSignOut}
            className="text-xs text-[#98A1AD] hover:text-[#DFE5EB] px-3 py-1.5 rounded-lg border border-[#252833] hover:bg-[#20232C] transition-colors cursor-pointer"
          >
            {t('header.signOut')}
          </button>
        </div>
      </header>

      {/* Main Form */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="tj-card w-full max-w-lg rounded-2xl border border-[#252833] bg-[#161820] p-6 sm:p-8 shadow-xl animate-in fade-in duration-200">
          <div className="text-center mb-6">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25 mb-3">
              <Layers className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-[#DFE5EB] tracking-tight">
              {t('onboarding.welcomeTitle')}
            </h2>
            <p className="text-xs text-[#98A1AD] mt-1.5 leading-relaxed max-w-md mx-auto">
              {t('onboarding.welcomeSubtitle')} {userEmail ? `(${userEmail})` : ''}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 flex items-start gap-2.5 text-xs text-rose-600 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#EF233C]" />
              <div className="flex-1 leading-relaxed">{errorMsg}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Account Name */}
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('onboarding.accountNameLabel')} *
              </label>
              <div className="relative">
                <Layers className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-[#6C7482]" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Main Live Account / Prop Challenge"
                  className="w-full ps-9 pe-3 py-2.5 text-xs rounded-xl border border-[#2D313E] bg-[#0D0E12] text-[#DFE5EB] placeholder:text-[#6C7482] focus:border-[#EF233C] focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Account Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                  {t('onboarding.accountTypeLabel')} *
                </label>
                <select
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as AccountType)}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-[#2D313E] bg-[#0D0E12] text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none transition-colors font-medium cursor-pointer"
                >
                  <option value="prop_firm">Prop Firm</option>
                  <option value="live">Live Account</option>
                  <option value="demo">Demo Account</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {/* Broker Name */}
              <div>
                <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                  {t('onboarding.brokerLabel')}
                </label>
                <div className="relative">
                  <Building className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-[#6C7482]" />
                  <input
                    type="text"
                    value={broker}
                    onChange={(e) => setBroker(e.target.value)}
                    placeholder="e.g. FTMO, IC Markets, Topstep"
                    className="w-full ps-9 pe-3 py-2.5 text-xs rounded-xl border border-[#2D313E] bg-[#0D0E12] text-[#DFE5EB] placeholder:text-[#6C7482] focus:border-[#EF233C] focus:outline-none transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* Initial Balance */}
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('onboarding.initialBalanceLabel')} *
              </label>
              <div className="relative">
                <DollarSign className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-[#EF233C]" />
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  placeholder="10000"
                  dir="ltr"
                  className="w-full ps-9 pe-3 py-2.5 text-xs font-mono font-semibold rounded-xl border border-[#2D313E] bg-[#0D0E12] text-[#DFE5EB] placeholder:text-[#6C7482] focus:border-[#EF233C] focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('onboarding.descriptionLabel')}
              </label>
              <div className="relative">
                <FileText className="absolute inset-y-0 start-3 top-2.5 h-4 w-4 text-[#6C7482]" />
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="..."
                  className="w-full ps-9 pe-3 py-2 text-xs rounded-xl border border-[#2D313E] bg-[#0D0E12] text-[#DFE5EB] placeholder:text-[#6C7482] focus:border-[#EF233C] focus:outline-none transition-colors resize-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-4 py-3 px-4 text-xs font-bold text-white bg-[#EF233C] hover:bg-[#D90429] disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-colors shadow-[0_2px_10px_rgba(239,35,60,0.28)] flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{t('common.loading')}</span>
                </>
              ) : (
                <>
                  <span>{t('onboarding.createAccountButton')}</span>
                  <ArrowRight className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
                </>
              )}
            </button>
          </form>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full py-3 px-4 text-center text-[11px] text-[#6C7482] border-t border-[#252833]">
        {t('app.name')} · {t('app.allRightsReserved')}
      </footer>
    </div>
  );
};
