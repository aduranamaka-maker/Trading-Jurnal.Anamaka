import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  Mail,
  Lock,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Globe,
  Sun,
  Moon,
  Database,
  ChevronDown,
  Check,
} from 'lucide-react';
import { supabase, isSupabaseConfigured, getSupabaseConfigState } from '../lib/supabase';
import { useTranslation, SUPPORTED_LANGUAGES, Language } from '../i18n';
import { en } from '../i18n/locales/en';
import { fa } from '../i18n/locales/fa';

interface AuthPageProps {
  onAuthSuccess: () => void;
  currentTheme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export function formatAuthError(
  error: any,
  tOrLang: ((keyPath: string) => string) | Language | string = 'en'
): string {
  const t: (key: string) => string =
    typeof tOrLang === 'function'
      ? tOrLang
      : (keyPath: string) => {
          const dict = tOrLang === 'fa' ? fa : en;
          const parts = keyPath.split('.');
          let val: any = dict;
          for (const p of parts) {
            val = val?.[p];
          }
          return typeof val === 'string' ? val : keyPath;
        };

  const msg = (error?.message || '').toLowerCase();
  const code = (error?.code || '').toLowerCase();

  if (
    msg.includes('user already registered') ||
    msg.includes('already registered') ||
    msg.includes('email address is already registered') ||
    code === 'user_already_exists'
  ) {
    return t('auth.errors.alreadyRegistered');
  }
  if (
    msg.includes('invalid login credentials') ||
    msg.includes('invalid_grant') ||
    code === 'invalid_credentials'
  ) {
    return t('auth.errors.invalidCredentials');
  }
  if (
    msg.includes('password should be at least') ||
    msg.includes('password is too short') ||
    msg.includes('weak password') ||
    code === 'weak_password'
  ) {
    return t('auth.errors.weakPassword');
  }
  if (
    msg.includes('unable to validate email') ||
    msg.includes('invalid email') ||
    msg.includes('valid email') ||
    code === 'validation_failed'
  ) {
    return t('auth.errors.invalidEmail');
  }
  if (msg.includes('email not confirmed') || code === 'email_not_confirmed') {
    return t('auth.errors.notConfirmed');
  }
  if (
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('over_email_send_rate_limit') ||
    code === 'over_email_send_rate_limit'
  ) {
    return t('auth.errors.rateLimit');
  }
  if (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed')
  ) {
    return t('auth.errors.networkError');
  }
  if (
    msg.includes('invalid api key') ||
    msg.includes('apikey') ||
    msg.includes('jwt')
  ) {
    return t('auth.errors.keyInvalid') || t('auth.errors.generalError');
  }

  return error?.message || t('auth.errors.generalError');
}

export const AuthPage: React.FC<AuthPageProps> = ({
  onAuthSuccess,
  currentTheme,
  onToggleTheme,
}) => {
  const { t, language, setLanguage, isRTL } = useTranslation();
  const configState = getSupabaseConfigState();
  const isConfigured = configState.status === 'ready';

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [traderName, setTraderName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const currentLangInfo =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setIsLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return; // Prevent double submit

    if (!isConfigured || !supabase) {
      setErrorMsg(configState.detail || t('auth.errors.notConfigured'));
      return;
    }

    const cleanEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setErrorMsg(t('auth.errors.invalidEmail'));
      return;
    }

    if (mode !== 'reset' && (!password || password.length < 6)) {
      setErrorMsg(t('auth.errors.weakPassword'));
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) throw error;

        if (data?.session && data?.user) {
          setSuccessMsg(t('common.success'));
          setTimeout(() => {
            onAuthSuccess();
          }, 300);
        } else {
          throw new Error('No session returned from login');
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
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

        // If auto-confirm is enabled, session is granted immediately
        if (data.session && data.user) {
          setSuccessMsg(t('auth.signUpSuccess'));
          setTimeout(() => {
            onAuthSuccess();
          }, 400);
        } else if (data.user && !data.session) {
          // Email confirmation is required by Supabase project settings
          // NOTE: This is a SUCCESSFUL registration, not an error!
          setSuccessMsg(t('auth.signUpSuccessEmailSent'));
          setTimeout(() => {
            setMode('signin');
          }, 4000);
        } else {
          setSuccessMsg(t('auth.signUpSuccess'));
          setTimeout(() => {
            onAuthSuccess();
          }, 400);
        }
      } else if (mode === 'reset') {
        const redirectUrl = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: redirectUrl,
        });
        if (error) throw error;
        setSuccessMsg(t('auth.resetPasswordSuccess'));
      }
    } catch (err: any) {
      setErrorMsg(formatAuthError(err, t));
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
              {t('app.name')}
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                PRO
              </span>
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              {t('app.tagline')}
            </p>
          </div>
        </div>

        {/* Language & Theme Controls */}
        <div className="flex items-center gap-2">
          {/* 5-Language Dropdown */}
          <div className="relative" ref={langMenuRef}>
            <button
              onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
              title={t('header.language')}
              aria-label={t('header.language')}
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
            title={currentTheme === 'dark' ? t('header.switchToLight') : t('header.switchToDark')}
            aria-label="Toggle Theme"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800/80 border border-slate-800 transition-colors cursor-pointer"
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
                ? t('auth.signInTitle')
                : mode === 'signup'
                ? t('auth.signUpTitle')
                : t('auth.resetTitle')}
            </h2>
            <div className="flex items-center justify-center gap-1.5 mt-1.5 text-xs">
              {isConfigured ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>zodviluhritleedbqmmw · Cloud</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  <span>Config Missing (.env.local)</span>
                </span>
              )}
            </div>
          </div>

          {/* Unconfigured Alert Banner */}
          {!isConfigured && (
            <div className="mb-5 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-300 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                <div className="space-y-1">
                  <p className="font-semibold">{t('auth.configIncomplete')}</p>
                  <p className="text-[11px] text-amber-300/80 leading-relaxed font-mono">
                    {configState.detail}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Mode Switch Tabs */}
          <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 mb-6 font-medium text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-1.5 rounded-lg transition-colors text-center cursor-pointer ${
                mode === 'signin'
                  ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('auth.signInButton')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-1.5 rounded-lg transition-colors text-center cursor-pointer ${
                mode === 'signup'
                  ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('auth.signUpButton')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-1.5 rounded-lg transition-colors text-center cursor-pointer ${
                mode === 'reset'
                  ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('auth.forgotPassword')}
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
                  {t('auth.traderNameLabel')}
                </label>
                <div className="relative">
                  <User className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={traderName}
                    onChange={(e) => setTraderName(e.target.value)}
                    placeholder="Trader"
                    className="w-full ps-9 pe-3 py-2 text-xs rounded-xl border border-slate-800 bg-slate-950 text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none transition-colors"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('auth.emailLabel')}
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
                  {t('auth.passwordLabel')}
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
                <span>{t('auth.processing')}</span>
              ) : (
                <>
                  <span>
                    {mode === 'signin'
                      ? t('auth.signInButton')
                      : mode === 'signup'
                      ? t('auth.signUpButton')
                      : t('auth.resetPasswordButton')}
                  </span>
                  <ArrowRight className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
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
            <span>PostgreSQL</span>
          </div>
        </div>
      </main>

      {/* Footer copyright */}
      <footer className="w-full py-3 px-4 text-center text-[11px] text-slate-500 border-t border-slate-800/60">
        {t('app.name')} · {t('app.allRightsReserved')}
      </footer>
    </div>
  );
};
