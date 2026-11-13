import { SupabaseClient } from '@supabase/supabase-js';
import { Journal, Trade, TradeEvent, TradeReview, ScreenshotMeta, UserSettings, AccountType, TradeSource, EmotionalTag } from '../types';
import { ITradeRepository } from './tradeRepository';
import { SEED_USER_SETTINGS } from './seedData';
import { calculateTradeRMultiple } from '../utils/calculations';

export interface AccountDashboardStatsRecord {
  userId: string;
  accountId: string;
  count: number;
  openTrades: number;
  closedTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakevenTrades: number;
  winRatePct: number;
  profitFactor: number;
  grossProfitUsd: number;
  grossLossUsd: number;
  balanceUsd: number;
}

export interface MT5ConnectionRecord {
  id: string;
  accountLabel: string;
  mt5AccountNumber?: string;
  brokerServer?: string;
  terminalBuild?: number;
  status: 'DISCONNECTED' | 'CONNECTED' | 'STALE';
  lastSyncAt?: string;
  lastHeartbeatAt?: string;
  createdAt: string;
}

const VALID_ACCOUNT_TYPES: AccountType[] = ['demo', 'live', 'prop_firm', 'other'];

export function sanitizeAccountType(type?: string): AccountType {
  if (!type) return 'prop_firm';
  const lower = type.toLowerCase().trim();
  if (lower === 'prop') return 'prop_firm';
  if (lower === 'real') return 'live';
  if (VALID_ACCOUNT_TYPES.includes(lower as AccountType)) return lower as AccountType;
  return 'other';
}

/**
 * Calculates theoretical PnL in USD based on direction, entry/exit prices, and lots
 */
