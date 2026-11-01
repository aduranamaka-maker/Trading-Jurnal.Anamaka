import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { SubscriptionPlan, SubscriptionPlanId, SubscriptionOrder, OrderStatus } from '../types';

export const DEFAULT_TRX_WALLET = 'TV7dotD2SuDbYGSzyUQnZGwzx4LLK948iq';

export const ADMIN_EMAILS = ['aduranamaka@gmail.com'];

export const CANONICAL_PLANS: SubscriptionPlan[] = [
  {
    id: '1_month',
    name: 'اشتراک ۱ ماهه',
    durationMonths: 1,
    priceTrx: 39,
    equivalentMonthlyTrx: 39,
    savingsPercent: 0,
    isBestValue: false,
    features: [
      'دسترسی کامل به ثبت نامحدود معاملات',
      'مدیریت چند حساب معاملاتی و بروکری',
      'تحلیل پیشرفته سود، زیان و نرخ برد (Win Rate)',
      'پشتیبانی استاندارد',
    ],
  },
  {
    id: '3_months',
    name: 'اشتراک ۳ ماهه',
    durationMonths: 3,
    priceTrx: 109,
    equivalentMonthlyTrx: 36.33,
    savingsPercent: 7,
    isBestValue: false,
    features: [
      'همه امکانات پلن ۱ ماهه',
      'صرفه‌جویی ۸ TRX نسبت به تمدید ماهانه',
      'تقویم تعاملی PnL و آنالیز ژورنال',
      'پشتیبانی در اولویت',
    ],
  },
  {
    id: '1_year',
    name: 'اشتراک ۱ ساله',
    durationMonths: 12,
    priceTrx: 350,
    equivalentMonthlyTrx: 29.17,
    savingsPercent: 25,
    isBestValue: true,
    features: [
      'دسترسی نامحدود ۳۶۵ روزه به کلیه امکانات پلتفرم',
      'صرفه‌جویی چشمگیر ۱۱۸ TRX (۲۵٪ تخفیف کل)',
      'محیط بازپخش گذشته بازار (Candle Replay)',
      'اتصال و همگام‌سازی اکسپرت MT5 EA',
      'پشتیبانی اختصاصی VIP',
    ],
  },
];

const LOCAL_STORAGE_ORDERS_KEY = 'tradejournal_subscription_orders_v1';

class SubscriptionService {
  private memoryOrders: SubscriptionOrder[] = [];

