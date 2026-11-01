import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Check,
  AlertTriangle,
  ArrowRight,
  Clock,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ChevronLeft,
  Sparkles,
  CreditCard,
  RefreshCw,
  Info,
  Copy,
  Trash2,
} from 'lucide-react';
import { subscriptionService, CANONICAL_PLANS } from '../services/subscriptionService';
import { SubscriptionPlan, SubscriptionPlanId, SubscriptionOrder, OrderStatus } from '../types';
import { TronQrCode } from '../components/subscription/TronQrCode';
import { useTranslation } from '../i18n';

interface SubscriptionPageProps {
  currentUser: any;
  onNavigateToAdmin?: () => void;
  isAdmin?: boolean;
}

export const SubscriptionPage: React.FC<SubscriptionPageProps> = ({
  currentUser,
  onNavigateToAdmin,
  isAdmin = false,
}) => {
  const { t, language, isRTL } = useTranslation();

  const [plans, setPlans] = useState<SubscriptionPlan[]>(CANONICAL_PLANS);
  const [receivingWallet, setReceivingWallet] = useState<string>('TV7dotD2SuDbYGSzyUQnZGwzx4LLK948iq');
  const [activeOrder, setActiveOrder] = useState<SubscriptionOrder | null>(null);
  const [userOrders, setUserOrders] = useState<SubscriptionOrder[]>([]);
  
  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>('1_year');
  const [txidInput, setTxidInput] = useState<string>('');
  const [submittingTxid, setSubmittingTxid] = useState(false);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [walletCopied, setWalletCopied] = useState(false);
  
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Helper for localized plan name
  const getLocalizedPlanName = (planId: string, fallbackName?: string) => {
    if (planId === '1_month') return t('subscription.plan1Month');
    if (planId === '3_months') return t('subscription.plan3Months');
    if (planId === '1_year') return t('subscription.plan1Year');
    return fallbackName || planId;
  };

  // Helper for localized duration
  const getLocalizedDuration = (months: number) => {
    if (months === 1) return t('subscription.plan1Month');
    if (months === 3) return t('subscription.plan3Months');
    return t('subscription.plan1Year');
  };

  // Load plans, wallet, and user's orders
  const loadSubscriptionData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [fetchedPlans, wallet] = await Promise.all([
        subscriptionService.getPlans(),
        subscriptionService.getReceivingWallet(),
      ]);
      setPlans(fetchedPlans);
      setReceivingWallet(wallet);

      if (currentUser?.id) {
        const orders = await subscriptionService.getUserOrders(currentUser.id);
        setUserOrders(orders);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || t('subscription.errorLoadingPlans'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubscriptionData();
  }, [currentUser?.id]);

  // Handle plan selection & order creation
  const handleSelectPlan = async (planId: SubscriptionPlanId) => {
    if (!currentUser?.id) {
      setErrorMsg(t('subscription.requireAuthNotice'));
      return;
    }

    setCreatingOrder(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const newOrder = await subscriptionService.createOrder(planId, {
        id: currentUser.id,
        email: currentUser.email,
      });
      setActiveOrder(newOrder);
      setTxidInput('');
      const orders = await subscriptionService.getUserOrders(currentUser.id);
      setUserOrders(orders);
    } catch (err: any) {
      setErrorMsg(err?.message || t('subscription.errorCreatingOrder'));
    } finally {
      setCreatingOrder(false);
    }
  };

  // Handle TXID submission
  const handleSubmitTxid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !currentUser?.id) return;

    if (!txidInput.trim()) {
      setErrorMsg(t('subscription.enterTxidPrompt'));
      return;
    }

    setSubmittingTxid(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const updated = await subscriptionService.submitTxid(
        activeOrder.id,
        txidInput.trim(),
        currentUser.id
      );
      setActiveOrder(updated);
      setSuccessMsg(t('subscription.txidSuccessNotice'));
      const orders = await subscriptionService.getUserOrders(currentUser.id);
      setUserOrders(orders);
    } catch (err: any) {
      setErrorMsg(err?.message || t('subscription.errorSubmittingTxid'));
    } finally {
      setSubmittingTxid(false);
    }
  };

  const [cancellingOrder, setCancellingOrder] = useState(false);

  const handleCancelOrder = async () => {
    if (!activeOrder || !currentUser?.id) return;
    setCancellingOrder(true);
    try {
      await subscriptionService.cancelOrder(activeOrder.id, currentUser.id);
      setActiveOrder(null);
      const orders = await subscriptionService.getUserOrders(currentUser.id);
      setUserOrders(orders);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error cancelling order');
    } finally {
      setCancellingOrder(false);
    }
  };

  const handleCopyWallet = (addr: string) => {
    try {
      navigator.clipboard.writeText(addr);
      setWalletCopied(true);
      setTimeout(() => setWalletCopied(false), 2000);
    } catch {}
  };

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'pending_payment':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{t('subscription.pendingPayment')}</span>
          </span>
        );
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>{t('subscription.pendingReview')}</span>
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{t('subscription.approved')}</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{t('subscription.rejected')}</span>
          </span>
        );
      default:
        return null;
    }
  };

  const formatDate = (isoString: string) => {
    try {
      const localeMap: Record<string, string> = {
        fa: 'fa-IR',
        ar: 'ar-EG',
        'zh-CN': 'zh-CN',
        fr: 'fr-FR',
        en: 'en-US',
      };
      return new Date(isoString).toLocaleDateString(localeMap[language] || 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return isoString.slice(0, 10);
    }
  };

  return (
    <div className="min-h-full w-full bg-[var(--background)] text-[var(--foreground)] p-4 sm:p-6 lg:p-8 space-y-8 animate-in fade-in duration-200">
      {/* Top Banner & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {t('subscription.upgradeAccount')}
            </span>
            {isAdmin && onNavigateToAdmin && (
              <button
                onClick={onNavigateToAdmin}
                className="px-2 py-0.5 rounded text-[11px] font-medium bg-purple-500/10 text-purple-300 border border-purple-500/30 hover:bg-purple-500/20 transition-colors cursor-pointer"
              >
                {t('subscription.adminPanelButton')}
              </button>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-100">
            {activeOrder ? t('subscription.orderDetailsTitle') : t('subscription.selectPlanTitle')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl leading-relaxed">
            {activeOrder
              ? t('subscription.orderDetailsSubtitle')
              : t('subscription.selectPlanSubtitle')}
          </p>
        </div>

        {activeOrder && (
          <button
            onClick={() => {
              setActiveOrder(null);
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className="self-start sm:self-auto flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
          >
            <ChevronLeft className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
            <span>{t('subscription.viewAllPlans')}</span>
          </button>
        )}
      </div>

      {/* Global Alert Notification */}
      {errorMsg && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs leading-relaxed flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1">{errorMsg}</div>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs leading-relaxed flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="flex-1">{successMsg}</div>
        </div>
      )}

      {/* VIEW A: ORDER DETAILS & PAYMENT FLOW */}
      {activeOrder ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Order Invoice & Payment Form */}
          <div className="lg:col-span-7 space-y-6">
            {/* Order Summary Card */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                    {t('subscription.uniqueOrderId')}
                  </span>
                  <div className="font-mono text-base font-bold text-slate-200 mt-0.5">
                    {activeOrder.id}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(activeOrder.status)}
                  <button
                    type="button"
                    disabled={cancellingOrder}
                    onClick={handleCancelOrder}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-medium transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{cancellingOrder ? t('common.loading') : (t('subscription.cancelOrder') || 'لغو پرداخت')}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 block mb-1">{t('subscription.planDetails')}</span>
                  <span className="font-semibold text-slate-200">
                    {getLocalizedPlanName(activeOrder.planId, activeOrder.planName)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">{t('subscription.duration')}</span>
                  <span className="font-semibold text-slate-200">
                    {getLocalizedDuration(activeOrder.durationMonths)}
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-slate-400 block mb-1">{t('subscription.planAmount')}</span>
                  <span className="font-mono text-base font-bold text-emerald-400">
                    {activeOrder.priceTrx} {t('subscription.trxUnit')}
                  </span>
                </div>
              </div>

              {/* Network Instructions Notice */}
              <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs leading-relaxed space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Info className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>{t('subscription.tronNetworkWarning')}</span>
                </div>
                <p className="text-[11px] text-amber-300/90">
                  {t('subscription.depositNotice')}
                </p>
              </div>

              {/* Rejection Notice if rejected */}
              {activeOrder.status === 'rejected' && activeOrder.rejectionReason && (
                <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5 text-rose-400">
                    <XCircle className="h-4 w-4" />
                    <span>{t('adminOrders.rejectionReasonLabel')}:</span>
                  </div>
                  <p className="text-slate-200 text-[11px] leading-relaxed">
                    {activeOrder.rejectionReason}
                  </p>
                </div>
              )}
            </div>

            {/* Wallet Address & Copy Box */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
              <label className="block text-xs font-semibold text-slate-200">
                {t('subscription.receivingWalletLabel')}
              </label>
              <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-950 border border-slate-800">
                <span className="font-mono text-xs text-emerald-400 break-all select-all flex-1">
                  {activeOrder.walletAddress || receivingWallet}
                </span>
                <button
                  onClick={() => handleCopyWallet(activeOrder.walletAddress || receivingWallet)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0 cursor-pointer"
                >
                  {walletCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>{t('subscription.walletCopied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-slate-400" />
                      <span>{t('subscription.copyWallet')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* TXID Submission Box */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                <CreditCard className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  {t('subscription.txidInputLabel')}
                </h3>
              </div>

              {activeOrder.status === 'approved' ? (
                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-center space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
                  <p className="text-sm font-semibold text-emerald-300">
                    {t('adminOrders.approvedBanner')}
                  </p>
                  {activeOrder.txid && (
                    <div className="font-mono text-xs text-slate-400 truncate mt-1">
                      TXID: {activeOrder.txid}
                    </div>
                  )}
                </div>
              ) : activeOrder.status === 'pending_review' ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-blue-500/20 bg-blue-500/5 space-y-2">
                    <div className="flex items-center gap-2 text-blue-400 font-semibold text-xs">
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>{t('subscription.pendingReview')}</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {t('subscription.txidSuccessNotice')}
                    </p>
                    <div className="pt-2 font-mono text-xs text-slate-300 break-all bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                      <span className="text-slate-500 block text-[10px] mb-0.5">
                        {t('subscription.submittedTxidStatus')}:
                      </span>
                      {activeOrder.txid}
                    </div>
                  </div>

                  {/* Allow updating TXID if previously entered incorrectly */}
                  <details className="text-xs text-slate-400 cursor-pointer">
                    <summary className="hover:text-slate-200 transition-colors">
                      {t('adminOrders.reviewModalSubtitle')}
                    </summary>
                    <form onSubmit={handleSubmitTxid} className="mt-3 space-y-3 pt-2">
                      <input
                        type="text"
                        value={txidInput}
                        onChange={(e) => setTxidInput(e.target.value)}
                        placeholder={t('subscription.txidInputPlaceholder')}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submittingTxid}
                        className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        {submittingTxid ? t('subscription.submittingTxid') : t('subscription.submitTxidButton')}
                      </button>
                    </form>
                  </details>
                </div>
              ) : (
                <form onSubmit={handleSubmitTxid} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      {t('subscription.txidInputLabel')} <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={txidInput}
                      onChange={(e) => setTxidInput(e.target.value)}
                      placeholder={t('subscription.txidInputPlaceholder')}
                      required
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none tracking-wider placeholder:tracking-normal placeholder:font-sans placeholder:text-slate-600"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingTxid || !txidInput.trim()}
                    className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submittingTxid ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>{t('subscription.submittingTxid')}</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        <span>{t('subscription.submitTxidButton')}</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Right Column: QR Code & Wallet Address Display */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 flex flex-col items-center text-center">
              <h3 className="text-sm font-semibold text-slate-200 mb-1">
                {t('subscription.scanToPay')}
              </h3>
              <p className="text-xs text-slate-400 mb-5">
                TRON (TRC20)
              </p>

              <TronQrCode address={activeOrder.walletAddress || receivingWallet} size={210} />

              {/* Payment Guide */}
              <div className="mt-6 pt-5 border-t border-slate-800 w-full text-[11px] text-slate-400 space-y-2 text-start">
                <div className="font-semibold text-slate-300 mb-2">
                  {t('subscription.paymentGuideTitle')}
                </div>
                <p>{t('subscription.guideStep1')}</p>
                <p>{t('subscription.guideStep2')}</p>
                <p>{t('subscription.guideStep3')}</p>
                <p>{t('subscription.guideStep4')}</p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW B: THREE SUBSCRIPTION PLANS CARDS */
        <div className="space-y-12">
          {/* Plans Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {plans.map((plan) => {
              const isYearly = plan.id === '1_year';

              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col justify-between rounded-2xl border transition-all duration-200 overflow-hidden ${
                    plan.isBestValue || isYearly
                      ? 'border-emerald-500/60 bg-gradient-to-b from-emerald-950/20 via-slate-900/60 to-slate-900/80 shadow-xl shadow-emerald-950/20 md:-translate-y-1.5'
                      : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                  }`}
                >
                  {/* Subtle Best Value Badge */}
                  {plan.isBestValue && (
                    <div className="w-full bg-emerald-500 text-slate-950 text-center py-1.5 px-4 text-[11px] font-bold tracking-wide flex items-center justify-center gap-1.5 shadow-xs">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{t('subscription.bestValueBadge')}</span>
                    </div>
                  )}

                  <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Plan Duration Title */}
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="text-base font-bold text-slate-100">
                          {getLocalizedPlanName(plan.id, plan.name)}
                        </h2>
                        {plan.savingsPercent > 0 && !plan.isBestValue && (
                          <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                            {t('subscription.savings', { percent: plan.savingsPercent })}
                          </span>
                        )}
                      </div>

                      {/* Pricing block */}
                      <div className="mb-6">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono text-3xl sm:text-4xl font-extrabold text-slate-50 tracking-tight">
                            {plan.priceTrx}
                          </span>
                          <span className="text-sm font-semibold text-emerald-400 font-mono">
                            {t('subscription.trxUnit')}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 font-mono">
                          <span>{t('subscription.monthlyEquivalent', { amount: plan.equivalentMonthlyTrx })}</span>
                        </div>
                      </div>

                      {/* Feature Bullet Points */}
                      <div className="space-y-3 pt-4 border-t border-slate-800/80 mb-6">
                        {plan.features.map((feat, i) => (
                          <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                            <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => handleSelectPlan(plan.id)}
                        disabled={creatingOrder}
                        className={`w-full py-3 px-4 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer ${
                          plan.isBestValue
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-[0.99]'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 hover:border-slate-600'
                        }`}
                      >
                        {creatingOrder ? (
                          <>
                            <RefreshCw className="h-4 w-4 animate-spin" />
                            <span>{t('common.loading')}</span>
                          </>
                        ) : (
                          <>
                            <span>{t('subscription.selectPlanButton')}</span>
                            <ArrowRight className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* User's Order History Table */}
          {userOrders.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-slate-400" />
                  <h3 className="text-sm font-semibold text-slate-200">
                    {t('subscription.orderHistoryTitle')}
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-mono">
                  {userOrders.length} {t('common.trades')}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 px-3 font-medium text-start">{t('adminOrders.tableOrderId')}</th>
                      <th className="py-2.5 px-3 font-medium text-start">{t('adminOrders.tablePlan')}</th>
                      <th className="py-2.5 px-3 font-medium text-start">{t('adminOrders.tableAmount')}</th>
                      <th className="py-2.5 px-3 font-medium text-start">{t('adminOrders.tableStatus')}</th>
                      <th className="py-2.5 px-3 font-medium text-start">{t('adminOrders.tableTxid')}</th>
                      <th className="py-2.5 px-3 font-medium text-start">{t('adminOrders.tableCreated')}</th>
                      <th className="py-2.5 px-3 font-medium text-start">{t('adminOrders.tableActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {userOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-3 text-slate-200 font-bold">{ord.id}</td>
                        <td className="py-3 px-3 font-sans text-slate-300">
                          {getLocalizedPlanName(ord.planId, ord.planName)}
                        </td>
                        <td className="py-3 px-3 text-emerald-400 font-bold">
                          {ord.priceTrx} {t('subscription.trxUnit')}
                        </td>
                        <td className="py-3 px-3 font-sans">{getStatusBadge(ord.status)}</td>
                        <td className="py-3 px-3 text-slate-400 text-[11px] max-w-[160px] truncate">
                          {ord.txid ? ord.txid : <span className="text-slate-600 font-sans">—</span>}
                        </td>
                        <td className="py-3 px-3 text-slate-400 text-[11px]">
                          {formatDate(ord.createdAt)}
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveOrder(ord);
                              setTxidInput(ord.txid || '');
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                          >
                            {t('trades.review')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
