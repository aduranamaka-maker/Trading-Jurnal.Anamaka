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
  
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
        // If there's an active pending order, we can offer to view it
        if (!activeOrder && orders.length > 0 && orders[0].status !== 'approved') {
          // Keep activeOrder null unless explicitly selected, or leave for user to choose
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در بارگذاری اطلاعات پلن‌ها.');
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
      setErrorMsg('برای ثبت سفارش لطفاً ابتدا وارد حساب کاربری خود شوید.');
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
      // refresh user orders list
      const orders = await subscriptionService.getUserOrders(currentUser.id);
      setUserOrders(orders);
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در ثبت سفارش جدید.');
    } finally {
      setCreatingOrder(false);
    }
  };

  // Handle TXID submission
  const handleSubmitTxid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !currentUser?.id) return;

    if (!txidInput.trim()) {
      setErrorMsg('لطفاً شناسه تراکنش (TXID) ارسال‌شده در شبکه ترون را وارد کنید.');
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
      setSuccessMsg('شناسه تراکنش با موفقیت ثبت شد و سفارش در وضعیت «در انتظار بررسی» قرار گرفت.');
      const orders = await subscriptionService.getUserOrders(currentUser.id);
      setUserOrders(orders);
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در ثبت شناسه تراکنش.');
    } finally {
      setSubmittingTxid(false);
    }
  };

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'pending_payment':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="h-3.5 w-3.5" />
            <span>در انتظار پرداخت</span>
          </span>
        );
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            <span>در انتظار بررسی مدیر</span>
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>تأیید شده</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="h-3.5 w-3.5" />
            <span>رد شده</span>
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-full w-full bg-[var(--background)] text-[var(--foreground)] p-4 sm:p-6 lg:p-8 space-y-8 animate-in fade-in duration-200">
      {/* Top Banner & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {language === 'fa' ? 'ارتقای حساب معاملاتی' : 'Subscription Plans'}
            </span>
            {isAdmin && onNavigateToAdmin && (
              <button
                onClick={onNavigateToAdmin}
                className="px-2 py-0.5 rounded text-[11px] font-medium bg-purple-500/10 text-purple-300 border border-purple-500/30 hover:bg-purple-500/20 transition-colors"
              >
                ورود به پنل بررسی پرداخت‌ها (مدیر)
              </button>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-100">
            {activeOrder ? 'جزئیات سفارش و پرداخت' : 'انتخاب پلن اشتراک'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl leading-relaxed">
            {activeOrder
              ? 'تراکنش خود را با مبلغ مشخص‌شده روی شبکه ترون ارسال کرده و هش تراکنش (TXID) را جهت بررسی وارد کنید.'
              : 'برای ارتقای محیط کاربری و استفاده نامحدود از امکانات ژورنال، یکی از پلن‌های زیر را انتخاب کنید.'}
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
            <span>مشاهده همه پلن‌ها</span>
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
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <span className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                    شناسه یکتای سفارش
                  </span>
                  <div className="font-mono text-base font-bold text-slate-200 mt-0.5">
                    {activeOrder.id}
                  </div>
                </div>
                <div>{getStatusBadge(activeOrder.status)}</div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 block mb-1">پلن انتخابی</span>
                  <span className="font-semibold text-slate-200">{activeOrder.planName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">مدت اعتبار</span>
                  <span className="font-semibold text-slate-200">
                    {activeOrder.durationMonths === 1
                      ? '۱ ماه (۳۰ روز)'
                      : activeOrder.durationMonths === 3
                      ? '۳ ماه (۹۰ روز)'
                      : '۱ سال (۳۶۵ روز)'}
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-slate-400 block mb-1">مبلغ پرداختی</span>
                  <span className="font-mono text-base font-bold text-emerald-400">
                    {activeOrder.priceTrx} TRX
                  </span>
                </div>
              </div>

              {/* Network Instructions Notice */}
              <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs leading-relaxed space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <Info className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>دستورالعمل مهم واریز شبکه TRON (TRC20):</span>
                </div>
                <p className="text-[11px] text-amber-300/90 pr-5">
                  لطفاً مبلغ دقیق <strong className="font-mono">{activeOrder.priceTrx} TRX</strong> را منحصراً
                  از طریق شبکه <strong className="font-semibold">TRON (TRC20)</strong> به آدرس کیف پول زیر
                  انتقال دهید. انتقال روی سایر شبکه‌ها یا ارسال مبالغ مغایر قابل رهگیری نخواهد بود.
                </p>
              </div>

              {/* Rejection Notice if rejected */}
              {activeOrder.status === 'rejected' && activeOrder.rejectionReason && (
                <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5 text-rose-400">
                    <XCircle className="h-4 w-4" />
                    <span>علت رد سفارش توسط مدیر:</span>
                  </div>
                  <p className="text-slate-200 pr-5 text-[11px] leading-relaxed">
                    {activeOrder.rejectionReason}
                  </p>
                  <p className="text-slate-400 pr-5 text-[10px]">
                    می‌توانید پس از اصلاح، مجدداً شناسه تراکنش صحیح را ثبت کنید.
                  </p>
                </div>
              )}
            </div>

            {/* TXID Submission Box */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                <CreditCard className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  ثبت هش تراکنش (TXID)
                </h3>
              </div>

              {activeOrder.status === 'approved' ? (
                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-center space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
                  <p className="text-sm font-semibold text-emerald-300">
                    این سفارش با موفقیت توسط مدیر تأیید شده است.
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
                      <span>تراکنش شما در حال بررسی توسط مدیر است</span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      شناسه تراکنش ارسال شده است. پس از بررسی دستی وضعیت روی بلاکچین ترون، سفارش شما به‌روزرسانی
                      خواهد شد.
                    </p>
                    <div className="pt-2 font-mono text-xs text-slate-300 break-all bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                      <span className="text-slate-500 block text-[10px] mb-0.5">TXID ثبت شده:</span>
                      {activeOrder.txid}
                    </div>
                  </div>

                  {/* Allow updating TXID if previously entered incorrectly */}
                  <details className="text-xs text-slate-400 cursor-pointer">
                    <summary className="hover:text-slate-200 transition-colors">
                      نیاز به ویرایش یا ارسال مجدد TXID دارید؟
                    </summary>
                    <form onSubmit={handleSubmitTxid} className="mt-3 space-y-3 pt-2">
                      <input
                        type="text"
                        value={txidInput}
                        onChange={(e) => setTxidInput(e.target.value)}
                        placeholder="شناسه تراکنش جدید (TXID)"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submittingTxid}
                        className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                      >
                        {submittingTxid ? 'در حال ارسال...' : 'به‌روزرسانی TXID'}
                      </button>
                    </form>
                  </details>
                </div>
              ) : (
                <form onSubmit={handleSubmitTxid} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      هش تراکنش (TXID) <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={txidInput}
                      onChange={(e) => setTxidInput(e.target.value)}
                      placeholder="مثال: 7f3b8a1c9e... یا شناسه ۶۴ کاراکتری ترون"
                      required
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none tracking-wider placeholder:tracking-normal placeholder:font-sans placeholder:text-slate-600"
                    />
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      پس از انتقال وجه از کیف پول خود (تراست ولت، ترون لینک، نوبیتکس یا صرافی)، شناسه تراکنش را اینجا وارد کنید.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={submittingTxid || !txidInput.trim()}
                    className="w-full py-3 px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submittingTxid ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>در حال بررسی و ثبت...</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        <span>ارسال پرداخت برای بررسی</span>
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
                اسکن و واریز سریع با QR Code
              </h3>
              <p className="text-xs text-slate-400 mb-5">
                کیف پول مقصد در شبکه TRON (TRC20)
              </p>

              <TronQrCode address={activeOrder.walletAddress || receivingWallet} size={210} />

              <div className="mt-6 pt-5 border-t border-slate-800 w-full text-[11px] text-slate-400 space-y-2 text-right">
                <div className="flex items-center gap-2 text-slate-300 font-medium">
                  <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>واریز بدون کارمزد اضافی از طرف پلتفرم</span>
                </div>
                <div className="flex items-center gap-2 text-slate-300 font-medium">
                  <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>تأیید دستی و فعال‌سازی سریع پس از بررسی</span>
                </div>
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
              const isSelected = selectedPlanId === plan.id;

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
                      <span>به‌صرفه‌ترین انتخاب (۲۵٪ تخفیف کل)</span>
                    </div>
                  )}

                  <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Plan Duration Title */}
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="text-base font-bold text-slate-100">{plan.name}</h2>
                        {plan.savingsPercent > 0 && !plan.isBestValue && (
                          <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                            {plan.savingsPercent}٪ صرفه‌جویی
                          </span>
                        )}
                      </div>

                      {/* Pricing block */}
                      <div className="mb-6">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono text-3xl sm:text-4xl font-extrabold text-slate-50 tracking-tight">
                            {plan.priceTrx}
                          </span>
                          <span className="text-sm font-semibold text-emerald-400 font-mono">TRX</span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 font-mono">
                          <span>معادل ماهانه:</span>
                          <strong className="text-slate-300 font-bold">{plan.equivalentMonthlyTrx} TRX / ماه</strong>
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
                            <span>در حال ایجاد سفارش...</span>
                          </>
                        ) : (
                          <>
                            <span>انتخاب پلن</span>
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
                    تاریخچه سفارش‌های اشتراک شما
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-mono">
                  {userOrders.length} سفارش
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 px-3 font-medium">شناسه سفارش</th>
                      <th className="py-2.5 px-3 font-medium">پلن</th>
                      <th className="py-2.5 px-3 font-medium">مبلغ</th>
                      <th className="py-2.5 px-3 font-medium">وضعیت</th>
                      <th className="py-2.5 px-3 font-medium">هش تراکنش (TXID)</th>
                      <th className="py-2.5 px-3 font-medium">تاریخ</th>
                      <th className="py-2.5 px-3 font-medium text-left">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {userOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-3 text-slate-200 font-bold">{ord.id}</td>
                        <td className="py-3 px-3 font-sans text-slate-300">{ord.planName}</td>
                        <td className="py-3 px-3 text-emerald-400 font-bold">{ord.priceTrx} TRX</td>
                        <td className="py-3 px-3 font-sans">{getStatusBadge(ord.status)}</td>
                        <td className="py-3 px-3 text-slate-400 text-[11px] max-w-[160px] truncate">
                          {ord.txid ? ord.txid : <span className="text-slate-600 font-sans">ثبت نشده</span>}
                        </td>
                        <td className="py-3 px-3 text-slate-400 text-[11px]">
                          {new Date(ord.createdAt).toLocaleDateString('fa-IR')}
                        </td>
                        <td className="py-3 px-3 text-left font-sans">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveOrder(ord);
                              setTxidInput(ord.txid || '');
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                          >
                            مشاهده جزئیات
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
