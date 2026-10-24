import React, { useState } from 'react';
import { ShieldCheck, Mail, Lock, User, ArrowRight, AlertCircle, CheckCircle2, Globe, Sun, Moon, Database } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useTranslation } from '../i18n';
import { Language } from '../i18n';

interface AuthPageProps {
  onAuthSuccess: () => void;
  currentTheme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export function formatAuthError(error: any, lang: 'fa' | 'en'): string {
  const msg = (error?.message || '').toLowerCase();

  if (
    msg.includes('user already registered') ||
    msg.includes('already registered') ||
    msg.includes('email address is already registered')
  ) {
    return lang === 'fa'
      ? 'این ایمیل قبلاً در سیستم ثبت‌نام شده است. لطفاً وارد شوید.'
      : 'This email is already registered. Please sign in.';
  }
  if (msg.includes('invalid login credentials')) {
    return lang === 'fa'
      ? 'ایمیل یا رمز عبور اشتباه است.'
      : 'Invalid email or password.';
  }
  if (
    msg.includes('password should be at least') ||
    msg.includes('password is too short') ||
    msg.includes('weak password')
  ) {
    return lang === 'fa'
      ? 'رمز عبور باید حداقل ۶ کاراکتر باشد.'
      : 'Password should be at least 6 characters.';
  }
  if (
    msg.includes('unable to validate email') ||
    msg.includes('invalid email') ||
    msg.includes('valid email')
  ) {
    return lang === 'fa'
      ? 'فرمت آدرس ایمیل وارد شده معتبر نیست.'
      : 'Please enter a valid email address.';
  }
  if (msg.includes('email not confirmed')) {
    return lang === 'fa'
      ? 'ایمیل حساب شما تأیید نشده است (تنظیم Confirm email در داشبورد Supabase باید خاموش شود).'
      : 'Email is not confirmed (Confirm email should be disabled in the Supabase dashboard).';
  }
  if (
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('over_email_send_rate_limit')
  ) {
    return lang === 'fa'
      ? 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد مجدداً تلاش کنید.'
      : 'Too many requests. Please wait a moment and try again.';
  }
  if (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed')
  ) {
    return lang === 'fa'
      ? 'خطای ارتباط با سرور. لطفاً اتصال اینترنت خود را بررسی کنید.'
      : 'Network error. Please check your internet connection.';
  }

  return error?.message || (lang === 'fa' ? 'خطا در عملیات ورود/ثبت‌نام.' : 'Authentication error.');
}

export const AuthPage: React.FC<AuthPageProps> = ({
  onAuthSuccess,
  currentTheme,
  onToggleTheme,
}) => {
  const { t, language, setLanguage } = useTranslation();
  const isConfigured = isSupabaseConfigured();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [traderName, setTraderName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigured || !supabase) {
      setErrorMsg(
        language === 'fa'
          ? 'اتصال به Supabase پیکربندی نشده است. لطفاً متغیرهای محیطی VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY را تنظیم کنید.'
          : 'Supabase is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
      );
      return;
    }

    if (!email.trim() || (!password && mode !== 'reset')) {
      setErrorMsg(
        language === 'fa'
          ? 'لطفاً تمام فیلدهای الزامی را پر کنید.'
          : 'Please enter all required fields.'
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        if (data?.session && data?.user) {
          setSuccessMsg(
            language === 'fa'
              ? 'ورود با موفقیت انجام شد. در حال بارگذاری اطلاعات...'
              : 'Signed in successfully. Loading account data...'
          );
          setTimeout(() => {
            onAuthSuccess();
          }, 300);
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: traderName.trim() || 'Trader',
              display_name: traderName.trim() || 'Trader',
              name: traderName.trim() || 'Trader',
            },
          },
        });

        if (error) throw error;

