import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  HeartHandshake,
  Maximize2,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  DONATION_CURRENCIES,
  DonationCurrencyId,
  getDonationCurrency,
} from '../config/donation';
import { WalletQrCode } from '../components/support/WalletQrCode';
import { copyTextToClipboard } from '../utils/clipboard';
import { useTranslation } from '../i18n';

interface SupportPageProps {
  onBack: () => void;
}

type SupportStep = 'overview' | 'select-currency' | 'payment';

export const SupportPage: React.FC<SupportPageProps> = ({ onBack }) => {
  const { t, isRTL } = useTranslation();
  const [step, setStep] = useState<SupportStep>('overview');
  const [selectedCurrencyId, setSelectedCurrencyId] = useState<DonationCurrencyId>('usdt');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const [isQrExpanded, setIsQrExpanded] = useState(false);

  const selectedCurrency = getDonationCurrency(selectedCurrencyId);
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const ForwardIcon = isRTL ? ArrowLeft : ArrowRight;

  useEffect(() => {
    if (copyFeedback === 'idle') return;
    const timer = setTimeout(() => setCopyFeedback('idle'), 3000);
    return () => clearTimeout(timer);
  }, [copyFeedback]);

  useEffect(() => {
    if (!isQrExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsQrExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isQrExpanded]);

  const handleSelectCurrency = (currencyId: DonationCurrencyId) => {
    setSelectedCurrencyId(currencyId);
    setCopyFeedback('idle');
    setStep('payment');
  };

  const handleCopyAddress = async () => {
    const ok = await copyTextToClipboard(selectedCurrency.walletAddress);
    setCopyFeedback(ok ? 'copied' : 'error');
  };

  const networkDisplay = t(selectedCurrency.networkLabelKey);
  const currencyDisplay = t(selectedCurrency.displayNameKey);

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-12 animate-in fade-in duration-150">
      {/* Top Contextual Back Navigation */}
      <div className="flex items-center justify-between gap-3">
        {step === 'overview' ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] rounded-lg border border-[#252833] bg-[#161820] hover:bg-[#20232C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BackIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{t('support.backToSettings')}</span>
          </button>
        ) : step === 'select-currency' ? (
          <button
            type="button"
            onClick={() => setStep('overview')}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] rounded-lg border border-[#252833] bg-[#161820] hover:bg-[#20232C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BackIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{t('common.back')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCopyFeedback('idle');
              setStep('select-currency');
            }}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] rounded-lg border border-[#252833] bg-[#161820] hover:bg-[#20232C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BackIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{t('support.backToCurrencies')}</span>
          </button>
        )}

        {step !== 'overview' && (
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-medium text-[#98A1AD] hover:text-[#DFE5EB] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {t('support.backToSettings')}
          </button>
        )}
      </div>

      {/* STEP 1: SUPPORT OVERVIEW */}
      {step === 'overview' && (
        <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4 border-b border-[#252833] pb-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25">
              <HeartHandshake className="h-6 w-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#DFE5EB] text-balance">
                {t('support.pageTitle')}
              </h1>
              <p className="text-xs sm:text-sm text-[#98A1AD]">
                {t('support.subtitle')}
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm text-[#C8D0DA] leading-7">
            <p>{t('support.introParagraph1')}</p>
            <p>{t('support.introParagraph2')}</p>
            <p className="text-[#DFE5EB] font-medium">{t('support.introParagraph3')}</p>
          </div>

          <div className="pt-4 border-t border-[#252833] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <button
              type="button"
              onClick={() => setStep('select-currency')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-xs sm:text-sm font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-xl transition-colors cursor-pointer shadow-[0_2px_12px_rgba(239,35,60,0.3)] whitespace-nowrap shrink-0"
            >
              <span>{t('support.chooseCurrencyCta')}</span>
              <ForwardIcon className="h-4 w-4 shrink-0" />
            </button>

            <span className="text-xs text-[#98A1AD]">
              {t('support.voluntaryFootnote')}
            </span>
          </div>
        </div>
      )}

      {/* STEP 2: CURRENCY SELECTION */}
      {step === 'select-currency' && (
        <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 sm:p-8 space-y-6">
          <div className="border-b border-[#252833] pb-4 space-y-1">
            <h1 className="text-lg sm:text-xl font-bold text-[#DFE5EB]">
              {t('support.selectCurrencyTitle')}
            </h1>
            <p className="text-xs sm:text-sm text-[#98A1AD]">
              {t('support.selectCurrencyDesc')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {DONATION_CURRENCIES.map((currency) => {
              const isUsdt = currency.id === 'usdt';
              return (
                <button
                  key={currency.id}
                  type="button"
                  onClick={() => handleSelectCurrency(currency.id)}
                  className="group flex items-center justify-between gap-4 rounded-xl border border-[#252833] bg-[#0D0E12] hover:border-[#EF233C]/60 p-5 text-start transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-bold ${
                        isUsdt
                          ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25'
                          : 'bg-[#EF233C]/12 text-[#EF233C] border-[#EF233C]/25'
                      }`}
                    >
                      {currency.symbol}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <span className="block text-sm font-semibold text-[#DFE5EB] truncate">
                        {t(currency.displayNameKey)}
                      </span>
                      <div className="flex items-center gap-1.5 text-xs text-[#98A1AD]">
                        <span>{t('support.networkLabel')}:</span>
                        <span className="font-mono text-[#C8D0DA]">
                          {t(currency.networkLabelKey)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <ForwardIcon className="h-4 w-4 text-[#6C7482] group-hover:text-[#EF233C] transition-colors shrink-0" />
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#98A1AD] pt-2 border-t border-[#252833]">
            {t('support.sameAddressNote')}
          </p>
        </div>
      )}

      {/* STEP 3: CURRENCY PAYMENT VIEW */}
      {step === 'payment' && (
        <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 sm:p-8 space-y-6">
          {/* Header with Currency & Network metadata */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252833] pb-4">
            <div className="space-y-1 min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-[#DFE5EB]">
                {currencyDisplay}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#98A1AD]">
                <span>{t('support.networkLabel')}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-[#DFE5EB]">
                  {networkDisplay}
                </span>
              </div>
            </div>

            <span className="font-mono text-sm font-bold text-[#EF233C]">
              {selectedCurrency.symbol}
            </span>
          </div>

          {/* QR + Address Responsive Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* QR Column */}
            <div className="md:col-span-5 flex flex-col items-center justify-center gap-3 py-2">
              <WalletQrCode
                value={selectedCurrency.walletAddress}
                size={196}
                ariaLabel={`${selectedCurrency.symbol} ${networkDisplay} ${selectedCurrency.walletAddress}`}
              />
              <p className="text-xs text-[#98A1AD] text-center">
                {t('support.qrCodeHint')}
              </p>
              <button
                type="button"
                onClick={() => setIsQrExpanded(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#DFE5EB] bg-[#20232C] hover:bg-[#2A2E3A] border border-[#343847] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5 text-[#EF233C] shrink-0" />
                <span>{t('support.enlargeQr')}</span>
              </button>
            </div>

            {/* Wallet Details Column */}
            <div className="md:col-span-7 space-y-4">
              {/* Currency & Network Summary Rows */}
              <div className="divide-y divide-[#252833] border-y border-[#252833] text-xs">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[#98A1AD]">{t('support.currencyLabel')}</span>
                  <span className="font-semibold text-[#DFE5EB]">{currencyDisplay}</span>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-[#98A1AD]">{t('support.networkLabel')}</span>
                  <span className="font-mono font-semibold text-[#DFE5EB]" dir="ltr">
                    {networkDisplay}
                  </span>
                </div>
              </div>

              {/* Wallet Address Display */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#C8D0DA]">
                  {t('support.walletAddressLabel')}
                </label>
                <div
                  dir="ltr"
                  className="rounded-xl border border-[#2D313E] bg-[#0D0E12] px-3.5 py-3 font-mono text-xs sm:text-sm text-[#DFE5EB] select-all break-all leading-relaxed"
                >
                  {selectedCurrency.walletAddress}
                </div>
              </div>

              {/* Copy Action & Feedback */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleCopyAddress}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-xl transition-colors cursor-pointer shadow-[0_2px_10px_rgba(239,35,60,0.28)] whitespace-nowrap"
                  >
                    {copyFeedback === 'copied' ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{t('support.copyAddress')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCopyFeedback('idle');
                      setStep('select-currency');
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] bg-[#20232C] hover:bg-[#2A2E3A] border border-[#343847] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('support.backToCurrencies')}</span>
                  </button>
                </div>

                {copyFeedback === 'copied' && (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('support.addressCopiedMessage')}</span>
                  </div>
                )}

                {copyFeedback === 'error' && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-400"
                  >
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('support.copyFailedMessage')}</span>
                  </div>
                )}
              </div>

              {/* Network Compatibility Notice */}
              <p className="text-[11px] text-[#98A1AD] leading-relaxed pt-1">
                {t('support.networkCompatibilityNote').replace('{network}', networkDisplay)}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[#252833] text-xs text-[#98A1AD]">
            {t('support.voluntaryFootnote')}
          </div>
        </div>
      )}

      {/* ENLARGED QR CODE MODAL */}
      {isQrExpanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="support-qr-modal-title"
          onClick={() => setIsQrExpanded(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#252833] bg-[#181A21] p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header: Currency + Network above QR Code */}
            <div className="flex items-start justify-between gap-3 border-b border-[#252833] pb-3.5">
              <div className="space-y-1 min-w-0">
                <h2 id="support-qr-modal-title" className="text-base font-bold text-[#DFE5EB]">
                  {currencyDisplay}
                </h2>
                <div className="flex items-center gap-2 text-xs text-[#98A1AD]">
                  <span>{t('support.networkLabel')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#DFE5EB]" dir="ltr">
                    {networkDisplay}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsQrExpanded(false)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-lg text-[#98A1AD] hover:text-[#DFE5EB] hover:bg-[#20232C] transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* High-Resolution Crisp QR Code */}
            <div className="flex flex-col items-center gap-3">
              <WalletQrCode
                value={selectedCurrency.walletAddress}
                size={280}
                ariaLabel={`${selectedCurrency.symbol} ${networkDisplay} ${selectedCurrency.walletAddress}`}
              />
              <p className="text-xs text-[#98A1AD] text-center">
                {t('support.qrCodeHint')}
              </p>
            </div>

            {/* Wallet Address Below + Copy */}
            <div className="space-y-3 pt-2 border-t border-[#252833]">
              <div
                dir="ltr"
                className="rounded-xl border border-[#2D313E] bg-[#0D0E12] px-3 py-2.5 font-mono text-xs text-[#DFE5EB] select-all break-all text-center"
              >
                {selectedCurrency.walletAddress}
              </div>

              {copyFeedback === 'copied' && (
                <div
                  role="status"
                  className="flex items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{t('support.addressCopiedMessage')}</span>
                </div>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copyFeedback === 'copied' ? (
                    <Check className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{t('support.copyAddress')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsQrExpanded(false)}
                  className="px-4 py-2.5 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] bg-[#20232C] hover:bg-[#2A2E3A] border border-[#343847] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('common.close')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
