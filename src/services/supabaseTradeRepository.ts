import { SupabaseClient } from '@supabase/supabase-js';
import { Journal, Trade, TradeEvent, TradeReview, ScreenshotMeta, UserSettings } from '../types';
import { ITradeRepository } from './tradeRepository';
import { SEED_USER_SETTINGS } from './seedData';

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

/**
 * Supabase-backed implementation of ITradeRepository.
 * Synchronized with the real Supabase schema:
 * - Table: `trading_accounts` (id, user_id, name, initial_balance_usd, account_type, broker, notes, created_at, updated_at)
 * - Table: `trades` (id, user_id, account_id, instrument, direction, status, entry_price, exit_price, quantity, stop_loss, take_profit, opened_at, closed_at, net_pnl_usd, setup, notes, created_at, updated_at)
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
      throw new Error('User is not authenticated with Supabase. Please sign in.');
    }
    return user.id;
  }

  // --- TRADING ACCOUNTS (Exposed as Journals for UI compatibility) ---

  async getJournals(): Promise<Journal[]> {
    const userId = await this.getUserId();

    // 1. Fetch real trading_accounts
    const { data: accounts, error: accError } = await this.client
      .from('trading_accounts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (accError) {
      throw new Error(`Failed to load trading accounts from Supabase: ${accError.message}`);
    }

    if (!accounts || accounts.length === 0) {
      return [];
    }

    // 2. Fetch stats from account_dashboard_stats view to get live balance_usd
    const statsMap = new Map<string, number>();
    try {
      const { data: statsData } = await this.client
        .from('account_dashboard_stats')
        .select('account_id, balance_usd')
        .eq('user_id', userId);

      if (statsData) {
        for (const st of statsData) {
          if (st.account_id && st.balance_usd !== null && st.balance_usd !== undefined) {
            statsMap.set(st.account_id, Number(st.balance_usd));
          }
        }
      }
    } catch (e) {
      console.warn('Could not query account_dashboard_stats view, calculating from initial balance', e);
    }

    return accounts.map((row: any) => {
      const initialBal = Number(row.initial_balance_usd || 0);
      const currentBal = statsMap.has(row.id) ? statsMap.get(row.id)! : initialBal;

      return {
        id: row.id,
        name: row.name || 'Main Account',
        description: row.notes || '',
        accountLabel: row.broker || row.account_type || 'Standard',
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

    const { data: inserted, error } = await this.client
      .from('trading_accounts')
      .insert({
        user_id: userId,
        name: data.name.trim(),
        initial_balance_usd: data.initialBalance,
        account_type: data.accountLabel || 'STANDARD',
        broker: data.description || '',
        notes: data.description || '',
      })
      .select()
      .single();

    if (error || !inserted) {
      throw new Error(`Failed to create trading account in Supabase: ${error?.message || 'Unknown error'}`);
    }

    return {
      id: inserted.id,
      name: inserted.name,
      description: inserted.notes || '',
      accountLabel: inserted.broker || inserted.account_type || 'Standard',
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

    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.initialBalance !== undefined) payload.initial_balance_usd = updates.initialBalance;
    if (updates.accountLabel !== undefined) payload.account_type = updates.accountLabel;
    if (updates.description !== undefined) {
      payload.broker = updates.description;
      payload.notes = updates.description;
    }

    const { data, error } = await this.client
      .from('trading_accounts')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to update trading account: ${error?.message}`);
    }

    return {
      id: data.id,
      name: data.name,
      description: data.notes || '',
      accountLabel: data.broker || data.account_type || 'Standard',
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
      throw new Error(`Failed to delete trading account: ${error.message}`);
    }
    return true;
  }

  // --- TRADES ---

  async getTrades(): Promise<Trade[]> {
    const userId = await this.getUserId();

    const { data: tradesData, error } = await this.client
      .from('trades')
      .select('*')
      .eq('user_id', userId)
      .order('opened_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch trades from Supabase: ${error.message}`);
    }

    return (tradesData || []).map((t: any) => {
      const netPnl = Number(t.net_pnl_usd || 0);

      const review: TradeReview = {
        isComplete: Boolean(t.notes || t.setup),
        strategy: t.setup || '',
        entryRationale: t.notes || '',
        marketConditions: 'Trending Bullish',
        emotionalState: ['Disciplined'],
        ruleAdherence: 'Strictly Followed',
        mistakes: '',
        lessonsLearned: '',
        followUpNotes: '',
        rating: 4,
      };

      const events: TradeEvent[] = [
        {
          id: `ev-open-${t.id}`,
          timestamp: t.opened_at,
          type: 'ORDER_OPEN',
          price: Number(t.entry_price),
          volume: Number(t.quantity),
          sl: t.stop_loss ? Number(t.stop_loss) : undefined,
          tp: t.take_profit ? Number(t.take_profit) : undefined,
        },
      ];

      if (t.status === 'CLOSED' && t.closed_at) {
        events.push({
          id: `ev-close-${t.id}`,
          timestamp: t.closed_at,
          type: 'POSITION_CLOSED',
          price: t.exit_price ? Number(t.exit_price) : undefined,
          volume: Number(t.quantity),
          realizedPnl: netPnl,
        });
      }

      return {
        id: t.id,
        journalId: t.account_id,
        symbol: t.instrument || 'EURUSD',
        direction: t.direction as 'LONG' | 'SHORT',
        status: t.status as 'OPEN' | 'CLOSED',
        entryTime: t.opened_at,
        exitTime: t.closed_at || undefined,
        entryPrice: Number(t.entry_price),
        exitPrice: t.exit_price ? Number(t.exit_price) : undefined,
        volume: Number(t.quantity || 1.0),
        stopLoss: t.stop_loss ? Number(t.stop_loss) : undefined,
        takeProfit: t.take_profit ? Number(t.take_profit) : undefined,
        commission: 0,
        swap: 0,
        grossPnl: netPnl,
        netPnl: netPnl,
        rMultiple: undefined,
        pips: undefined,
        source: 'MANUAL',
        events,
        screenshots: [],
        review,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      };
    });
  }

  async getTradeById(id: string): Promise<Trade | null> {
    const trades = await this.getTrades();
    return trades.find((t) => t.id === id) || null;
  }

  async createTrade(data: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>): Promise<Trade> {
    const userId = await this.getUserId();

    // Map UI trade fields to real `trades` table columns
    const payload = {
      user_id: userId,
      account_id: data.journalId,
      instrument: (data.symbol || 'EURUSD').toUpperCase(),
      direction: data.direction,
      status: data.status,
      entry_price: data.entryPrice,
      exit_price: data.status === 'CLOSED' ? (data.exitPrice || data.entryPrice) : null,
      quantity: data.volume || 1.0,
      stop_loss: data.stopLoss || null,
      take_profit: data.takeProfit || null,
      opened_at: data.entryTime,
      closed_at: data.status === 'CLOSED' ? (data.exitTime || new Date().toISOString()) : null,
      net_pnl_usd: data.status === 'CLOSED' ? (data.netPnl || 0) : 0,
      setup: data.review?.strategy || '',
      notes: data.review?.entryRationale || data.review?.followUpNotes || '',
    };

    const { data: insertedTrade, error: tradeErr } = await this.client
      .from('trades')
      .insert(payload)
      .select()
      .single();

    if (tradeErr || !insertedTrade) {
      throw new Error(`Failed to create trade in Supabase: ${tradeErr?.message}`);
    }

    return {
      id: insertedTrade.id,
      journalId: insertedTrade.account_id,
      symbol: insertedTrade.instrument,
      direction: insertedTrade.direction,
      status: insertedTrade.status,
      entryTime: insertedTrade.opened_at,
      exitTime: insertedTrade.closed_at || undefined,
      entryPrice: Number(insertedTrade.entry_price),
      exitPrice: insertedTrade.exit_price ? Number(insertedTrade.exit_price) : undefined,
      volume: Number(insertedTrade.quantity),
      stopLoss: insertedTrade.stop_loss ? Number(insertedTrade.stop_loss) : undefined,
      takeProfit: insertedTrade.take_profit ? Number(insertedTrade.take_profit) : undefined,
      commission: 0,
      swap: 0,
      grossPnl: Number(insertedTrade.net_pnl_usd || 0),
      netPnl: Number(insertedTrade.net_pnl_usd || 0),
      source: 'MANUAL',
      events: [],
      screenshots: [],
      review: {
        isComplete: Boolean(insertedTrade.notes || insertedTrade.setup),
        strategy: insertedTrade.setup || '',
        entryRationale: insertedTrade.notes || '',
        marketConditions: 'Trending Bullish',
        emotionalState: ['Disciplined'],
        ruleAdherence: 'Strictly Followed',
        mistakes: '',
        lessonsLearned: '',
        followUpNotes: '',
      },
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
    if (updates.symbol !== undefined) payload.instrument = updates.symbol.toUpperCase();
    if (updates.direction !== undefined) payload.direction = updates.direction;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.entryPrice !== undefined) payload.entry_price = updates.entryPrice;
    if (updates.exitPrice !== undefined) payload.exit_price = updates.exitPrice;
    if (updates.volume !== undefined) payload.quantity = updates.volume;
    if (updates.stopLoss !== undefined) payload.stop_loss = updates.stopLoss;
    if (updates.takeProfit !== undefined) payload.take_profit = updates.takeProfit;
    if (updates.entryTime !== undefined) payload.opened_at = updates.entryTime;
    if (updates.exitTime !== undefined) payload.closed_at = updates.exitTime;
    if (updates.netPnl !== undefined) payload.net_pnl_usd = updates.netPnl;
    if (updates.review?.strategy !== undefined) payload.setup = updates.review.strategy;
    if (updates.review?.entryRationale !== undefined) payload.notes = updates.review.entryRationale;

    const { data: updatedTrade, error } = await this.client
      .from('trades')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error || !updatedTrade) {
      throw new Error(`Failed to update trade: ${error?.message}`);
    }

    return {
      id: updatedTrade.id,
      journalId: updatedTrade.account_id,
      symbol: updatedTrade.instrument,
      direction: updatedTrade.direction,
      status: updatedTrade.status,
      entryTime: updatedTrade.opened_at,
      exitTime: updatedTrade.closed_at || undefined,
      entryPrice: Number(updatedTrade.entry_price),
      exitPrice: updatedTrade.exit_price ? Number(updatedTrade.exit_price) : undefined,
      volume: Number(updatedTrade.quantity),
      stopLoss: updatedTrade.stop_loss ? Number(updatedTrade.stop_loss) : undefined,
      takeProfit: updatedTrade.take_profit ? Number(updatedTrade.take_profit) : undefined,
      commission: 0,
      swap: 0,
      grossPnl: Number(updatedTrade.net_pnl_usd || 0),
      netPnl: Number(updatedTrade.net_pnl_usd || 0),
      source: 'MANUAL',
      events: [],
      screenshots: [],
      review: {
        isComplete: Boolean(updatedTrade.notes || updatedTrade.setup),
        strategy: updatedTrade.setup || '',
        entryRationale: updatedTrade.notes || '',
        marketConditions: 'Trending Bullish',
        emotionalState: ['Disciplined'],
        ruleAdherence: 'Strictly Followed',
        mistakes: '',
        lessonsLearned: '',
        followUpNotes: '',
      },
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
      throw new Error(`Failed to delete trade: ${error.message}`);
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
      console.warn('Failed to query account_dashboard_stats view:', error.message);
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
    const userId = await this.getUserId();
    const { data, error } = await this.client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data) {
      return {
        ...SEED_USER_SETTINGS,
        traderName: 'Trader',
        timeZone: 'UTC',
      };
    }

    return {
      ...SEED_USER_SETTINGS,
      traderName: data.display_name || 'Trader',
      timeZone: data.timezone || 'UTC',
    };
  }

  async updateUserSettings(updates: Partial<UserSettings>): Promise<UserSettings> {
    const userId = await this.getUserId();
    const payload: any = {
      updated_at: new Date().toISOString(),
    };

    if (updates.traderName) payload.display_name = updates.traderName;
    if (updates.timeZone) payload.timezone = updates.timeZone;

    await this.client
      .from('profiles')
      .upsert({
        id: userId,
        ...payload,
      });

    return this.getUserSettings();
  }

  // --- DATA EXPORT & HOUSEKEEPING ---

  exportDataAsJSON(): string {
    return JSON.stringify({ note: 'Export available through cloud dashboard' });
  }

  exportTradesAsCSV(): string {
    return 'Instrument,Direction,Status,Opened At,Closed At,Entry Price,Exit Price,Quantity,Net PnL (USD)\n';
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
      console.warn('Failed to load mt5_connections:', error.message);
      return [];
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
      throw new Error(`Failed to create MT5 connection: ${error?.message}`);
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
        is_active: true,
      });

    if (error) {
      throw new Error(`Failed to store MT5 ingest token: ${error.message}`);
    }

    return { plaintextToken };
  }

  async deleteMt5Connection(id: string): Promise<boolean> {
    const userId = await this.getUserId();
    const { error } = await this.client
      .from('mt5_connections')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`Failed to delete connection: ${error.message}`);
    }
    return true;
  }
}