  private getFallbackOrders(): SubscriptionOrder[] {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const stored = localStorage.getItem(LOCAL_STORAGE_ORDERS_KEY);
        if (stored) return JSON.parse(stored);
      } catch {
        // fallback to memory
      }
    }
    return this.memoryOrders;
  }

  private saveFallbackOrders(orders: SubscriptionOrder[]) {
    this.memoryOrders = orders;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.setItem(LOCAL_STORAGE_ORDERS_KEY, JSON.stringify(orders));
      } catch {
        // ignore
      }
    }
  }

  /**
   * Retrieves active subscription plans.
   */
  async getPlans(): Promise<SubscriptionPlan[]> {
    if (isSupabaseConfigured() && supabase) {
      try {
        const { data, error } = await supabase
          .from('subscription_plans')
          .select('*')
          .eq('is_active', true)
          .order('duration_months', { ascending: true });

        if (!error && data && data.length > 0) {
          return data.map((row: any) => {
            const canonical = CANONICAL_PLANS.find((p) => p.id === row.id);
            return {
              id: row.id as SubscriptionPlanId,
              name: row.name || canonical?.name || row.id,
              durationMonths: row.duration_months,
              priceTrx: Number(row.price_trx),
              equivalentMonthlyTrx: Number(row.equivalent_monthly_trx),
              savingsPercent: row.savings_percent || 0,
              isBestValue: Boolean(row.is_best_value),
              features: canonical?.features || [
                'دسترسی کامل به ثبت معاملات',
                'تحلیل پیشرفته و تقویم ژورنال',
              ],
            };
          });
        }
      } catch {
        // Fallback to canonical
      }
    }
    return CANONICAL_PLANS;
  }

  /**
   * Retrieves active TRON receiving wallet address.
   */
  async getReceivingWallet(): Promise<string> {
    if (isSupabaseConfigured() && supabase) {
      try {
        const { data, error } = await supabase
          .from('payment_settings')
          .select('value')
          .eq('key', 'default_trx_wallet')
          .maybeSingle();

        if (!error && data?.value) {
          return data.value.trim();
        }
      } catch {
        // Fallback to default
      }
    }
    return DEFAULT_TRX_WALLET;
  }

  /**
   * Checks if user has admin privileges.
   */
  async checkIsAdmin(user?: { id: string; email?: string } | null): Promise<boolean> {
    if (!user) return false;
    if (user.email && ADMIN_EMAILS.includes(user.email.toLowerCase())) {
      return true;
    }

    if (isSupabaseConfigured() && supabase) {
      try {
        const { data } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        if (data?.role === 'admin') {
          return true;
        }
      } catch {
        // Fallback to email check
      }
    }

    return false;
  }

  /**
   * Creates a new subscription order with server-verified plan pricing.
   */
  async createOrder(
    planId: SubscriptionPlanId,
    user: { id: string; email?: string }
  ): Promise<SubscriptionOrder> {
    const plans = await this.getPlans();
    const selectedPlan = plans.find((p) => p.id === planId) || CANONICAL_PLANS.find((p) => p.id === planId);
    if (!selectedPlan) {
      throw new Error('پلن اشتراک نامعتبر است.');
    }

    const walletAddress = await this.getReceivingWallet();

    // Unique order ID format: ORD-YYYYMMDD-XXXX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const orderId = `ORD-${dateStr}-${randSuffix}`;

    const newOrder: SubscriptionOrder = {
      id: orderId,
      userId: user.id,
      userEmail: user.email,
      planId: selectedPlan.id,
      planName: selectedPlan.name,
      durationMonths: selectedPlan.durationMonths,
      priceTrx: selectedPlan.priceTrx,
      walletAddress,
      status: 'pending_payment',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured() && supabase) {
      try {
        const { error } = await supabase.from('subscription_orders').insert({
          id: newOrder.id,
          user_id: newOrder.userId,
          user_email: newOrder.userEmail,
          plan_id: newOrder.planId,
          plan_name: newOrder.planName,
          duration_months: newOrder.durationMonths,
          price_trx: newOrder.priceTrx,
          wallet_address: newOrder.walletAddress,
          status: newOrder.status,
          created_at: newOrder.createdAt,
          updated_at: newOrder.updatedAt,
        });

        if (error) {
          console.warn('Could not insert order into Supabase, storing in local fallback:', error.message);
        }
      } catch (err: any) {
        console.warn('Supabase order insert error, using fallback:', err?.message);
      }
    }

    // Always preserve in local fallback cache as well
    const fallbackList = this.getFallbackOrders();
    fallbackList.unshift(newOrder);
    this.saveFallbackOrders(fallbackList);

    return newOrder;
  }

  /**
   * Submits TXID for an order, validates uniqueness, and transitions status to pending_review.
   */
  async submitTxid(
    orderId: string,
    txid: string,
    userId: string
  ): Promise<SubscriptionOrder> {
    const cleanTxid = txid.trim();

    if (!cleanTxid) {
      throw new Error('لطفاً هش تراکنش (TXID) را وارد کنید.');
    }

    if (cleanTxid.length < 16) {
      throw new Error('شناسه تراکنش وارد شده (TXID) بسیار کوتاه و نامعتبر است.');
    }

    // 1. Check for duplicate TXID across all orders in Supabase
    if (isSupabaseConfigured() && supabase) {
      try {
        const { data: dupCheck } = await supabase
          .from('subscription_orders')
          .select('id, txid')
          .eq('txid', cleanTxid)
          .maybeSingle();

        if (dupCheck && dupCheck.id !== orderId) {
          throw new Error('این شناسه تراکنش (TXID) قبلاً برای سفارش دیگری ثبت شده است. لطفاً TXID معتبر و اختصاصی همین واریز را ارسال کنید.');
        }
      } catch (e: any) {
        if (e.message && e.message.includes('قبلاً برای سفارش دیگری')) {
          throw e;
        }
      }
    }

    // Also check duplicate in fallback store
    const fallbackList = this.getFallbackOrders();
    const localDup = fallbackList.find((o) => o.txid === cleanTxid && o.id !== orderId);
    if (localDup) {
      throw new Error('این شناسه تراکنش (TXID) قبلاً برای سفارش دیگری ثبت شده است.');
    }

    const now = new Date().toISOString();

    // 2. Update order in Supabase
    let updatedOrder: SubscriptionOrder | null = null;
    if (isSupabaseConfigured() && supabase) {
      try {
        const { data, error } = await supabase
          .from('subscription_orders')
          .update({
            txid: cleanTxid,
            status: 'pending_review',
            txid_submitted_at: now,
            updated_at: now,
          })
          .eq('id', orderId)
          .eq('user_id', userId)
          .select()
          .single();

        if (!error && data) {
          updatedOrder = {
            id: data.id,
            userId: data.user_id,
            userEmail: data.user_email,
            planId: data.plan_id as SubscriptionPlanId,
            planName: data.plan_name,
            durationMonths: data.duration_months,
            priceTrx: Number(data.price_trx),
            walletAddress: data.wallet_address,
            txid: data.txid,
            status: data.status as OrderStatus,
            rejectionReason: data.rejection_reason || undefined,
            createdAt: data.created_at,
            txidSubmittedAt: data.txid_submitted_at || undefined,
            reviewedAt: data.reviewed_at || undefined,
            reviewedBy: data.reviewed_by || undefined,
            updatedAt: data.updated_at,
          };
        }
      } catch (err: any) {
        console.warn('Supabase txid update failed, using fallback:', err?.message);
      }
    }

    // Update in fallback store
    const idx = fallbackList.findIndex((o) => o.id === orderId && o.userId === userId);
    if (idx !== -1) {
      fallbackList[idx] = {
        ...fallbackList[idx],
        txid: cleanTxid,
        status: 'pending_review',
        txidSubmittedAt: now,
        updatedAt: now,
      };
      this.saveFallbackOrders(fallbackList);
      if (!updatedOrder) {
        updatedOrder = fallbackList[idx];
      }
    }

    if (!updatedOrder) {
      throw new Error('سفارش مورد نظر یافت نشد یا شما دسترسی به ویرایش آن را ندارید.');
    }

    return updatedOrder;
  }

  /**
   * Cancels/deletes a pending order so the user is not stuck on awaiting payment.
   */
  async cancelOrder(orderId: string, userId: string): Promise<boolean> {
    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase
          .from('subscription_orders')
          .delete()
          .eq('id', orderId)
          .eq('user_id', userId);
      } catch (err) {
        console.warn('Error deleting order from Supabase:', err);
      }
    }

    const fallbackList = this.getFallbackOrders();
    const updated = fallbackList.filter((o) => !(o.id === orderId && o.userId === userId));
    this.saveFallbackOrders(updated);
    return true;
  }

  /**
   * Retrieves orders for the current user.
   */
  async getUserOrders(userId: string): Promise<SubscriptionOrder[]> {
    if (isSupabaseConfigured() && supabase) {
      try {
        const { data, error } = await supabase
          .from('subscription_orders')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (!error && data && data.length > 0) {
          return data.map((d: any) => ({
            id: d.id,
            userId: d.user_id,
            userEmail: d.user_email,
            planId: d.plan_id as SubscriptionPlanId,
            planName: d.plan_name,
            durationMonths: d.duration_months,
            priceTrx: Number(d.price_trx),
            walletAddress: d.wallet_address,
            txid: d.txid || undefined,
            status: d.status as OrderStatus,
            rejectionReason: d.rejection_reason || undefined,
            createdAt: d.created_at,
            txidSubmittedAt: d.txid_submitted_at || undefined,
            reviewedAt: d.reviewed_at || undefined,
            reviewedBy: d.reviewed_by || undefined,
            updatedAt: d.updated_at,
          }));
        }
      } catch {
        // fallback
      }
    }

    return this.getFallbackOrders().filter((o) => o.userId === userId);
  }

  /**
   * Retrieves a single order by ID.
   */
  async getOrderById(orderId: string, userId?: string): Promise<SubscriptionOrder | null> {
    if (isSupabaseConfigured() && supabase) {
      try {
        let query = supabase.from('subscription_orders').select('*').eq('id', orderId);
        if (userId) {
          const isAdmin = await this.checkIsAdmin({ id: userId });
          if (!isAdmin) {
            query = query.eq('user_id', userId);
          }
        }
        const { data, error } = await query.maybeSingle();

        if (!error && data) {
          return {
            id: data.id,
            userId: data.user_id,
            userEmail: data.user_email,
            planId: data.plan_id as SubscriptionPlanId,
            planName: data.plan_name,
            durationMonths: data.duration_months,
            priceTrx: Number(data.price_trx),
            walletAddress: data.wallet_address,
            txid: data.txid || undefined,
            status: data.status as OrderStatus,
            rejectionReason: data.rejection_reason || undefined,
            createdAt: data.created_at,
            txidSubmittedAt: data.txid_submitted_at || undefined,
            reviewedAt: data.reviewed_at || undefined,
            reviewedBy: data.reviewed_by || undefined,
            updatedAt: data.updated_at,
          };
        }
      } catch {
        // fallback
      }
    }

    const local = this.getFallbackOrders().find((o) => o.id === orderId);
    if (local) {
      if (userId && local.userId !== userId) {
        const isAdmin = await this.checkIsAdmin({ id: userId });
        if (!isAdmin) return null;
      }
      return local;
    }
    return null;
  }

  /**
   * Admin: Retrieves all orders across all users with verification.
   */
  async getAllOrdersForAdmin(adminUser: { id: string; email?: string }): Promise<SubscriptionOrder[]> {
    const isAdmin = await this.checkIsAdmin(adminUser);
    if (!isAdmin) {
      throw new Error('دسترسی غیرمجاز: فقط مدیران به این بخش دسترسی دارند.');
    }

    if (isSupabaseConfigured() && supabase) {
      try {
        const { data, error } = await supabase
          .from('subscription_orders')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data && data.length > 0) {
          return data.map((d: any) => ({
            id: d.id,
            userId: d.user_id,
            userEmail: d.user_email,
            planId: d.plan_id as SubscriptionPlanId,
            planName: d.plan_name,
            durationMonths: d.duration_months,
            priceTrx: Number(d.price_trx),
            walletAddress: d.wallet_address,
            txid: d.txid || undefined,
            status: d.status as OrderStatus,
            rejectionReason: d.rejection_reason || undefined,
            createdAt: d.created_at,
            txidSubmittedAt: d.txid_submitted_at || undefined,
            reviewedAt: d.reviewed_at || undefined,
            reviewedBy: d.reviewed_by || undefined,
            updatedAt: d.updated_at,
          }));
        }
      } catch (err: any) {
        console.warn('Supabase admin orders query failed, falling back to local cache:', err?.message);
      }
    }

    return this.getFallbackOrders();
  }

  /**
   * Admin: Approves or Rejects a payment review.
   */
  async reviewOrder(
    orderId: string,
    action: 'approve' | 'reject',
    reason: string | undefined,
    adminUser: { id: string; email?: string }
  ): Promise<SubscriptionOrder> {
    const isAdmin = await this.checkIsAdmin(adminUser);
    if (!isAdmin) {
      throw new Error('دسترسی غیرمجاز: عملیات بررسی پرداخت فقط توسط مدیر مجاز است.');
    }

    if (action === 'reject' && (!reason || !reason.trim())) {
      throw new Error('لطفاً دلیل رد پرداخت را مشخص کنید.');
    }

    const newStatus: OrderStatus = action === 'approve' ? 'approved' : 'rejected';
    const cleanReason = action === 'reject' ? reason?.trim() || null : null;
    const now = new Date().toISOString();

    let updatedOrder: SubscriptionOrder | null = null;

    if (isSupabaseConfigured() && supabase) {
      try {
        const { data, error } = await supabase
          .from('subscription_orders')
          .update({
            status: newStatus,
            rejection_reason: cleanReason,
            reviewed_at: now,
            reviewed_by: adminUser.id,
            updated_at: now,
          })
          .eq('id', orderId)
          .select()
          .single();

        if (!error && data) {
          updatedOrder = {
            id: data.id,
            userId: data.user_id,
            userEmail: data.user_email,
            planId: data.plan_id as SubscriptionPlanId,
            planName: data.plan_name,
            durationMonths: data.duration_months,
            priceTrx: Number(data.price_trx),
            walletAddress: data.wallet_address,
            txid: data.txid || undefined,
            status: data.status as OrderStatus,
            rejectionReason: data.rejection_reason || undefined,
            createdAt: data.created_at,
            txidSubmittedAt: data.txid_submitted_at || undefined,
            reviewedAt: data.reviewed_at || undefined,
            reviewedBy: data.reviewed_by || undefined,
            updatedAt: data.updated_at,
          };
        }
      } catch (err: any) {
        console.warn('Supabase order review update failed:', err?.message);
      }
    }

    // Update in fallback store
    const fallbackList = this.getFallbackOrders();
    const idx = fallbackList.findIndex((o) => o.id === orderId);
    if (idx !== -1) {
      fallbackList[idx] = {
        ...fallbackList[idx],
        status: newStatus,
        rejectionReason: cleanReason || undefined,
        reviewedAt: now,
        reviewedBy: adminUser.id,
        updatedAt: now,
      };
      this.saveFallbackOrders(fallbackList);
      if (!updatedOrder) {
        updatedOrder = fallbackList[idx];
      }
    }

    if (!updatedOrder) {
      throw new Error('سفارش مورد نظر جهت بروزرسانی وضعیت یافت نشد.');
    }

    return updatedOrder;
  }
}

export const subscriptionService = new SubscriptionService();
