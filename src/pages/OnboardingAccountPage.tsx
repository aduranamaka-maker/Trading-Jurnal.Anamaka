import React, { useState } from 'react';
import { DollarSign, Layers, ArrowRight, ShieldCheck, AlertCircle, CheckCircle2, Building, FileText } from 'lucide-react';
import { useTranslation } from '../i18n';

interface OnboardingAccountPageProps {
  onCreateAccount: (data: {
    name: string;
    initialBalance: number;
    accountLabel: string;
    description: string;
  }) => Promise<void>;
  onSignOut: () => void;
  userEmail?: string;
}

export const OnboardingAccountPage: React.FC<OnboardingAccountPageProps> = ({
  onCreateAccount,
  onSignOut,
  userEmail,
}) => {
  const { t, language } = useTranslation();

  const [name, setName] = useState('');
  const [initialBalance, setInitialBalance] = useState('10000');
  const [broker, setBroker] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const balanceNum = parseFloat(initialBalance);

    if (!trimmedName) {
      setErrorMsg(
        language === 'fa'
          ? 'لطفاً نام حساب معاملاتی را وارد کنید.'
          : 'Please enter a name for your trading account.'
      );
      return;
    }

    if (isNaN(balanceNum) || balanceNum < 0) {
      setErrorMsg(
        language === 'fa'
          ? 'لطفاً موجودی اولیه معتبری به دلار وارد کنید.'
          : 'Please enter a valid initial balance in USD.'
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      await onCreateAccount({
        name: trimmedName,
        initialBalance: balanceNum,
        accountLabel: broker.trim() || 'STANDARD',
        description: notes.trim(),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || (language === 'fa' ? 'خطا در ثبت حساب معاملاتی.' : 'Failed to save account.'));
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-between bg-[var(--background)] text-[var(--foreground)] transition-colors">
      {/* Top Header */}
      <header className="w-full border-b border-slate-800/80 px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold font-mono">
            TJ
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-100">
              TradeJournal
            </h1>
            <p className="text-[11px] text-slate-400">
              {language === 'fa' ? 'راه‌اندازی اولیه حساب' : 'Initial Workspace Setup'}
            </p>
          </div>
        </div>

        <button
          onClick={onSignOut}
          className="text-xs text-slate-400 hover:text-slate-200 px-3 py-1.5 rounded-lg border border-slate-800 hover:bg-slate-850 transition-colors"
        >
          {language === 'fa' ? 'خروج از حساب' : 'Sign Out'}
        </button>
      </header>

      {/* Main Form */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 sm:p-8 shadow-xl backdrop-blur-xs animate-in fade-in duration-200">
          <div className="text-center mb-6">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-3">
              <Layers className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-slate-100 tracking-tight">
              {language === 'fa'
                ? 'ایجاد اولین حساب معاملاتی'
                : 'Create Your First Trading Account'}
            </h2>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-md mx-auto">
              {language === 'fa'
                ? `خوش آمدید ${userEmail ? `(${userEmail})` : ''}! برای شروع ثبت معاملات و مشاهده داشبورد، لطفاً نام و موجودی اولیه حساب معاملاتی خود را وارد کنید.`
                : `Welcome ${userEmail ? `(${userEmail})` : ''}! To start logging trades and viewing performance metrics, please set up your initial trading account.`}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 flex items-start gap-2.5 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <div className="flex-1 leading-relaxed">{errorMsg}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Account Name */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {language === 'fa' ? 'نام حساب معاملاتی *' : 'Trading Account Name *'}
              </label>
              <div className="relative">
                <Layers className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={language === 'fa' ? 'مثال: حساب پراپ ۱۰۰ هزار دلاری یا حساب شخصی' : 'e.g. Main Funded Account or Prop 100K'}
                  className="w-full ps-9 pe-3 py-2.5 text-xs rounded-xl border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Initial Balance (USD) */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {language === 'fa' ? 'موجودی اولیه به دلار (USD) *' : 'Initial Balance (USD) *'}
              </label>
              <div className="relative">
                <DollarSign className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-emerald-400" />
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  placeholder="10000"
                  dir="ltr"
                  className="w-full ps-9 pe-3 py-2.5 text-xs font-mono font-semibold rounded-xl border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none transition-colors"
                />
              </div>
              <span className="text-[11px] text-slate-500 mt-1 block">
                {language === 'fa'
                  ? 'این موجودی به عنوان نقطه شروع محاسبه سود/زیان و بالانس در داشبورد ثبت می‌شود.'
                  : 'Used as the baseline starting capital for equity curves and drawdown calculations.'}
              </span>
            </div>

            {/* Broker / Account Type (Optional) */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {language === 'fa' ? 'بروکر یا نوع حساب (اختیاری)' : 'Broker / Account Type (Optional)'}
              </label>
              <div className="relative">
                <Building className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={broker}
                  onChange={(e) => setBroker(e.target.value)}
                  placeholder={language === 'fa' ? 'مثال: FTMO / MetaTrader 5 / IC Markets' : 'e.g. FTMO, MT5, IC Markets, Interactive Brokers'}
                  className="w-full ps-9 pe-3 py-2 text-xs rounded-xl border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Notes (Optional) */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {language === 'fa' ? 'توضیحات و یادداشت (اختیاری)' : 'Notes / Strategy Objective (Optional)'}
              </label>
              <div className="relative">
                <FileText className="absolute inset-y-0 start-3 top-2.5 h-4 w-4 text-slate-500" />
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={language === 'fa' ? 'استراتژی یا اهداف این حساب...' : 'Trading objectives or risk rules for this account...'}
                  className="w-full ps-9 pe-3 py-2 text-xs rounded-xl border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none transition-colors resize-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-4 py-3 px-4 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl transition-colors shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <span>{language === 'fa' ? 'در حال ثبت در پایگاه داده...' : 'Saving to Supabase...'}</span>
              ) : (
                <>
                  <span>{language === 'fa' ? 'ذخیره حساب و ورود به داشبورد' : 'Save Account & Enter Dashboard'}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </>
              )}
            </button>
          </form>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full py-3 px-4 text-center text-[11px] text-slate-500 border-t border-slate-800/60">
        TradeJournal · Row Level Security (RLS) Active
      </footer>
    </div>
  );
};
