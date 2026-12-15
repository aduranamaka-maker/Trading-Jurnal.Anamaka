import { SupabaseClient } from '@supabase/supabase-js';
import { Journal, Trade, TradeEvent, TradeReview, ScreenshotMeta, UserSettings, AccountType, TradeSource } from '../types';
import { ITradeRepository } from './tradeRepository';
import { SEED_USER_SETTINGS } from './seedData';
import { calculateTradeRMultiple, gradeToScore, scoreToGrade } from '../utils/calculations';
import { translateStatic } from '../i18n/staticTranslate';
import { localTradeStore } from './localTradeStore';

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
  private serverTradeCache = new Map<string, Trade>();

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private async getUserId(): Promise<string> {
    try {
      const { data: sessionData } = await this.client.auth.getSession();
      if (sessionData?.session?.user?.id) {
        return sessionData.session.user.id;
      }
    } catch {
      // fall through to getUser
    }
    const { data: { user }, error } = await this.client.auth.getUser();
    if (error || !user) {
      throw new Error(translateStatic('repoErrors.unauthenticated'));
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
      throw new Error(`${translateStatic('repoErrors.loadAccountsFailed')} (${accError.message})`);
    }

    if (!accounts || accounts.length === 0) {
      return [];
    }

    // Calculate currentBalance accurately: sum of closed server trades (excluding deleted / accounting for local overrides)
    // PLUS 100% local manual closed trades.
    const accountClosedPnlMap = new Map<string, number>();
    const deletedIds = localTradeStore.getDeletedTradeIds(userId);
    const annotationsMap = localTradeStore.getAnnotationsMap(userId);

    try {
      const { data: closedOrAllTrades } = await this.client
        .from('trades')
        .select('id, account_id, net_pnl, net_pnl_usd, status, mt5_ticket')
        .eq('user_id', userId);

      if (closedOrAllTrades) {
        for (const t of closedOrAllTrades as any[]) {
          if (!t?.id || deletedIds.has(t.id)) continue;
          const ann = localTradeStore.findAnnotationForTrade(annotationsMap, {
            id: t.id,
            mt5Ticket: t.mt5_ticket ? String(t.mt5_ticket) : undefined,
          });
          const exec = ann?.executionOverrides;
          const effectiveStatus = (exec?.status || String(t.status || 'closed').toUpperCase()) as 'OPEN' | 'CLOSED';
          if (effectiveStatus !== 'CLOSED') continue;

          const effectiveAccountId = exec?.journalId || t.account_id;
          if (!effectiveAccountId) continue;

          const basePnl = Number(
            t.net_pnl_usd !== null && t.net_pnl_usd !== undefined
              ? t.net_pnl_usd
              : (t.net_pnl !== null && t.net_pnl !== undefined ? t.net_pnl : 0)
          );
          const effectivePnl = exec?.netPnl !== undefined ? Number(exec.netPnl) : basePnl;
          accountClosedPnlMap.set(
            effectiveAccountId,
            (accountClosedPnlMap.get(effectiveAccountId) || 0) + (Number.isFinite(effectivePnl) ? effectivePnl : 0)
          );
        }
      }
    } catch (e) {
      console.warn('Could not query closed trades for balance calculation:', e);
    }

    // Include 100% local manual closed trades in account currentBalance
    const localManualTrades = localTradeStore.getRawManualTrades(userId);
    for (const lt of localManualTrades) {
      if (lt.status === 'CLOSED' && lt.journalId) {
        const pnl = Number(lt.netPnl) || 0;
        accountClosedPnlMap.set(lt.journalId, (accountClosedPnlMap.get(lt.journalId) || 0) + pnl);
      }
    }

    return accounts.map((row: any) => {
      const initialBal = Number(row.initial_balance_usd || 0);
      const closedPnl = accountClosedPnlMap.get(row.id) || 0;
      const currentBal = initialBal + closedPnl;
      const accountType = sanitizeAccountType(row.account_type);

      return {
        id: row.id,
        name: row.name || translateStatic('repoErrors.defaultAccountName'),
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
      throw new Error(`${translateStatic('repoErrors.createAccountFailed')} ${error?.message || ''}`.trim());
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
      throw new Error(`${translateStatic('repoErrors.updateAccountFailed')} (${error?.message || ''})`);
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
      throw new Error(`${translateStatic('repoErrors.deleteAccountFailed')} (${error.message})`);
    }
    await localTradeStore.deleteManualTradesForJournal(userId, id);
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
    const ratingNum = t.rating !== null && t.rating !== undefined ? Number(t.rating) : undefined;
    const setupGrade =
      ratingNum !== undefined || t.setup_grade
        ? scoreToGrade(ratingNum, t.setup_grade)
        : undefined;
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
      marketConditions: 'Trending Bullish',
      ruleAdherence: 'Strictly Followed',
      mistakes: '',
      lessonsLearned: '',
      followUpNotes: '',
      rating: ratingNum,
      setupGrade,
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
      rating: ratingNum,
      setupGrade,
      reviewComplete: isReviewComplete,
      exitReason: exitReasonStr,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    };
  }

  private async fetchRawServerTradeById(userId: string, id: string): Promise<Trade | null> {
    const { data: t, error } = await this.client
      .from('trades')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      throw new Error(`${translateStatic('repoErrors.loadTradeFailed')} (${error.message})`);
    }

    if (!t) return null;

    const [screenshotsMap, eventsMap] = await Promise.all([
      this.fetchScreenshotsForTrades(userId, [t.id]),
      this.fetchEventsForTrades(userId, [t.id]),
    ]);
    const mapped = this.mapTradeRecordToTrade(t, screenshotsMap.get(t.id) || [], eventsMap.get(t.id));
    this.serverTradeCache.set(mapped.id, mapped);
    return mapped;
  }

  async getTrades(): Promise<Trade[]> {
    const userId = await this.getUserId();

    const { data: tradesData, error } = await this.client
      .from('trades')
      .select('*')
      .eq('user_id', userId)
      .order('opened_at', { ascending: false });

    if (error) {
      throw new Error(`${translateStatic('repoErrors.loadTradesFailed')} (${error.message})`);
    }

    const deletedIds = localTradeStore.getDeletedTradeIds(userId);
    const annotationsMap = localTradeStore.getAnnotationsMap(userId);

    const tradeList = (tradesData || []).filter((t: any) => t?.id && !deletedIds.has(t.id));
    const tradeIds = tradeList.map((t: any) => t.id).filter(Boolean);
    const [screenshotsByTradeId, eventsByTradeId, localManualTrades] = await Promise.all([
      this.fetchScreenshotsForTrades(userId, tradeIds),
      this.fetchEventsForTrades(userId, tradeIds),
      localTradeStore.getManualTrades(userId),
    ]);

    this.serverTradeCache.clear();
    const serverTrades = await Promise.all(
      tradeList.map(async (t: any) => {
        const mapped = this.mapTradeRecordToTrade(
          t,
          screenshotsByTradeId.get(t.id) || [],
          eventsByTradeId.get(t.id)
        );
        this.serverTradeCache.set(mapped.id, mapped);
        const ann = localTradeStore.findAnnotationForTrade(annotationsMap, mapped);
        const merged = localTradeStore.applyAnnotationToTradeSync(mapped, ann);
        return localTradeStore.hydrateTrade(merged);
      })
    );

    const combined = [...localManualTrades, ...serverTrades];
    combined.sort((a, b) => new Date(b.entryTime).getTime() - new Date(a.entryTime).getTime());
    return combined;
  }

  async getTradeById(id: string): Promise<Trade | null> {
    const userId = await this.getUserId();

    // 1. Check 100% local manual trades first (zero server calls)
    const localManual = await localTradeStore.getManualTradeById(userId, id);
    if (localManual) {
      return localManual;
    }

    if (localTradeStore.getDeletedTradeIds(userId).has(id)) {
      return null;
    }

    // 2. Otherwise read server trade and merge any local review/annotation overlay
    const baseTrade = await this.fetchRawServerTradeById(userId, id);
    if (!baseTrade) return null;

    return localTradeStore.applyAnnotationToTrade(userId, baseTrade);
  }

  async createTrade(data: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>): Promise<Trade> {
    const userId = await this.getUserId();

    // Manual trades are stored 100% locally and never sent to Supabase
    if (data.source !== 'MT5_EA') {
      return localTradeStore.createManualTrade(userId, data);
    }

    // Harmonize direction to database lowercase ('long' | 'short')
    const dbDirection = data.direction.toLowerCase() === 'short' ? 'short' : 'long';
    // Harmonize status to database lowercase ('open' | 'closed')
    const dbStatus = data.status.toLowerCase() === 'open' ? 'open' : 'closed';

    // Core guaranteed columns payload (safe fallback if optional columns differ across servers)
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
      notes: data.notes || data.review?.followUpNotes || '',
      mt5_ticket: (data as any).mt5Ticket || null,
      source: 'MT5',
    };

    const resolvedGrade = data.setupGrade || data.review?.setupGrade;
    const resolvedRating = data.rating ?? (resolvedGrade ? gradeToScore(resolvedGrade) : undefined);

    const enhancedPayload: any = { ...payload };
    if (data.netPnl !== undefined) enhancedPayload.net_pnl = data.netPnl;
    if (data.commission !== undefined) enhancedPayload.commission = data.commission;
    if (data.swap !== undefined) enhancedPayload.swap = data.swap;
    if (data.exitReason || data.review?.exitReason) {
      enhancedPayload.exit_reason = data.exitReason || data.review?.exitReason;
    }
    if (resolvedRating !== undefined) enhancedPayload.rating = resolvedRating;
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
      // Fallback using core columns only
      const { data: res2, error: err2 } = await this.client
        .from('trades')
        .insert(payload)
        .select()
        .single();

      if (err2 || !res2) {
        throw new Error(`${translateStatic('repoErrors.createTradeFailed')} (${err2?.message || err1?.message || ''})`);
      }
      insertedTrade = res2;
    }

    const mapped = this.mapTradeRecordToTrade(insertedTrade, data.screenshots || [], []);
    const { netPnl, grossPnl, commission, swap } = resolveTradeFinancials(
      insertedTrade,
      mapped.status,
      mapped.direction,
      {
        netPnl: data.netPnl,
        grossPnl: data.grossPnl,
        commission: data.commission,
        swap: data.swap,
      }
    );

    const baseCreated: Trade = {
      ...mapped,
      commission,
      swap,
      grossPnl,
      netPnl,
      rMultiple: data.rMultiple !== undefined ? data.rMultiple : mapped.rMultiple,
    };

    // Persist any review/annotation metadata locally so it never depends on optional server columns
    const hasAnnotationData = Boolean(
      data.review?.strategy ||
        data.notes ||
        data.exitReason ||
        data.review?.exitReason ||
        data.setupGrade ||
        data.rating !== undefined
    );
    if (hasAnnotationData) {
      return localTradeStore.saveAnnotation(userId, baseCreated, {
        notes: data.notes,
        exitReason: data.exitReason || data.review?.exitReason,
        rating: resolvedRating,
        setupGrade: resolvedGrade,
        reviewComplete: data.reviewComplete ?? data.review?.isComplete,
        review: data.review,
      });
    }

    return baseCreated;
  }

  async updateTrade(id: string, updates: Partial<Trade>): Promise<Trade> {
    const userId = await this.getUserId();

    // 1. Local manual trades update 100% locally (zero Supabase calls)
    if (localTradeStore.hasManualTrade(userId, id)) {
      return localTradeStore.updateManualTrade(userId, id, updates);
    }

    // 2. Auto-synced MT5 or legacy cloud trades: save all review/annotation/screenshot/edit updates locally
    // NEVER send UPDATE to Supabase `trades` table.
    const cachedBase = this.serverTradeCache.get(id);
    const baseTrade = cachedBase || (await this.fetchRawServerTradeById(userId, id));
    if (!baseTrade) {
      throw new Error(`${translateStatic('repoErrors.updateTradeFailed')} (Trade not found)`);
    }

    return localTradeStore.saveAnnotation(userId, baseTrade, updates);
  }

  async deleteTrade(id: string): Promise<boolean> {
    const userId = await this.getUserId();

    // 1. Local manual trades delete 100% locally (zero Supabase calls)
    if (localTradeStore.hasManualTrade(userId, id)) {
      return localTradeStore.deleteManualTrade(userId, id);
    }

    // 2. Check if legacy server row is MANUAL; if so, hide/delete purely locally without touching server
    try {
      const existing = this.serverTradeCache.get(id) || (await this.fetchRawServerTradeById(userId, id));
      if (existing && existing.source === 'MANUAL') {
        localTradeStore.markTradeDeletedLocally(userId, id);
        this.serverTradeCache.delete(id);
        await localTradeStore.removeAnnotation(userId, id);
        return true;
      }
    } catch {
      // fall through if read fails
    }

    const { error } = await this.client
      .from('trades')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`${translateStatic('repoErrors.deleteTradeFailed')} (${error.message})`);
    }
    this.serverTradeCache.delete(id);
    await localTradeStore.removeAnnotation(userId, id);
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
      t.review?.followUpNotes || '',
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
    await localTradeStore.clearUserLocalData(userId);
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
      throw new Error(`${translateStatic('repoErrors.mt5TablesMissing')} (${error.message})`);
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
      throw new Error(`${translateStatic('repoErrors.createMt5Failed')} (${error?.message || ''})`);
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
      throw new Error(`${translateStatic('repoErrors.saveMt5TokenFailed')} (${error.message})`);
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
      throw new Error(`${translateStatic('repoErrors.deleteMt5Failed')} (${error.message})`);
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
        notes: lt.review?.followUpNotes || '',
      };

      const { error } = await this.client.from('trades').insert(payload);
      if (!error) {
        importedTrades++;
      }
    }

    return { importedJournals, importedTrades };
  }
}

