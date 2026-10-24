import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  Filter,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  X,
  FileText,
  User,
  ArrowRight,
  ChevronLeft,
} from 'lucide-react';
import { subscriptionService } from '../services/subscriptionService';
import { SubscriptionOrder, OrderStatus } from '../types';
import { useTranslation } from '../i18n';

interface AdminOrdersPageProps {
  currentUser: any;
  onBackToUserView: () => void;
}

export const AdminOrdersPage: React.FC<AdminOrdersPageProps> = ({
  currentUser,
  onBackToUserView,
}) => {
  const { t, language, isRTL } = useTranslation();

  const [orders, setOrders] = useState<SubscriptionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected order for detailed modal
  const [selectedOrder, setSelectedOrder] = useState<SubscriptionOrder | null>(null);

  // Action states
  const [rejectingOrder, setRejectingOrder] = useState<SubscriptionOrder | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [copiedTxid, setCopiedTxid] = useState<string | null>(null);

  // Load orders & verify admin status
  const loadAdminOrders = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (!currentUser?.id) {
        setIsAdmin(false);
        return;
      }

      const adminAllowed = await subscriptionService.checkIsAdmin(currentUser);
      setIsAdmin(adminAllowed);

      if (!adminAllowed) {
        setErrorMsg('دسترسی غیرمجاز: حساب کاربری شما فاقد دسترسی مدیریتی است.');
        setLoading(false);
        return;
      }

      const allOrders = await subscriptionService.getAllOrdersForAdmin(currentUser);
      setOrders(allOrders);
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در بارگذاری فهرست سفارش‌ها.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminOrders();
  }, [currentUser?.id]);

  // Handle Approve Order
  const handleApprove = async (orderId: string) => {
    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await subscriptionService.reviewOrder(
        orderId,
        'approve',
        undefined,
        currentUser
      );
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(updated);
      }
      setSuccessMsg(`سفارش ${orderId} با موفقیت تأیید شد.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در تأیید سفارش.');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Reject Order (with reason)
  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingOrder) return;

    if (!rejectionReason.trim()) {
      setErrorMsg('وارد کردن دلیل رد سفارش الزامی است.');
      return;
    }

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await subscriptionService.reviewOrder(
        rejectingOrder.id,
        'reject',
        rejectionReason.trim(),
        currentUser
      );
      setOrders((prev) => prev.map((o) => (o.id === rejectingOrder.id ? updated : o)));
      if (selectedOrder?.id === rejectingOrder.id) {
        setSelectedOrder(updated);
      }
      setSuccessMsg(`سفارش ${rejectingOrder.id} رد شد و دلیل آن برای کاربر ثبت گردید.`);
      setRejectingOrder(null);
      setRejectionReason('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'خطا در رد سفارش.');
    } finally {
      setActionLoading(false);
    }
  };

  // Copy TXID helper
  const handleCopyTxid = (txid: string) => {
    navigator.clipboard.writeText(txid);
    setCopiedTxid(txid);
    setTimeout(() => setCopiedTxid(null), 2000);
  };

  // Filtered orders
  const filteredOrders = orders.filter((ord) => {
    if (statusFilter !== 'all' && ord.status !== statusFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      const matchId = ord.id.toLowerCase().includes(query);
      const matchEmail = (ord.userEmail || '').toLowerCase().includes(query);
      const matchTxid = (ord.txid || '').toLowerCase().includes(query);
      const matchPlan = ord.planName.toLowerCase().includes(query);
      return matchId || matchEmail || matchTxid || matchPlan;
    }
    return true;
  });

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'pending_payment':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3" />
            <span>در انتظار پرداخت</span>
          </span>
        );
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <RefreshCw className="h-3 w-3 animate-spin" />
            <span>در انتظار بررسی</span>
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="h-3 w-3" />
            <span>تأیید شده</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="h-3 w-3" />
            <span>رد شده</span>
          </span>
        );
      default:
        return null;
    }
  };

  // Access Denied Screen
  if (isAdmin === false) {
    return (
      <div className="min-h-full w-full flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-lg font-bold text-slate-100">دسترسی به بخش مدیریت محدود است</h2>
        <p className="text-xs text-slate-400 max-w-md leading-relaxed">
          تنها حساب‌های کاربری مجاز با نقش مدیر امکان مشاهده سفارش‌ها و تأیید پرداخت‌ها را دارند.
        </p>
        <button
          onClick={onBackToUserView}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
        >
          بازگشت به برنامه
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-full w-full bg-[var(--background)] text-[var(--foreground)] p-4 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-md flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>پنل اختصاصی مدیریت</span>
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-100">
            بررسی پرداخت‌ها و سفارش‌های اشتراک
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            مشاهده، جستجو و تأیید یا رد تراکنش‌های TRX واریزشده توسط کاربران
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadAdminOrders}
            className="p-2 rounded-xl border border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-slate-300 text-xs transition-colors cursor-pointer"
            title="به‌روزرسانی فهرست"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={onBackToUserView}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-800 bg-slate-900/60 hover:bg-slate-800 text-xs font-medium text-slate-300 transition-colors cursor-pointer"
          >
            <ChevronLeft className={`h-4 w-4 ${isRTL ? 'rotate-180' : ''}`} />
            <span>بازگشت به پلن‌ها</span>
          </button>
        </div>
      </div>

      {/* Global Alerts */}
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

      {/* Filters & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو با شناسه سفارش، ایمیل، یا هش TXID..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950/80 pr-10 pl-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:border-purple-500 focus:outline-none"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs font-medium">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === 'all'
                ? 'bg-purple-600 text-white border-purple-500'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            همه ({orders.length})
          </button>
          <button
            onClick={() => setStatusFilter('pending_review')}
            className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === 'pending_review'
                ? 'bg-blue-600 text-white border-blue-500'
                : 'bg-slate-900/60 border-slate-800 text-blue-400 hover:bg-blue-500/10'
            }`}
          >
            در انتظار بررسی ({orders.filter((o) => o.status === 'pending_review').length})
          </button>
          <button
            onClick={() => setStatusFilter('approved')}
            className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === 'approved'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-slate-900/60 border-slate-800 text-emerald-400 hover:bg-emerald-500/10'
            }`}
          >
            تأیید شده ({orders.filter((o) => o.status === 'approved').length})
          </button>
          <button
            onClick={() => setStatusFilter('rejected')}
            className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === 'rejected'
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-slate-900/60 border-slate-800 text-rose-400 hover:bg-rose-500/10'
            }`}
          >
            رد شده ({orders.filter((o) => o.status === 'rejected').length})
          </button>
          <button
            onClick={() => setStatusFilter('pending_payment')}
            className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              statusFilter === 'pending_payment'
                ? 'bg-amber-600 text-white border-amber-500'
                : 'bg-slate-900/60 border-slate-800 text-amber-400 hover:bg-amber-500/10'
            }`}
          >
            در انتظار پرداخت ({orders.filter((o) => o.status === 'pending_payment').length})
          </button>
        </div>
      </div>

      {/* Orders Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">شناسه سفارش</th>
                <th className="py-3 px-4 font-semibold">کاربر / ایمیل</th>
                <th className="py-3 px-4 font-semibold">پلن</th>
                <th className="py-3 px-4 font-semibold">مبلغ مورد انتظار</th>
                <th className="py-3 px-4 font-semibold">TXID ارسالی</th>
                <th className="py-3 px-4 font-semibold">تاریخ سفارش / ارسال</th>
                <th className="py-3 px-4 font-semibold">وضعیت</th>
                <th className="py-3 px-4 font-semibold text-left">عملیات مدیریت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 font-sans">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto text-purple-400 mb-2" />
                    <span>در حال بارگذاری اطلاعات سفارش‌ها...</span>
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 font-sans">
                    هیچ سفارشی مطابق فیلترهای انتخابی یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-800/40 transition-colors">
                    {/* Order ID */}
                    <td className="py-3 px-4 font-bold text-slate-200">
                      <button
                        onClick={() => setSelectedOrder(ord)}
                        className="hover:underline text-purple-300 text-right cursor-pointer"
                      >
                        {ord.id}
                      </button>
                    </td>

                    {/* User */}
                    <td className="py-3 px-4 font-sans text-slate-300">
                      <div className="truncate max-w-[170px]" title={ord.userEmail || ord.userId}>
                        {ord.userEmail || `${ord.userId.slice(0, 8)}...`}
                      </div>
                    </td>

                    {/* Plan */}
                    <td className="py-3 px-4 font-sans text-slate-300 font-medium">
                      {ord.planName}
                    </td>

                    {/* Amount */}
                    <td className="py-3 px-4 text-emerald-400 font-bold">
                      {ord.priceTrx} TRX
                    </td>

                    {/* TXID */}
                    <td className="py-3 px-4">
                      {ord.txid ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            className="font-mono text-[11px] text-slate-300 max-w-[120px] truncate select-all"
                            title={ord.txid}
                          >
                            {ord.txid}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyTxid(ord.txid!)}
                            className="p-1 text-slate-400 hover:text-slate-100 rounded"
                            title="کپی TXID"
                          >
                            {copiedTxid === ord.txid ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                          <a
                            href={`https://tronscan.org/#/transaction/${ord.txid}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1 text-slate-400 hover:text-cyan-400 rounded"
                            title="بررسی در TronScan"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      ) : (
                        <span className="text-slate-600 font-sans text-[11px]">هنوز ثبت نشده</span>
                      )}
                    </td>

                    {/* Dates */}
                    <td className="py-3 px-4 font-sans text-[11px] text-slate-400">
                      <div>ثبت: {new Date(ord.createdAt).toLocaleDateString('fa-IR')}</div>
                      {ord.txidSubmittedAt && (
                        <div className="text-slate-500">
                          ارسال: {new Date(ord.txidSubmittedAt).toLocaleDateString('fa-IR')}
                        </div>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4 font-sans">{getStatusBadge(ord.status)}</td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-left font-sans">
                      <div className="flex items-center justify-end gap-1.5">
                        {ord.status === 'pending_review' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApprove(ord.id)}
                              disabled={actionLoading}
                              className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-600/90 hover:bg-emerald-500 text-white transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              تأیید
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingOrder(ord);
                                setRejectionReason('');
                              }}
                              disabled={actionLoading}
                              className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-600/90 hover:bg-rose-500 text-white transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              رد
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(ord)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                          >
                            مشاهده جزئیات
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DETAIL MODAL */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0F172A] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-purple-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  جزئیات کامل سفارش {selectedOrder.id}
                </h3>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-slate-500 block mb-1">شناسه سفارش</span>
                  <span className="font-mono font-bold text-slate-200">{selectedOrder.id}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">وضعیت سفارش</span>
                  <div>{getStatusBadge(selectedOrder.status)}</div>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">کاربر</span>
                  <span className="font-sans text-slate-200">{selectedOrder.userEmail || selectedOrder.userId}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">پلن اشتراک</span>
                  <span className="font-sans text-slate-200 font-bold">{selectedOrder.planName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">مبلغ پرداختی</span>
                  <span className="font-mono text-base font-bold text-emerald-400">
                    {selectedOrder.priceTrx} TRX
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block mb-1">مدت زمان</span>
                  <span className="font-sans text-slate-200">{selectedOrder.durationMonths} ماه</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800">
                <span className="text-slate-500 block mb-1">کیف پول دریافت TRX</span>
                <span className="font-mono text-[11px] text-slate-300 select-all block bg-slate-950 p-2 rounded-lg border border-slate-800 break-all">
                  {selectedOrder.walletAddress}
                </span>
              </div>

              <div className="pt-2">
                <span className="text-slate-500 block mb-1">هش تراکنش (TXID)</span>
                {selectedOrder.txid ? (
                  <div className="flex items-center gap-2 bg-slate-950 p-2 rounded-lg border border-slate-800">
                    <span className="font-mono text-[11px] text-slate-200 break-all flex-1 select-all">
                      {selectedOrder.txid}
                    </span>
                    <a
                      href={`https://tronscan.org/#/transaction/${selectedOrder.txid}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-cyan-400 hover:text-cyan-300 p-1"
                      title="مشاهده در TronScan"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>
                ) : (
                  <span className="text-slate-600 italic">کاربر هنوز هش تراکنش را ثبت نکرده است.</span>
                )}
              </div>

              {selectedOrder.rejectionReason && (
                <div className="pt-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300">
                  <span className="font-bold block mb-1">علت رد پرداخت:</span>
                  <p className="text-slate-200 text-[11px] leading-relaxed">
                    {selectedOrder.rejectionReason}
                  </p>
                </div>
              )}

              {/* Action Buttons inside detail modal */}
              {selectedOrder.status === 'pending_review' && (
                <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setRejectingOrder(selectedOrder);
                      setRejectionReason('');
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 transition-colors"
                  >
                    رد پرداخت
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApprove(selectedOrder.id)}
                    className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors"
                  >
                    تأیید پرداخت
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REJECTION REASON PROMPT MODAL */}
      {rejectingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#0F172A] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-rose-950/20">
              <div className="flex items-center gap-2">
                <XCircle className="h-5 w-5 text-rose-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  ثبت دلیل رد سفارش {rejectingOrder.id}
                </h3>
              </div>
              <button
                onClick={() => setRejectingOrder(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRejectSubmit} className="p-6 space-y-4 text-xs">
              <p className="text-slate-300 leading-relaxed">
                لطفاً دلیل رد را به طور شفاف وارد کنید. این دلیل در پنل سفارش کاربر نمایش داده خواهد شد:
              </p>

              <div>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="مثال: هش تراکنش وارد شده در شبکه ترون یافت نشد، یا مبلغ واریزی کمتر از ۳۹ TRX است."
                  required
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200 focus:border-rose-500 focus:outline-none resize-none leading-relaxed"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRejectingOrder(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 transition-colors"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={actionLoading || !rejectionReason.trim()}
                  className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
                >
                  {actionLoading ? 'در حال ثبت...' : 'تأیید رد سفارش'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