export function calculateTradeNetPnl(
  direction: 'LONG' | 'SHORT',
  entryPrice: number,
  exitPrice?: number,
  quantity: number = 1.0
): number {
  if (!exitPrice || exitPrice <= 0 || entryPrice <= 0) return 0;
  const diff = direction === 'LONG' ? exitPrice - entryPrice : entryPrice - exitPrice;
  const multiplier = entryPrice < 25 ? 100000 : 1;
  return Number((diff * quantity * multiplier).toFixed(2));
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export interface ResolvedTradeFinancials {
  netPnl: number;
  grossPnl: number;
  commission: number; // Always positive cost magnitude for display (-commission in UI)
  swap: number; // Signed swap value
}

/**
 * Resolves trade accounting values accurately from a Supabase `trades` record.
 * - Uses `net_pnl_usd` first, then `net_pnl`, then theoretical fallback for CLOSED trades.
 * - Reads `gross_pnl_usd` / `gross_pnl` directly (never `netPnl + commission + swap`).
 * - Resolves MT5 `fees_usd` cleanly (overcoming DB default 0 on `commission`) as a positive cost (`Math.abs`).
 * - Resolves `swap` / `swap_usd` preserving its real sign.
 */
export function resolveTradeFinancials(
  t: any,
  status: 'OPEN' | 'CLOSED',
  direction: 'LONG' | 'SHORT',
  fallback?: {
    netPnl?: number;
    grossPnl?: number;
    commission?: number;
    swap?: number;
  }
): ResolvedTradeFinancials {
  const isMt5 = String(t.source || '').toUpperCase() === 'MT5' || Boolean(t.mt5_ticket);

  const netUsd = toFiniteNumberOrNull(t.net_pnl_usd);
  const netCol = toFiniteNumberOrNull(t.net_pnl);
  const grossUsd = toFiniteNumberOrNull(t.gross_pnl_usd);
  const grossCol = toFiniteNumberOrNull(t.gross_pnl);
  const feesUsd = toFiniteNumberOrNull(t.fees_usd);
  const commCol = toFiniteNumberOrNull(t.commission);
  const swapUsd = toFiniteNumberOrNull(t.swap_usd);
  const swapCol = toFiniteNumberOrNull(t.swap);

  let rawCommission = 0;
  if (isMt5) {
    if (feesUsd !== null && (feesUsd !== 0 || commCol === null || commCol === 0)) {
      rawCommission = feesUsd;
    } else if (commCol !== null) {
      rawCommission = commCol;
    } else if (fallback?.commission !== undefined) {
      rawCommission = fallback.commission;
    }
  } else {
    if (commCol !== null && (commCol !== 0 || feesUsd === null || feesUsd === 0)) {
      rawCommission = commCol;
    } else if (feesUsd !== null) {
      rawCommission = feesUsd;
    } else if (fallback?.commission !== undefined) {
      rawCommission = fallback.commission;
    }
  }
  const commission = Math.abs(Number(rawCommission) || 0);

  let swap = 0;
  if (isMt5) {
    if (swapUsd !== null && (swapUsd !== 0 || swapCol === null || swapCol === 0)) {
      swap = swapUsd;
    } else if (swapCol !== null) {
      swap = swapCol;
    } else if (fallback?.swap !== undefined) {
      swap = fallback.swap;
    }
  } else {
    if (swapCol !== null && (swapCol !== 0 || swapUsd === null || swapUsd === 0)) {
      swap = swapCol;
    } else if (swapUsd !== null) {
      swap = swapUsd;
    } else if (fallback?.swap !== undefined) {
      swap = fallback.swap;
    }
  }
  swap = Number(swap) || 0;

  let netPnl = 0;
  if (netUsd !== null) {
    netPnl = netUsd;
  } else if (netCol !== null) {
    netPnl = netCol;
  } else if (fallback?.netPnl !== undefined) {
    netPnl = fallback.netPnl;
  } else if (status === 'CLOSED' && t.exit_price) {
    netPnl = calculateTradeNetPnl(
      direction,
      Number(t.entry_price),
      Number(t.exit_price),
      Number(t.quantity || 1)
    );
  }

  let grossPnl = netPnl;
  if (isMt5) {
    if (grossUsd !== null) {
      grossPnl = grossUsd;
    } else if (grossCol !== null) {
      grossPnl = grossCol;
    } else if (fallback?.grossPnl !== undefined) {
      grossPnl = fallback.grossPnl;
    }
  } else {
    if (grossCol !== null) {
      grossPnl = grossCol;
    } else if (grossUsd !== null) {
      grossPnl = grossUsd;
    } else if (fallback?.grossPnl !== undefined) {
      grossPnl = fallback.grossPnl;
    }
  }

  return { netPnl, grossPnl, commission, swap };
}

/**
 * Supabase-backed implementation of ITradeRepository.
 * Synchronized with the real Supabase schema:
 * - Table: `trading_accounts` (id, user_id, name, initial_balance_usd, account_type, broker, notes, created_at, updated_at)
 *   Allowed `account_type`: 'demo', 'live', 'prop_firm', 'other'.
 * - Table: `trades` (id, user_id, account_id, instrument, direction, status, entry_price, exit_price, quantity, stop_loss, take_profit, opened_at, closed_at, net_pnl_usd, setup, notes, created_at, updated_at)
 *   In DB: `direction` is 'long' | 'short', `status` is 'open' | 'closed'.
 *   `net_pnl_usd` is a GENERATED ALWAYS column in PostgreSQL - MUST NEVER BE INSERTED OR UPDATED MANUALLY.
 * - View: `account_dashboard_stats` (user_id, account_id, count, open_trades, closed_trades, winning_trades, losing_trades, breakeven_trades, win_rate_pct, profit_factor, gross_profit_usd, gross_loss_usd, balance_usd)
 * - Table: `profiles` (id, display_name, avatar_url, timezone, created_at, updated_at)
 * Enforces strict Row Level Security (RLS) scoped to auth.uid().
 */
export class SupabaseTradeRepository implements ITradeRepository {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private async getUserId(): Promise<string> {
    const { data: { user }, error } = await this.client.auth.getUser();
    if (error || !user) {
      throw new Error('کاربر در Supabase احراز هویت نشده است. لطفاً وارد حساب خود شوید.');
    }
    return user.id;
  }

  // --- TRADING ACCOUNTS ---

  async getJournals(): Promise<Journal[]> {
    const userId = await this.getUserId();

    const { data: accounts, error: accError } = await this.client
      .from('trading_accounts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (accError) {
      throw new Error(`خطا در بارگذاری حساب‌های معاملاتی از Supabase: ${accError.message}`);
    }

    if (!accounts || accounts.length === 0) {
      return [];
    }

    // Calculate currentBalance accurately: sum of closed trades' net_pnl + initialBalance
    const accountClosedPnlMap = new Map<string, number>();
    try {
      const { data: closedTrades } = await this.client
        .from('trades')
        .select('account_id, net_pnl, net_pnl_usd, status')
        .eq('user_id', userId)
        .eq('status', 'closed');

      if (closedTrades) {
        for (const t of closedTrades) {
          if (t.account_id) {
            const pnl = Number(
              t.net_pnl_usd !== null && t.net_pnl_usd !== undefined
                ? t.net_pnl_usd
                : (t.net_pnl !== null && t.net_pnl !== undefined ? t.net_pnl : 0)
            );
            accountClosedPnlMap.set(t.account_id, (accountClosedPnlMap.get(t.account_id) || 0) + pnl);
          }
        }
      }
    } catch (e) {
      console.warn('Could not query closed trades for balance calculation:', e);
    }

    return accounts.map((row: any) => {
      const initialBal = Number(row.initial_balance_usd || 0);
      const closedPnl = accountClosedPnlMap.get(row.id) || 0;
      const currentBal = initialBal + closedPnl;
      const accountType = sanitizeAccountType(row.account_type);

      return {
        id: row.id,
        name: row.name || 'حساب معاملاتی',
        description: row.notes || '',
        accountLabel: row.broker || accountType.toUpperCase(),
        accountType,
        broker: row.broker || '',
        currency: 'USD',
        initialBalance: initialBal,
        currentBalance: currentBal,
        status: 'active',
        colorTag: '#10B981',
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  async getJournalById(id: string): Promise<Journal | null> {
    const journals = await this.getJournals();
    return journals.find((j) => j.id === id) || null;
  }

  async createJournal(data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>): Promise<Journal> {
    const userId = await this.getUserId();
    const accountType = sanitizeAccountType(data.accountType || data.accountLabel);
    const brokerName = data.broker || '';

    const { data: inserted, error } = await this.client
      .from('trading_accounts')
      .insert({
        user_id: userId,
        name: data.name.trim(),
        initial_balance_usd: data.initialBalance,
        account_type: accountType,
        broker: brokerName.trim(),
        notes: data.description?.trim() || '',
      })
      .select()
      .single();

    if (error || !inserted) {
      throw new Error(`خطا در ایجاد حساب معاملاتی در Supabase: ${error?.message || 'خطای ناشناخته'}`);
    }

    return {
      id: inserted.id,
      name: inserted.name,
      description: inserted.notes || '',
      accountLabel: inserted.broker || inserted.account_type || 'Standard',
      accountType: sanitizeAccountType(inserted.account_type),
      broker: inserted.broker || '',
      currency: 'USD',
      initialBalance: Number(inserted.initial_balance_usd || 0),
      currentBalance: Number(inserted.initial_balance_usd || 0),
      status: 'active',
      colorTag: '#10B981',
      createdAt: inserted.created_at,
      updatedAt: inserted.updated_at,
    };
  }

  async updateJournal(id: string, updates: Partial<Journal>): Promise<Journal> {
    const userId = await this.getUserId();
    const payload: any = { updated_at: new Date().toISOString() };

    if (updates.name !== undefined) payload.name = updates.name.trim();
    if (updates.initialBalance !== undefined) payload.initial_balance_usd = updates.initialBalance;
    if (updates.accountType !== undefined) {
      payload.account_type = sanitizeAccountType(updates.accountType);
    }
    if (updates.broker !== undefined) payload.broker = updates.broker.trim();
    if (updates.description !== undefined) payload.notes = updates.description.trim();

    const { data, error } = await this.client
      .from('trading_accounts')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`خطا در ویرایش حساب معاملاتی: ${error?.message}`);
    }

    return {
      id: data.id,
      name: data.name,
      description: data.notes || '',
      accountLabel: data.broker || data.account_type || 'Standard',
      accountType: sanitizeAccountType(data.account_type),
      broker: data.broker || '',
      currency: 'USD',
      initialBalance: Number(data.initial_balance_usd || 0),
      currentBalance: Number(data.initial_balance_usd || 0),
      status: 'active',
      colorTag: '#10B981',
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async deleteJournal(id: string): Promise<boolean> {
    const userId = await this.getUserId();

    // 1. Delete associated trades first
    await this.client
      .from('trades')
      .delete()
      .eq('account_id', id)
      .eq('user_id', userId);

    // 2. Delete trading account
    const { error } = await this.client
      .from('trading_accounts')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`خطا در حذف حساب معاملاتی: ${error.message}`);
    }
    return true;
  }

  // --- TRADES ---

  /**
   * Loads screenshot records for given trade IDs and generates signed URLs
   * from the private 'trade-screenshots' Supabase storage bucket (valid for 3600 seconds).
   */
  private async fetchScreenshotsForTrades(
    userId: string,
    tradeIds: string[]
  ): Promise<Map<string, ScreenshotMeta[]>> {
    const screenshotsByTradeId = new Map<string, ScreenshotMeta[]>();
    if (!tradeIds || tradeIds.length === 0) {
      return screenshotsByTradeId;
    }

    try {
      const { data: rows, error: ssError } = await this.client
        .from('trade_screenshots')
        .select('id, user_id, trade_id, storage_path, screenshot_type, timeframe, caption, created_at')
        .eq('user_id', userId)
        .in('trade_id', tradeIds)
        .order('created_at', { ascending: true });

      if (ssError) {
        console.warn('Could not query trade_screenshots from Supabase:', ssError.message);
        return screenshotsByTradeId;
      }

      if (!rows || rows.length === 0) {
        return screenshotsByTradeId;
      }

      const signedItems = await Promise.all(
        rows.map(async (row: any) => {
          try {
            if (!row.storage_path) return null;

            const { data: urlData, error: urlError } = await this.client.storage
              .from('trade-screenshots')
              .createSignedUrl(row.storage_path, 3600);

            if (urlError || !urlData?.signedUrl) {
              console.warn(
                `Failed to create signed URL for screenshot ${row.id} (${row.storage_path}):`,
                urlError?.message
              );
              return null;
            }

            const rawType = String(row.screenshot_type || 'ENTRY').toUpperCase();
            const type: 'ENTRY' | 'EXIT' | 'ANALYSIS' =
              rawType === 'EXIT' ? 'EXIT' : rawType === 'ANALYSIS' ? 'ANALYSIS' : 'ENTRY';

            const rawTf = String(row.timeframe || 'M15').toUpperCase();
            const validTfs = ['M1', 'M5', 'M15', 'H1', 'H4', 'D1'];
            const timeframe = (validTfs.includes(rawTf) ? rawTf : 'M15') as ScreenshotMeta['timeframe'];

            const meta: ScreenshotMeta = {
              id: row.id,
              type,
              timeframe,
              timestamp: row.created_at || new Date().toISOString(),
              caption: row.caption || undefined,
              url: urlData.signedUrl,
            };

            return { tradeId: row.trade_id, meta };
          } catch (itemErr) {
            console.warn(`Error generating signed URL for screenshot ${row.id}:`, itemErr);
            return null;
          }
        })
      );

      for (const item of signedItems) {
        if (!item) continue;
        const existing = screenshotsByTradeId.get(item.tradeId) || [];
        const isDuplicate = existing.some(
          (s) =>
            s.id === item.meta.id ||
            (s.url && item.meta.url && s.url === item.meta.url) ||
            (s.caption && item.meta.caption && s.caption === item.meta.caption && s.type === item.meta.type)
        );
        if (!isDuplicate) {
          existing.push(item.meta);
        }
        screenshotsByTradeId.set(item.tradeId, existing);
      }
    } catch (err) {
      console.warn('Unexpected error in fetchScreenshotsForTrades:', err);
    }

    return screenshotsByTradeId;
  }

  /**
   * Loads deduplicated chronological execution events for given trade IDs strictly for Order Timeline display.
   * Never summed into trade PnL/commission/swap (authoritative totals live on `trades`).
   */
  private async fetchEventsForTrades(
    userId: string,
    tradeIds: string[]
  ): Promise<Map<string, TradeEvent[]>> {
    const eventsByTradeId = new Map<string, TradeEvent[]>();
    if (!tradeIds || tradeIds.length === 0) {
      return eventsByTradeId;
    }

    try {
      const { data: rows, error: evError } = await this.client
        .from('trade_events')
        .select('id, trade_id, event_type, timestamp, price, volume, sl, tp, realized_pnl, note, mt5_deal_ticket, idempotency_key')
        .eq('user_id', userId)
        .in('trade_id', tradeIds)
        .order('timestamp', { ascending: true });

      if (evError || !rows || rows.length === 0) {
        return eventsByTradeId;
      }

      const seenKeysByTrade = new Map<string, Set<string>>();

      for (const row of rows as any[]) {
        if (!row?.trade_id) continue;
        const tradeId = String(row.trade_id);
        let seen = seenKeysByTrade.get(tradeId);
        if (!seen) {
          seen = new Set<string>();
          seenKeysByTrade.set(tradeId, seen);
        }

        const dedupKey = row.idempotency_key
          ? `idemp:${row.idempotency_key}`
          : row.mt5_deal_ticket
          ? `deal:${row.mt5_deal_ticket}:${row.event_type}`
          : `id:${row.id}`;

        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);

        const list = eventsByTradeId.get(tradeId) || [];
        list.push({
          id: String(row.id),
          timestamp: row.timestamp,
          type: (row.event_type || 'POSITION_FILLED') as TradeEvent['type'],
          price: toFiniteNumberOrNull(row.price) ?? undefined,
          volume: toFiniteNumberOrNull(row.volume) ?? undefined,
          sl: toFiniteNumberOrNull(row.sl) ?? undefined,
          tp: toFiniteNumberOrNull(row.tp) ?? undefined,
          realizedPnl: toFiniteNumberOrNull(row.realized_pnl) ?? undefined,
          note: row.note || undefined,
        });
        eventsByTradeId.set(tradeId, list);
      }
    } catch (err) {
      console.warn('Could not load trade_events timeline:', err);
    }

    return eventsByTradeId;
  }

  /**
   * Maps a database trade record to the application's domain Trade model.
   */
  private mapTradeRecordToTrade(
    t: any,
    screenshots: ScreenshotMeta[] = [],
    loadedEvents?: TradeEvent[]
  ): Trade {
    // Harmonize direction: DB is 'long' | 'short' -> UI expects 'LONG' | 'SHORT'
    const rawDir = String(t.direction || 'long').toUpperCase();
    const direction: 'LONG' | 'SHORT' = rawDir === 'SHORT' ? 'SHORT' : 'LONG';

    // Harmonize status: DB is 'open' | 'closed' -> UI expects 'OPEN' | 'CLOSED'
    const rawStatus = String(t.status || 'closed').toUpperCase();
    const status: 'OPEN' | 'CLOSED' = rawStatus === 'OPEN' ? 'OPEN' : 'CLOSED';

    const { netPnl, grossPnl, commission, swap } = resolveTradeFinancials(t, status, direction);

    const isReviewComplete = t.review_complete !== undefined && t.review_complete !== null
      ? Boolean(t.review_complete)
      : Boolean(t.notes || t.setup);
    const emotionStr = t.emotion ? String(t.emotion) : undefined;
    const emotionsArray: EmotionalTag[] = emotionStr
      ? (emotionStr.split(',').map((e: string) => e.trim()).filter(Boolean) as EmotionalTag[])
      : ['Disciplined'];
    const ratingNum = t.rating !== null && t.rating !== undefined ? Number(t.rating) : 4;
    const notesStr = t.notes || '';
    const exitReasonStr = t.exit_reason ? String(t.exit_reason) : undefined;

    const numEntry = Number(t.entry_price);
    const numExit = t.exit_price ? Number(t.exit_price) : undefined;
    const numSl = t.stop_loss ? Number(t.stop_loss) : undefined;
    const numTp = t.take_profit ? Number(t.take_profit) : undefined;

    const rMultiple = (t.r_multiple !== undefined && t.r_multiple !== null && !isNaN(Number(t.r_multiple)))
      ? Number(t.r_multiple)
      : calculateTradeRMultiple(direction, numEntry, numExit, numSl, numTp, status);

    const review: TradeReview = {
      isComplete: isReviewComplete,
      strategy: t.setup || '',
      entryRationale: notesStr,
      marketConditions: 'Trending Bullish',
      emotionalState: emotionsArray.length > 0 ? emotionsArray : ['Disciplined'],
      ruleAdherence: 'Strictly Followed',
      mistakes: '',
      lessonsLearned: '',
      followUpNotes: '',
      rating: ratingNum,
      exitReason: exitReasonStr,
    };

    let events: TradeEvent[];
    if (loadedEvents && loadedEvents.length > 0) {
      events = loadedEvents;
    } else {
      events = [
        {
          id: `ev-open-${t.id}`,
          timestamp: t.opened_at,
          type: 'ORDER_OPEN',
          price: numEntry,
          volume: Number(t.quantity),
          sl: numSl,
          tp: numTp,
        },
      ];

      if (status === 'CLOSED' && t.closed_at) {
        events.push({
          id: `ev-close-${t.id}`,
          timestamp: t.closed_at,
          type: 'POSITION_CLOSED',
          price: numExit,
          volume: Number(t.quantity),
          realizedPnl: netPnl,
        });
      }
    }

    return {
      id: t.id,
      journalId: t.account_id,
      symbol: t.instrument || 'EURUSD',
      direction,
      status,
      entryTime: t.opened_at,
      exitTime: t.closed_at || undefined,
      entryPrice: numEntry,
      exitPrice: numExit,
      volume: Number(t.quantity || 1.0),
      stopLoss: numSl,
      takeProfit: numTp,
      commission,
      swap,
      grossPnl,
      netPnl,
      rMultiple,
      mt5Ticket: t.mt5_ticket ? String(t.mt5_ticket) : undefined,
      source: (t.source === 'MT5' ? 'MT5_EA' : 'MANUAL') as TradeSource,
      events,
      screenshots,
      review,
      notes: notesStr || undefined,
      emotion: emotionStr,
      rating: ratingNum,
      reviewComplete: isReviewComplete,
      exitReason: exitReasonStr,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    };
  }

  async getTrades(): Promise<Trade[]> {
    const userId = await this.getUserId();

    const { data: tradesData, error } = await this.client
      .from('trades')
      .select('*')
      .eq('user_id', userId)
      .order('opened_at', { ascending: false });

    if (error) {
      throw new Error(`خطا در دریافت معاملات از Supabase: ${error.message}`);
    }

    const tradeList = tradesData || [];
    const tradeIds = tradeList.map((t: any) => t.id).filter(Boolean);
    const [screenshotsByTradeId, eventsByTradeId] = await Promise.all([
      this.fetchScreenshotsForTrades(userId, tradeIds),
      this.fetchEventsForTrades(userId, tradeIds),
    ]);

    return tradeList.map((t: any) =>
      this.mapTradeRecordToTrade(
        t,
        screenshotsByTradeId.get(t.id) || [],
        eventsByTradeId.get(t.id)
      )
    );
  }

  async getTradeById(id: string): Promise<Trade | null> {
    const userId = await this.getUserId();

    const { data: t, error } = await this.client
      .from('trades')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      throw new Error(`خطا در دریافت معامله از Supabase: ${error.message}`);
    }

    if (!t) return null;

    const [screenshotsMap, eventsMap] = await Promise.all([
      this.fetchScreenshotsForTrades(userId, [t.id]),
      this.fetchEventsForTrades(userId, [t.id]),
    ]);
    return this.mapTradeRecordToTrade(t, screenshotsMap.get(t.id) || [], eventsMap.get(t.id));
  }

  async createTrade(data: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>): Promise<Trade> {
    const userId = await this.getUserId();

    // Harmonize direction to database lowercase ('long' | 'short')
    const dbDirection = data.direction.toLowerCase() === 'short' ? 'short' : 'long';
    // Harmonize status to database lowercase ('open' | 'closed')
    const dbStatus = data.status.toLowerCase() === 'open' ? 'open' : 'closed';

    // Map UI trade fields to real `trades` table columns.
    const payload: any = {
      user_id: userId,
      account_id: data.journalId,
      instrument: (data.symbol || 'EURUSD').toUpperCase().trim(),
      direction: dbDirection,
      status: dbStatus,
      entry_price: data.entryPrice,
      exit_price: dbStatus === 'closed' ? (data.exitPrice || data.entryPrice) : null,
      quantity: data.volume || 1.0,
      stop_loss: data.stopLoss || null,
      take_profit: data.takeProfit || null,
      opened_at: data.entryTime,
      closed_at: dbStatus === 'closed' ? (data.exitTime || new Date().toISOString()) : null,
      setup: data.review?.strategy || '',
      notes: data.notes || data.review?.entryRationale || data.review?.followUpNotes || '',
      exit_reason: data.exitReason || data.review?.exitReason || null,
      mt5_ticket: (data as any).mt5Ticket || null,
      source: data.source === 'MT5_EA' ? 'MT5' : 'MANUAL',
    };

    const enhancedPayload: any = { ...payload };
    if (data.netPnl !== undefined) enhancedPayload.net_pnl = data.netPnl;
    if (data.commission !== undefined) enhancedPayload.commission = data.commission;
    if (data.swap !== undefined) enhancedPayload.swap = data.swap;
    const emotionToSave = data.emotion || (Array.isArray(data.review?.emotionalState) ? data.review.emotionalState.join(', ') : undefined);
    if (emotionToSave !== undefined) enhancedPayload.emotion = emotionToSave;
    if (data.exitReason || data.review?.exitReason) {
      enhancedPayload.exit_reason = data.exitReason || data.review?.exitReason;
    }
    if (data.rating !== undefined) enhancedPayload.rating = data.rating;
    if (data.reviewComplete !== undefined) {
      enhancedPayload.review_complete = data.reviewComplete;
    } else {
      enhancedPayload.review_complete = Boolean(payload.notes || payload.setup);
    }

    let insertedTrade: any = null;
    const { data: res1, error: err1 } = await this.client
      .from('trades')
      .insert(enhancedPayload)
      .select()
      .single();

    if (!err1 && res1) {
      insertedTrade = res1;
    } else {
      // Fallback in case remote DB does not yet have net_pnl/commission/swap columns
      const { data: res2, error: err2 } = await this.client
        .from('trades')
        .insert(payload)
        .select()
        .single();

      if (err2 || !res2) {
        throw new Error(`خطا در ثبت معامله در Supabase: ${err2?.message || err1?.message}`);
      }
      insertedTrade = res2;
    }

    const insStatus = insertedTrade.status.toUpperCase() as 'OPEN' | 'CLOSED';
    const insDirection = insertedTrade.direction.toUpperCase() as 'LONG' | 'SHORT';
    const { netPnl, grossPnl, commission, swap } = resolveTradeFinancials(
      insertedTrade,
      insStatus,
      insDirection,
      {
        netPnl: data.netPnl,
        grossPnl: data.grossPnl,
        commission: data.commission,
        swap: data.swap,
      }
    );
    const isReviewComplete = insertedTrade.review_complete !== undefined && insertedTrade.review_complete !== null
      ? Boolean(insertedTrade.review_complete)
      : Boolean(insertedTrade.notes || insertedTrade.setup);
    const emotionStr = insertedTrade.emotion ? String(insertedTrade.emotion) : emotionToSave;
    const emotionsArray: EmotionalTag[] = emotionStr
      ? (emotionStr.split(',').map((e: string) => e.trim()).filter(Boolean) as EmotionalTag[])
      : (Array.isArray(data.review?.emotionalState) && data.review.emotionalState.length > 0
          ? data.review.emotionalState
          : ['Disciplined']);
    const ratingNum = insertedTrade.rating !== null && insertedTrade.rating !== undefined
      ? Number(insertedTrade.rating)
      : (data.rating || 4);
    const notesStr = insertedTrade.notes || '';
    const exitReasonStr = insertedTrade.exit_reason || data.exitReason || data.review?.exitReason || undefined;

    const numEntry = Number(insertedTrade.entry_price);
    const numExit = insertedTrade.exit_price ? Number(insertedTrade.exit_price) : undefined;
    const numSl = insertedTrade.stop_loss ? Number(insertedTrade.stop_loss) : undefined;
    const numTp = insertedTrade.take_profit ? Number(insertedTrade.take_profit) : undefined;

    const rMultiple = data.rMultiple !== undefined
      ? data.rMultiple
      : calculateTradeRMultiple(insDirection, numEntry, numExit, numSl, numTp, insStatus);

    return {
      id: insertedTrade.id,
      journalId: insertedTrade.account_id,
      symbol: insertedTrade.instrument,
      direction: insDirection,
      status: insStatus,
      entryTime: insertedTrade.opened_at,
      exitTime: insertedTrade.closed_at || undefined,
      entryPrice: numEntry,
      exitPrice: numExit,
      volume: Number(insertedTrade.quantity),
      stopLoss: numSl,
      takeProfit: numTp,
      commission,
      swap,
      grossPnl,
      netPnl,
      rMultiple,
      mt5Ticket: insertedTrade.mt5_ticket ? String(insertedTrade.mt5_ticket) : undefined,
      source: insertedTrade.source === 'MT5' ? 'MT5_EA' : 'MANUAL',
      events: [],
      screenshots: data.screenshots || [],
      review: {
        isComplete: isReviewComplete,
        strategy: insertedTrade.setup || '',
        entryRationale: notesStr,
        marketConditions: 'Trending Bullish',
        emotionalState: emotionsArray.length > 0 ? emotionsArray : ['Disciplined'],
        ruleAdherence: 'Strictly Followed',
        mistakes: '',
        lessonsLearned: '',
        followUpNotes: '',
        rating: ratingNum,
        exitReason: exitReasonStr,
      },
      notes: notesStr || undefined,
      emotion: emotionStr,
      rating: ratingNum,
      reviewComplete: isReviewComplete,
      exitReason: exitReasonStr,
      createdAt: insertedTrade.created_at,
      updatedAt: insertedTrade.updated_at,
    };
  }

  async updateTrade(id: string, updates: Partial<Trade>): Promise<Trade> {
    const userId = await this.getUserId();

    const payload: any = {
      updated_at: new Date().toISOString(),
    };

    if (updates.journalId !== undefined) payload.account_id = updates.journalId;
    if (updates.symbol !== undefined) payload.instrument = updates.symbol.toUpperCase().trim();
    if (updates.direction !== undefined) {
      payload.direction = updates.direction.toLowerCase() === 'short' ? 'short' : 'long';
    }
    if (updates.status !== undefined) {
      payload.status = updates.status.toLowerCase() === 'open' ? 'open' : 'closed';
    }
    if (updates.entryPrice !== undefined) payload.entry_price = updates.entryPrice;
    if (updates.exitPrice !== undefined) payload.exit_price = updates.exitPrice;
    if (updates.volume !== undefined) payload.quantity = updates.volume;
    if (updates.stopLoss !== undefined) payload.stop_loss = updates.stopLoss;
    if (updates.takeProfit !== undefined) payload.take_profit = updates.takeProfit;
    if (updates.entryTime !== undefined) payload.opened_at = updates.entryTime;
    if (updates.exitTime !== undefined) payload.closed_at = updates.exitTime;
    if (updates.review?.strategy !== undefined) payload.setup = updates.review.strategy;
    if (updates.review?.entryRationale !== undefined) payload.notes = updates.review.entryRationale;
    if (updates.notes !== undefined) payload.notes = updates.notes;
    if (updates.exitReason !== undefined) payload.exit_reason = updates.exitReason;
    if (updates.review?.exitReason !== undefined) payload.exit_reason = updates.review.exitReason;

    const emotionToUpdate = updates.emotion !== undefined
      ? updates.emotion
      : (Array.isArray(updates.review?.emotionalState) ? updates.review.emotionalState.join(', ') : undefined);
    if (emotionToUpdate !== undefined) payload.emotion = emotionToUpdate;

    const enhancedPayload: any = { ...payload };
    if (updates.netPnl !== undefined) enhancedPayload.net_pnl = updates.netPnl;
    if (updates.commission !== undefined) enhancedPayload.commission = updates.commission;
    if (updates.swap !== undefined) enhancedPayload.swap = updates.swap;
    if (emotionToUpdate !== undefined) enhancedPayload.emotion = emotionToUpdate;
    if (updates.exitReason !== undefined || updates.review?.exitReason !== undefined) {
      enhancedPayload.exit_reason = updates.exitReason || updates.review?.exitReason;
    }
    if (updates.rating !== undefined) enhancedPayload.rating = updates.rating;
    if (updates.reviewComplete !== undefined) {
      enhancedPayload.review_complete = updates.reviewComplete;
    }

    let updatedTrade: any = null;
    const { data: res1, error: err1 } = await this.client
      .from('trades')
      .update(enhancedPayload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (!err1 && res1) {
      updatedTrade = res1;
    } else {
      // Fallback if net_pnl/commission/swap columns not available yet
      const { data: res2, error: err2 } = await this.client
        .from('trades')
        .update(payload)
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .single();

      if (err2 || !res2) {
        throw new Error(`خطا در بروزرسانی معامله: ${err2?.message || err1?.message}`);
      }
      updatedTrade = res2;
    }

    const updStatus = updatedTrade.status.toUpperCase() as 'OPEN' | 'CLOSED';
    const updDirection = updatedTrade.direction.toUpperCase() as 'LONG' | 'SHORT';
    const { netPnl, grossPnl, commission, swap } = resolveTradeFinancials(
      updatedTrade,
      updStatus,
      updDirection,
      {
        netPnl: updates.netPnl,
        grossPnl: updates.grossPnl,
        commission: updates.commission,
        swap: updates.swap,
      }
    );
    const isReviewComplete = updatedTrade.review_complete !== undefined && updatedTrade.review_complete !== null
      ? Boolean(updatedTrade.review_complete)
      : Boolean(updatedTrade.notes || updatedTrade.setup);
    const emotionStr = updatedTrade.emotion ? String(updatedTrade.emotion) : emotionToUpdate;
    const emotionsArray: EmotionalTag[] = emotionStr
      ? (emotionStr.split(',').map((e: string) => e.trim()).filter(Boolean) as EmotionalTag[])
      : (Array.isArray(updates.review?.emotionalState) && updates.review.emotionalState.length > 0
          ? updates.review.emotionalState
          : ['Disciplined']);
    const ratingNum = updatedTrade.rating !== null && updatedTrade.rating !== undefined
      ? Number(updatedTrade.rating)
      : (updates.rating || 4);
    const notesStr = updatedTrade.notes || '';
    const exitReasonStr = updatedTrade.exit_reason || updates.exitReason || updates.review?.exitReason || undefined;

    const numEntry = Number(updatedTrade.entry_price);
    const numExit = updatedTrade.exit_price ? Number(updatedTrade.exit_price) : undefined;
    const numSl = updatedTrade.stop_loss ? Number(updatedTrade.stop_loss) : undefined;
    const numTp = updatedTrade.take_profit ? Number(updatedTrade.take_profit) : undefined;

    const rMultiple = updates.rMultiple !== undefined
      ? updates.rMultiple
      : calculateTradeRMultiple(updDirection, numEntry, numExit, numSl, numTp, updStatus);

    const [screenshotsMap, eventsMap] = await Promise.all([
      this.fetchScreenshotsForTrades(userId, [id]),
      this.fetchEventsForTrades(userId, [id]),
    ]);
    const screenshots = updates.screenshots || screenshotsMap.get(id) || [];
    const events = eventsMap.get(id) || updates.events || [];

    return {
      id: updatedTrade.id,
      journalId: updatedTrade.account_id,
      symbol: updatedTrade.instrument,
      direction: updDirection,
      status: updStatus,
      entryTime: updatedTrade.opened_at,
      exitTime: updatedTrade.closed_at || undefined,
      entryPrice: numEntry,
      exitPrice: numExit,
      volume: Number(updatedTrade.quantity),
      stopLoss: numSl,
      takeProfit: numTp,
      commission,
      swap,
      grossPnl,
      netPnl,
      rMultiple,
      mt5Ticket: updatedTrade.mt5_ticket ? String(updatedTrade.mt5_ticket) : undefined,
      source: (updatedTrade.source === 'MT5' ? 'MT5_EA' : 'MANUAL') as TradeSource,
      events,
      screenshots,
      review: {
        isComplete: isReviewComplete,
        strategy: updatedTrade.setup || '',
        entryRationale: notesStr,
        marketConditions: 'Trending Bullish',
        emotionalState: emotionsArray.length > 0 ? emotionsArray : ['Disciplined'],
        ruleAdherence: 'Strictly Followed',
        mistakes: '',
        lessonsLearned: '',
        followUpNotes: '',
        rating: ratingNum,
        exitReason: exitReasonStr,
      },
      notes: notesStr || undefined,
      emotion: emotionStr,
      rating: ratingNum,
      reviewComplete: isReviewComplete,
      exitReason: exitReasonStr,
      createdAt: updatedTrade.created_at,
      updatedAt: updatedTrade.updated_at,
    };
  }

  async deleteTrade(id: string): Promise<boolean> {
    const userId = await this.getUserId();
    const { error } = await this.client
      .from('trades')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`خطا در حذف معامله: ${error.message}`);
    }
    return true;
  }

  // --- ACCOUNT DASHBOARD STATS VIEW ---

  async getAccountDashboardStats(accountId?: string): Promise<AccountDashboardStatsRecord[]> {
    const userId = await this.getUserId();
    let query = this.client
      .from('account_dashboard_stats')
      .select('*')
      .eq('user_id', userId);

    if (accountId && accountId !== 'all') {
      query = query.eq('account_id', accountId);
    }

    const { data, error } = await query;
    if (error) {
      console.warn('Could not query account_dashboard_stats view:', error.message);
      return [];
    }

    return (data || []).map((row: any) => ({
      userId: row.user_id,
      accountId: row.account_id,
      count: Number(row.count || 0),
      openTrades: Number(row.open_trades || 0),
      closedTrades: Number(row.closed_trades || 0),
      winningTrades: Number(row.winning_trades || 0),
      losingTrades: Number(row.losing_trades || 0),
      breakevenTrades: Number(row.breakeven_trades || 0),
      winRatePct: Number(row.win_rate_pct || 0),
      profitFactor: Number(row.profit_factor || 0),
      grossProfitUsd: Number(row.gross_profit_usd || 0),
      grossLossUsd: Number(row.gross_loss_usd || 0),
      balanceUsd: Number(row.balance_usd || 0),
    }));
  }

  // --- USER SETTINGS & PROFILES ---

  async getUserSettings(): Promise<UserSettings> {
    let localSaved: Partial<UserSettings> = {};
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = localStorage.getItem('tradejournal_settings_v1');
        if (raw) localSaved = JSON.parse(raw);
      } catch {}
    }

    const savedTheme = (typeof window !== 'undefined' && window.localStorage
      ? (localStorage.getItem('tradejournal_theme') as 'dark' | 'light')
      : null) || localSaved.theme || 'dark';

    try {
      const userId = await this.getUserId();
      const { data, error } = await this.client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error || !data) {
        return {
          ...SEED_USER_SETTINGS,
          ...localSaved,
          theme: savedTheme,
          traderName: localSaved.traderName || 'Trader',
          timeZone: localSaved.timeZone || 'UTC',
        };
      }

      const profileStrategies = Array.isArray(data.strategies) && data.strategies.length > 0
        ? data.strategies
        : (localSaved.strategies || SEED_USER_SETTINGS.strategies);

      return {
        ...SEED_USER_SETTINGS,
        ...localSaved,
        theme: savedTheme,
        traderName: data.display_name || localSaved.traderName || 'Trader',
        timeZone: data.timezone || localSaved.timeZone || 'UTC',
        strategies: profileStrategies,
      };
    } catch {
      return {
        ...SEED_USER_SETTINGS,
        ...localSaved,
        theme: savedTheme,
      };
    }
  }

  async updateUserSettings(updates: Partial<UserSettings>): Promise<UserSettings> {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = localStorage.getItem('tradejournal_settings_v1');
        const current = raw ? JSON.parse(raw) : {};
        const updated = { ...current, ...updates };
        localStorage.setItem('tradejournal_settings_v1', JSON.stringify(updated));
        if (updates.theme) {
          localStorage.setItem('tradejournal_theme', updates.theme);
        }
      } catch {}
    }

    try {
      const userId = await this.getUserId();
      const payload: any = {
        updated_at: new Date().toISOString(),
      };

      if (updates.traderName) payload.display_name = updates.traderName;
      if (updates.timeZone) payload.timezone = updates.timeZone;
      if (updates.strategies) payload.strategies = updates.strategies;

      await this.client
        .from('profiles')
        .upsert({
          id: userId,
          ...payload,
        });
    } catch {}

    return this.getUserSettings();
  }

  // --- DATA EXPORT & HOUSEKEEPING ---

  async exportDataAsJSON(): Promise<string> {
    const [journals, trades, settings] = await Promise.all([
      this.getJournals(),
      this.getTrades(),
      this.getUserSettings(),
    ]);

    return JSON.stringify(
      {
        version: '2.0',
        exportedAt: new Date().toISOString(),
        source: 'TradeJournal Supabase Cloud',
        journals,
        trades,
        settings,
      },
      null,
      2
    );
  }

  async exportTradesAsCSV(): Promise<string> {
    const [trades, journals] = await Promise.all([
      this.getTrades(),
      this.getJournals(),
    ]);
    const journalMap = new Map(journals.map((j) => [j.id, j.name]));

    const headers = [
      'Trade ID',
      'Account / Journal',
      'Instrument',
      'Direction',
      'Status',
      'Opened At',
      'Closed At',
      'Entry Price',
      'Exit Price',
      'Quantity',
      'Stop Loss',
      'Take Profit',
      'Net PnL (USD)',
      'Setup / Strategy',
      'Notes',
    ];

    const escapeCSV = (val: any) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = trades.map((t) => [
      t.id,
      journalMap.get(t.journalId) || 'Default',
      t.symbol,
      t.direction,
      t.status,
      t.entryTime,
      t.exitTime || '',
      t.entryPrice,
      t.exitPrice !== undefined ? t.exitPrice : '',
      t.volume,
      t.stopLoss !== undefined ? t.stopLoss : '',
      t.takeProfit !== undefined ? t.takeProfit : '',
      t.netPnl,
      t.review?.strategy || '',
      t.review?.entryRationale || '',
    ]);

    return [headers.join(','), ...rows.map((r) => r.map(escapeCSV).join(','))].join('\n');
  }

  async resetToSeedData(): Promise<void> {
    // Cloud accounts intentionally do not reset to mock data
  }

  async clearAllData(): Promise<void> {
    const userId = await this.getUserId();
    await this.client.from('trades').delete().eq('user_id', userId);
    await this.client.from('trading_accounts').delete().eq('user_id', userId);
  }

  // --- MT5 CONNECTIONS ---

  async getMt5Connections(): Promise<MT5ConnectionRecord[]> {
    const userId = await this.getUserId();
    const { data, error } = await this.client
      .from('mt5_connections')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      // Do not silently swallow missing table or permission errors; re-throw so the UI knows actual DB state
      throw new Error(`جداول اتصال MT5 در پایگاه داده شناسایی نشدند (${error.message}). لطفاً مایگریشن مربوط به MT5 را بررسی کنید.`);
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      accountLabel: row.account_label,
      mt5AccountNumber: row.mt5_account_number || undefined,
      brokerServer: row.broker_server || undefined,
      terminalBuild: row.terminal_build || undefined,
      status: row.status,
      lastSyncAt: row.last_sync_at || undefined,
      lastHeartbeatAt: row.last_heartbeat_at || undefined,
      createdAt: row.created_at,
    }));
  }

  async createMt5Connection(accountLabel: string, brokerServer?: string): Promise<MT5ConnectionRecord> {
    const userId = await this.getUserId();
    const { data, error } = await this.client
      .from('mt5_connections')
      .insert({
        user_id: userId,
        account_label: accountLabel,
        broker_server: brokerServer || null,
        status: 'DISCONNECTED',
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`خطا در ایجاد اتصال MT5: ${error?.message}`);
    }

    return {
      id: data.id,
      accountLabel: data.account_label,
      brokerServer: data.broker_server || undefined,
      status: data.status,
      createdAt: data.created_at,
    };
  }

  async generateMt5Token(connectionId: string, name: string): Promise<{ plaintextToken: string }> {
    const userId = await this.getUserId();
    const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(24)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const plaintextToken = `tj_live_ea_${randomHex}`;
    const tokenPrefix = plaintextToken.slice(0, 16);

    const encoder = new TextEncoder();
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(plaintextToken));
    const tokenHash = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const { error } = await this.client
      .from('mt5_ingest_tokens')
      .insert({
        user_id: userId,
        connection_id: connectionId,
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        name: name || 'MT5 EA Token',
        revoked_at: null,
      });

    if (error) {
      throw new Error(`خطا در ذخیره توکن MT5: ${error.message}`);
    }

    return { plaintextToken };
  }

  async deleteMt5Connection(id: string): Promise<boolean> {
    const userId = await this.getUserId();

    // Mark any tokens associated with this connection as revoked first
    await this.client
      .from('mt5_ingest_tokens')
      .update({ revoked_at: new Date().toISOString() })
      .eq('connection_id', id)
      .eq('user_id', userId);

    const { error } = await this.client
      .from('mt5_connections')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`خطا در حذف اتصال: ${error.message}`);
    }
    return true;
  }

  async importLocalDataToCloud(): Promise<{ importedJournals: number; importedTrades: number }> {
    const userId = await this.getUserId();

    let localJournals: any[] = [];
    let localTrades: any[] = [];

    try {
      const rawJ = localStorage.getItem('tradejournal_journals_v1');
      if (rawJ) localJournals = JSON.parse(rawJ);
    } catch {
      // ignore
    }

    try {
      const rawT = localStorage.getItem('tradejournal_trades_v1');
      if (rawT) localTrades = JSON.parse(rawT);
    } catch {
      // ignore
    }

    if (localJournals.length === 0 && localTrades.length === 0) {
      return { importedJournals: 0, importedTrades: 0 };
    }

    // Get existing cloud accounts
    const existingAccounts = await this.getJournals();
    const accountMap = new Map<string, string>();
    let importedJournals = 0;

    for (const lj of localJournals) {
      const match = existingAccounts.find((ea) => ea.name.trim().toLowerCase() === lj.name.trim().toLowerCase());
      if (match) {
        accountMap.set(lj.id, match.id);
      } else {
        const created = await this.createJournal({
          name: lj.name,
          description: lj.description || '',
          accountType: sanitizeAccountType(lj.accountType),
          broker: lj.broker || '',
          accountLabel: lj.accountLabel || lj.broker || 'Demo',
          currency: 'USD',
          initialBalance: lj.initialBalance || 10000,
          currentBalance: lj.currentBalance || lj.initialBalance || 10000,
          status: 'active',
          colorTag: lj.colorTag || '#10B981',
        });
        accountMap.set(lj.id, created.id);
        importedJournals++;
      }
    }

    let fallbackAccountId = existingAccounts[0]?.id;
    if (!fallbackAccountId && importedJournals > 0) {
      const refreshedAccounts = await this.getJournals();
      fallbackAccountId = refreshedAccounts[0]?.id;
    }

    let importedTrades = 0;
    for (const lt of localTrades) {
      const targetAccountId = accountMap.get(lt.journalId) || fallbackAccountId;
      if (!targetAccountId) continue;

      const dbDirection = String(lt.direction || 'LONG').toLowerCase() === 'short' ? 'short' : 'long';
      const dbStatus = String(lt.status || 'CLOSED').toLowerCase() === 'open' ? 'open' : 'closed';

      const payload: any = {
        user_id: userId,
        account_id: targetAccountId,
        instrument: (lt.symbol || 'EURUSD').toUpperCase().trim(),
        direction: dbDirection,
        status: dbStatus,
        entry_price: Number(lt.entryPrice || 1.0),
        exit_price: dbStatus === 'closed' ? Number(lt.exitPrice || lt.entryPrice || 1.0) : null,
        quantity: Number(lt.volume || 1.0),
        stop_loss: lt.stopLoss ? Number(lt.stopLoss) : null,
        take_profit: lt.takeProfit ? Number(lt.takeProfit) : null,
        opened_at: lt.entryTime || new Date().toISOString(),
        closed_at: dbStatus === 'closed' ? (lt.exitTime || new Date().toISOString()) : null,
        setup: lt.review?.strategy || '',
        notes: lt.review?.entryRationale || lt.review?.followUpNotes || '',
      };

      const { error } = await this.client.from('trades').insert(payload);
      if (!error) {
        importedTrades++;
      }
    }

    return { importedJournals, importedTrades };
  }
}