        // With Confirm email turned OFF in Supabase, session is issued immediately
        if (data.session && data.user) {
          setSuccessMsg(
            language === 'fa'
              ? 'ثبت‌نام با موفقیت انجام شد! در حال راه‌اندازی حساب شما...'
              : 'Account created and signed in! Setting up your workspace...'
          );
          setTimeout(() => {
            onAuthSuccess();
          }, 300);
        } else if (data.user && !data.session) {
          // If Confirm email is still ON in Supabase, do NOT log in and do NOT show email confirmation waiting message
          setErrorMsg(
            language === 'fa'
              ? 'حساب کاربری در Supabase ایجاد شد، اما نشست ورود صادر نشد؛ تنظیم "Confirm email" در داشبورد Supabase هنوز فعال است. برای ورود مستقیم، مالک پروژه باید گزینه Confirm email را در داشبورد Supabase غیرفعال کند.'
              : 'Account was created in Supabase, but no active session was returned because "Confirm email" is still enabled in the Supabase dashboard. To allow direct signup, disable Confirm email in your Supabase Auth settings.'
          );
        }
      } else if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
        if (error) throw error;
        setSuccessMsg(
          language === 'fa'
            ? 'دستورالعمل بازیابی رمز عبور به ایمیل شما ارسال شد.'
            : 'Password reset link sent to your email.'
        );
      }
    } catch (err: any) {
      setErrorMsg(formatAuthError(err, language as 'fa' | 'en'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-between bg-[var(--background)] text-[var(--foreground)] transition-colors">
      {/* Top Navigation Strip */}
      <header className="w-full border-b border-slate-800/80 px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold font-mono">
            TJ
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-100 flex items-center gap-2">
              TradeJournal
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                PRO
              </span>
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              {language === 'fa' ? 'پلتفرم تخصصی ژورنال‌نویسی و بازبینی معاملات' : 'Professional Trading Journal & Analytics'}
            </p>
          </div>
        </div>

        {/* Language & Theme Controls */}
        <div className="flex items-center gap-2">
          {/* Language Switch */}
          <button
            onClick={() => setLanguage(language === 'en' ? 'fa' : 'en')}
            title={language === 'en' ? 'تغییر به فارسی' : 'Switch to English'}
            aria-label="Change Language"
            className="flex items-center gap-1 px-2.5 py-1 text-xs text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800/80 border border-slate-800 transition-colors"
          >
            <Globe className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono text-[11px] font-bold">{language === 'en' ? 'FA' : 'EN'}</span>
          </button>

          {/* Theme Toggle */}
          <button
            onClick={onToggleTheme}
            title={currentTheme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
            aria-label="Toggle Theme"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800/80 border border-slate-800 transition-colors"
          >
            {currentTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Authentication Container */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 sm:p-8 shadow-xl backdrop-blur-xs animate-in fade-in duration-200">
          {/* Heading */}
          <div className="text-center mb-6">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 mb-3">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-slate-100 tracking-tight">
              {mode === 'signin'
                ? (language === 'fa' ? 'ورود به حساب کاربری' : 'Sign In to Your Account')
                : mode === 'signup'
                ? (language === 'fa' ? 'ایجاد حساب کاربری جدید' : 'Create Your Account')
                : (language === 'fa' ? 'بازیابی رمز عبور' : 'Reset Your Password')}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {language === 'fa'
                ? 'پایگاه داده ابری امن متصل به حساب‌های معاملاتی شما'
                : 'Secure cloud database connected to your trading accounts'}
            </p>
          </div>

          {/* Mode Switch Tabs */}
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 mb-6 font-medium text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-1.5 rounded-lg transition-colors text-center ${
                mode === 'signin'
                  ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {language === 'fa' ? 'ورود' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-1.5 rounded-lg transition-colors text-center ${
                mode === 'signup'
                  ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {language === 'fa' ? 'ثبت‌نام' : 'Sign Up'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-1.5 rounded-lg transition-colors text-center ${
                mode === 'reset'
                  ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {language === 'fa' ? 'فراموشی رمز' : 'Reset'}
            </button>
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 flex items-start gap-2.5 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <div className="flex-1 leading-relaxed">{errorMsg}</div>
            </div>
          )}

          {/* Success Message */}
          {successMsg && (
            <div className="mb-4 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex items-start gap-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
              <div className="flex-1 leading-relaxed">{successMsg}</div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {language === 'fa' ? 'نام تریدر / نام کامل' : 'Trader Name / Full Name'}
                </label>
                <div className="relative">
                  <User className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={traderName}
                    onChange={(e) => setTraderName(e.target.value)}
                    placeholder={language === 'fa' ? 'علی محمدی' : 'John Doe'}
                    className="w-full ps-9 pe-3 py-2 text-xs rounded-xl border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {language === 'fa' ? 'آدرس ایمیل' : 'Email Address'}
              </label>
              <div className="relative">
                <Mail className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@example.com"
                  dir="ltr"
                  className="w-full ps-9 pe-3 py-2 text-xs font-mono rounded-xl border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none transition-colors"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {language === 'fa' ? 'رمز عبور' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-500" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    dir="ltr"
                    className="w-full ps-9 pe-3 py-2 text-xs font-mono rounded-xl border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <span>{language === 'fa' ? 'در حال ارسال اطلاعات...' : 'Processing...'}</span>
              ) : (
                <>
                  <span>
                    {mode === 'signin'
                      ? (language === 'fa' ? 'ورود به حساب' : 'Sign In')
                      : mode === 'signup'
                      ? (language === 'fa' ? 'ایجاد حساب کاربری' : 'Create Account')
                      : (language === 'fa' ? 'ارسال لینک بازیابی' : 'Send Reset Link')}
                  </span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </>
              )}
            </button>
          </form>

          {/* Footer Info */}
          <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <Database className="h-3 w-3 text-emerald-400" />
              <span>Supabase Cloud RLS</span>
            </span>
            <span>v2.4 PostgreSQL</span>
          </div>
        </div>
      </main>

      {/* Footer copyright */}
      <footer className="w-full py-3 px-4 text-center text-[11px] text-slate-500 border-t border-slate-800/60">
        TradeJournal Platform · All rights reserved
      </footer>
    </div>
  );
};
