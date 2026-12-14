import React, { useState } from 'react';
import { X, Lock, Mail, User, AlertCircle, CheckCircle2, ArrowRight, ShieldCheck } from 'lucide-react';
import {
  supabase,
  isSupabaseConfigured,
  getSupabaseConfigState,
  signInAcrossServers,
  signUpOnLeastLoadedServer,
  resetPasswordAcrossServers,
} from '../../lib/supabase';
import { formatAuthError } from '../../pages/AuthPage';
import { useTranslation } from '../../i18n';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
}) => {
  const { t, isRTL } = useTranslation();
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [traderName, setTraderName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const isConfigured = isSupabaseConfigured();

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (!isConfigured || !supabase) {
      const configState = getSupabaseConfigState();
      setErrorMsg(
        configState.detail ||
        t('auth.errors.notConfigured')
      );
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
        const { data, error } = await signInAcrossServers(cleanEmail, password);
        if (error) throw error;
        if (data?.session && data?.user) {
          setSuccessMsg(t('common.success'));
          setTimeout(() => {
            onAuthSuccess();
            onClose();
          }, 600);
        } else {
          throw new Error(t('auth.noSessionReturned'));
        }
      } else if (mode === 'signup') {
        const { data, error } = await signUpOnLeastLoadedServer(cleanEmail, password, {
          full_name: traderName.trim() || 'Trader',
        });
        if (error) throw error;
        if (data?.session && data?.user) {
          setSuccessMsg(t('auth.signUpSuccess'));
          setTimeout(() => {
            onAuthSuccess();
            onClose();
          }, 800);
        } else {
          setSuccessMsg(t('auth.signUpSuccessEmailSent'));
          setTimeout(() => {
            setMode('signin');
            setSuccessMsg(null);
          }, 3500);
        }
      } else if (mode === 'reset') {
        const redirectUrl = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
        const { error } = await resetPasswordAcrossServers(cleanEmail, redirectUrl);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[#252833] bg-[#181A21] p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#252833]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#DFE5EB] font-sans">
                {mode === 'signin'
                  ? t('auth.signInTitle')
                  : mode === 'signup'
                  ? t('auth.signUpTitle')
                  : t('auth.resetTitle')}
              </h2>
              <p className="text-xs text-[#98A1AD]">
                {isConfigured ? t('auth.cloudPersistence') : t('header.demoMode')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Unconfigured Alert / Instructions */}
        {!isConfigured ? (
          <div className="mt-4 p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
              <div>
                <p className="font-semibold text-[#DFE5EB]">{t('auth.unconfiguredTitle')}</p>
                <p className="text-[#98A1AD] mt-1 leading-relaxed">
                  {t('auth.unconfiguredDesc')}
                </p>
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between">
              <span className="text-[11px] text-[#98A1AD]">{t('auth.runningSafelyIn')}</span>
              <span className="text-xs font-mono font-medium text-[#EF233C] bg-[#EF233C]/10 px-2 py-0.5 rounded border border-[#EF233C]/25">
                {t('auth.localStorageMode')}
              </span>
            </div>

            <button
              onClick={onClose}
              className="w-full mt-2 py-2 text-xs font-medium text-[#DFE5EB] bg-[#20232C] hover:bg-[#252833] rounded-lg transition-colors cursor-pointer"
            >
              {t('auth.continueDemoMode')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleAuth} className="mt-4 space-y-4 text-xs">
            {errorMsg && (
              <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#EF233C]" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>{successMsg}</span>
              </div>
            )}

            {mode === 'signup' && (
              <div>
                <label className="block text-[#C8D0DA] mb-1 font-medium">
                  {t('auth.traderNameLabel')}
                </label>
                <div className="relative">
                  <User className="absolute start-3 top-2.5 h-3.5 w-3.5 text-[#6C7482]" />
                  <input
                    type="text"
                    required
                    value={traderName}
                    onChange={(e) => setTraderName(e.target.value)}
                    placeholder={t('auth.traderPlaceholder')}
                    className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] ps-9 pe-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[#C8D0DA] mb-1 font-medium">
                {t('auth.emailLabel')}
              </label>
              <div className="relative">
                <Mail className="absolute start-3 top-2.5 h-3.5 w-3.5 text-[#6C7482]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@example.com"
                  dir="ltr"
                  className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] ps-9 pe-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[#C8D0DA] font-medium">{t('auth.passwordLabel')}</label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => setMode('reset')}
                      className="text-[11px] text-[#EF233C] hover:underline cursor-pointer"
                    >
                      {t('auth.forgotPassword')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute start-3 top-2.5 h-3.5 w-3.5 text-[#6C7482]" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    dir="ltr"
                    className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] ps-9 pe-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <span>{t('auth.processing')}</span>
              ) : mode === 'signin' ? (
                <>
                  <span>{t('auth.signInButton')}</span>
                  <ArrowRight className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
                </>
              ) : mode === 'signup' ? (
                <>
                  <span>{t('auth.signUpButton')}</span>
                  <ArrowRight className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
                </>
              ) : (
                <span>{t('auth.resetPasswordButton')}</span>
              )}
            </button>

            {/* Switch mode links */}
            <div className="text-center pt-2 text-xs text-[#98A1AD]">
              {mode === 'signin' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="text-[#EF233C] hover:underline font-medium cursor-pointer"
                >
                  {t('auth.dontHaveAccount')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="text-[#EF233C] hover:underline font-medium cursor-pointer"
                >
                  {t('auth.alreadyHaveAccount')}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
