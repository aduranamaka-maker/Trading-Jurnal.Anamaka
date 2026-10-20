import { SupabaseClient } from '@supabase/supabase-js';
import { Journal, Trade, TradeEvent, TradeReview, ScreenshotMeta, UserSettings } from '../types';
import { ITradeRepository } from './tradeRepository';
import { SEED_USER_SETTINGS } from './seedData';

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

export interface MT5IngestTokenRecord {
  id: string;
  connectionId: string;
  tokenPrefix: string;
  name: string;
  isActive: boolean;
  lastUsedAt?: string;
  createdAt: string;
}

/**
 * Supabase-backed implementation of ITradeRepository.
 * Uses PostgreSQL with Row Level Security (RLS) linked to auth.users.
 */
export class SupabaseTradeRepository implements ITradeRepository {
  private client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private async getUserId(): Promise<string> {
    const { data: { user }, error } = await this.client.auth.getUser();
    if (error || !user) {
      throw new Error('User is not authenticated with Supabase');
    }
    return user.id;
  }

  // --- JOURNALS ---

  async getJournals(): Promise<Journal[]> {
    const userId = await this.getUserId();
    const { data, error } = await this.client
      .from('journals')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load journals: ${error.message}`);
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      name: row.name,
      description: row.description || '',
      accountLabel: row.account_label,
      currency: row.currency,
      initialBalance: Number(row.initial_balance),
      currentBalance: Number(row.current_balance),
      status: row.status,
      colorTag: row.color_tag,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async getJournalById(id: string): Promise<Journal | null> {
    const userId = await this.getUserId();
    const { data, error } = await this.client
      .from('journals')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !data) return null;

    return {
      id: data.id,
      name: data.name,
      description: data.description || '',
      accountLabel: data.account_label,
      currency: data.currency,
      initialBalance: Number(data.initial_balance),
      currentBalance: Number(data.current_balance),
      status: data.status,
      colorTag: data.color_tag,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async createJournal(data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>): Promise<Journal> {
    const userId = await this.getUserId();
    const { data: inserted, error } = await this.client
      .from('journals')
      .insert({
        user_id: userId,
        name: data.name,
        description: data.description,
        account_label: data.accountLabel,
        currency: data.currency,
        initial_balance: data.initialBalance,
        current_balance: data.currentBalance,
        status: data.status,
        color_tag: data.colorTag,
      })
      .select()
      .single();

    if (error || !inserted) {
      throw new Error(`Failed to create journal: ${error?.message}`);
    }

    return {
      id: inserted.id,
      name: inserted.name,
      description: inserted.description || '',
      accountLabel: inserted.account_label,
      currency: inserted.currency,
      initialBalance: Number(inserted.initial_balance),
      currentBalance: Number(inserted.current_balance),
      status: inserted.status,
      colorTag: inserted.color_tag,
      createdAt: inserted.created_at,
      updatedAt: inserted.updated_at,
    };
  }

  async updateJournal(id: string, updates: Partial<Journal>): Promise<Journal> {
    const userId = await this.getUserId();
    const payload: any = { updated_at: new Date().toISOString() };
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.accountLabel !== undefined) payload.account_label = updates.accountLabel;
    if (updates.currency !== undefined) payload.currency = updates.currency;
    if (updates.initialBalance !== undefined) payload.initial_balance = updates.initialBalance;
    if (updates.currentBalance !== undefined) payload.current_balance = updates.currentBalance;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.colorTag !== undefined) payload.color_tag = updates.colorTag;

    const { data, error } = await this.client
      .from('journals')
      .update(payload)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to update journal: ${error?.message}`);
    }

    return {
      id: data.id,
      name: data.name,
      description: data.description || '',
      accountLabel: data.account_label,
      currency: data.currency,
      initialBalance: Number(data.initial_balance),
      currentBalance: Number(data.current_balance),
      status: data.status,
      colorTag: data.color_tag,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async deleteJournal(id: string): Promise<boolean> {
    const userId = await this.getUserId();
    const { error } = await this.client
      .from('journals')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`Failed to delete journal: ${error.message}`);
    }
    return true;
  }

  // --- TRADES ---

  async getTrades(): Promise<Trade[]> {
    const userId = await this.getUserId();

    // Query trades with joined trade_reviews, trade_events, and trade_screenshots
    const { data: tradesData, error } = await this.client
      .from('trades')
      .select(`
        *,
        trade_reviews (*),
        trade_events (*),
        trade_screenshots (*)
      `)
      .eq('user_id', userId)
      .order('entry_time', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch trades: ${error.message}`);
    }

    return (tradesData || []).map((t: any) => {
      const reviewRow = t.trade_reviews && t.trade_reviews.length > 0 ? t.trade_reviews[0] : null;
      const review: TradeReview = reviewRow
        ? {
            isComplete: reviewRow.is_complete,
            strategy: reviewRow.strategy || '',
            entryRationale: reviewRow.entry_rationale || '',
            marketConditions: reviewRow.market_conditions || 'Trending Bullish',
            emotionalState: reviewRow.emotional_state || ['Disciplined'],
            ruleAdherence: reviewRow.rule_adherence || 'Strictly Followed',
            mistakes: reviewRow.mistakes || '',
            lessonsLearned: reviewRow.lessons_learned || '',
            followUpNotes: reviewRow.follow_up_notes || '',
            rating: reviewRow.rating || 4,
          }
        : {
            isComplete: false,
            strategy: '',
            entryRationale: '',
            marketConditions: 'Trending Bullish',
            emotionalState: ['Disciplined'],
            ruleAdherence: 'Strictly Followed',
            mistakes: '',
            lessonsLearned: '',
            followUpNotes: '',
          };

      const events: TradeEvent[] = (t.trade_events || [])
        .sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
        .map((ev: any) => ({
          id: ev.id,
          timestamp: ev.timestamp,
          type: ev.event_type,
          price: ev.price ? Number(ev.price) : undefined,
          volume: ev.volume ? Number(ev.volume) : undefined,
          sl: ev.sl ? Number(ev.sl) : undefined,
          tp: ev.tp ? Number(ev.tp) : undefined,
          realizedPnl: ev.realized_pnl !== null ? Number(ev.realized_pnl) : undefined,
          note: ev.note || '',
        }));

      const screenshots: ScreenshotMeta[] = (t.trade_screenshots || []).map((sc: any) => ({
        id: sc.id,
        type: sc.screenshot_type,
        timeframe: sc.timeframe,
        timestamp: sc.timestamp,
        caption: sc.caption,
        url: sc.storage_path,
      }));

      return {
        id: t.id,
        journalId: t.journal_id,
        symbol: t.symbol,
        direction: t.direction,
        status: t.status,
        entryTime: t.entry_time,
        exitTime: t.exit_time || undefined,
        entryPrice: Number(t.entry_price),
        exitPrice: t.exit_price ? Number(t.exit_price) : undefined,
        volume: Number(t.volume),
        stopLoss: t.stop_loss ? Number(t.stop_loss) : undefined,
        takeProfit: t.take_profit ? Number(t.take_profit) : undefined,
        commission: Number(t.commission || 0),
        swap: Number(t.swap || 0),
        grossPnl: Number(t.gross_pnl || 0),
        netPnl: Number(t.net_pnl || 0),
        rMultiple: t.r_multiple !== null ? Number(t.r_multiple) : undefined,
        pips: t.pips !== null ? Number(t.pips) : undefined,
        mt5Ticket: t.mt5_ticket || undefined,
        mt5Account: t.mt5_account || undefined,
        brokerServer: t.broker_server || undefined,
        source: t.source,
        events,
        screenshots,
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

    // 1. Insert trade row
    const { data: insertedTrade, error: tradeErr } = await this.client
      .from('trades')
      .insert({
        user_id: userId,
        journal_id: data.journalId,
        symbol: data.symbol,
        direction: data.direction,
        status: data.status,
        entry_time: data.entryTime,
        exit_time: data.exitTime || null,
        entry_price: data.entryPrice,
        exit_price: data.exitPrice || null,
        volume: data.volume,
        stop_loss: data.stopLoss || null,
        take_profit: data.takeProfit || null,
        commission: data.commission,
        swap: data.swap,
        gross_pnl: data.grossPnl,
        net_pnl: data.netPnl,
        r_multiple: data.rMultiple || null,
        pips: data.pips || null,
        mt5_ticket: data.mt5Ticket || null,
        mt5_account: data.mt5Account || null,
        broker_server: data.brokerServer || null,
        source: data.source,
      })
      .select()
      .single();

    if (tradeErr || !insertedTrade) {
      throw new Error(`Failed to create trade: ${tradeErr?.message}`);
    }

    const tradeId = insertedTrade.id;

    // 2. Insert Review row
    if (data.review) {
      await this.client.from('trade_reviews').insert({
        user_id: userId,
        trade_id: tradeId,
        is_complete: data.review.isComplete,
        strategy: data.review.strategy,
        entry_rationale: data.review.entryRationale,
        market_conditions: data.review.marketConditions,
        emotional_state: data.review.emotionalState,
        rule_adherence: data.review.ruleAdherence,
        mistakes: data.review.mistakes,
        lessons_learned: data.review.lessonsLearned,
        follow_up_notes: data.review.followUpNotes,
        rating: data.review.rating || 4,
      });
    }

    // 3. Insert Events rows
    if (data.events && data.events.length > 0) {
      const eventRows = data.events.map((ev) => ({
        user_id: userId,
        trade_id: tradeId,
        event_type: ev.type,
        timestamp: ev.timestamp,
        price: ev.price || null,
        volume: ev.volume || null,
        sl: ev.sl || null,
        tp: ev.tp || null,
        realized_pnl: ev.realizedPnl !== undefined ? ev.realizedPnl : null,
        note: ev.note || null,
      }));
      await this.client.from('trade_events').insert(eventRows);
    }

    // Update journal current balance
    const journal = await this.getJournalById(data.journalId);
    if (journal) {
      await this.updateJournal(data.journalId, {
        currentBalance: journal.currentBalance + data.netPnl,
      });
    }

    return (await this.getTradeById(tradeId))!;
  }

  async updateTrade(id: string, updates: Partial<Trade>): Promise<Trade> {
    const userId = await this.getUserId();
    const tradePayload: any = { updated_at: new Date().toISOString() };

    if (updates.journalId !== undefined) tradePayload.journal_id = updates.journalId;
    if (updates.symbol !== undefined) tradePayload.symbol = updates.symbol;
    if (updates.direction !== undefined) tradePayload.direction = updates.direction;
    if (updates.status !== undefined) tradePayload.status = updates.status;
    if (updates.entryTime !== undefined) tradePayload.entry_time = updates.entryTime;
    if (updates.exitTime !== undefined) tradePayload.exit_time = updates.exitTime;
    if (updates.entryPrice !== undefined) tradePayload.entry_price = updates.entryPrice;
    if (updates.exitPrice !== undefined) tradePayload.exit_price = updates.exitPrice;
    if (updates.volume !== undefined) tradePayload.volume = updates.volume;
    if (updates.stopLoss !== undefined) tradePayload.stop_loss = updates.stopLoss;
    if (updates.takeProfit !== undefined) tradePayload.take_profit = updates.takeProfit;
    if (updates.commission !== undefined) tradePayload.commission = updates.commission;
    if (updates.swap !== undefined) tradePayload.swap = updates.swap;
    if (updates.grossPnl !== undefined) tradePayload.gross_pnl = updates.grossPnl;
    if (updates.netPnl !== undefined) tradePayload.net_pnl = updates.netPnl;
    if (updates.rMultiple !== undefined) tradePayload.r_multiple = updates.rMultiple;
    if (updates.pips !== undefined) tradePayload.pips = updates.pips;

    const { error: tradeErr } = await this.client
      .from('trades')
      .update(tradePayload)
      .eq('id', id)
      .eq('user_id', userId);

    if (tradeErr) {
      throw new Error(`Failed to update trade: ${tradeErr.message}`);
    }

    // Update review if provided
    if (updates.review) {
      const { error: revErr } = await this.client
        .from('trade_reviews')
        .upsert({
          user_id: userId,
          trade_id: id,
          is_complete: updates.review.isComplete,
          strategy: updates.review.strategy,
          entry_rationale: updates.review.entryRationale,
          market_conditions: updates.review.marketConditions,
          emotional_state: updates.review.emotionalState,
          rule_adherence: updates.review.ruleAdherence,
          mistakes: updates.review.mistakes,
          lessons_learned: updates.review.lessonsLearned,
          follow_up_notes: updates.review.followUpNotes,
          rating: updates.review.rating,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'trade_id' });

      if (revErr) {
        throw new Error(`Failed to update trade review: ${revErr.message}`);
      }
    }

    return (await this.getTradeById(id))!;
  }

  async deleteTrade(id: string): Promise<boolean> {
    const userId = await this.getUserId();
    const trade = await this.getTradeById(id);
    if (!trade) return false;

    const { error } = await this.client
      .from('trades')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (error) {
      throw new Error(`Failed to delete trade: ${error.message}`);
    }

    // Adjust journal balance
    const journal = await this.getJournalById(trade.journalId);
    if (journal) {
      await this.updateJournal(trade.journalId, {
        currentBalance: journal.currentBalance - trade.netPnl,
      });
    }

    return true;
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
      return SEED_USER_SETTINGS;
    }

    return {
      traderName: data.trader_name || 'Trader',
      email: data.email || '',
      tradingBio: data.trading_bio || '',
      experienceLevel: data.experience_level || 'Intermediate',
      theme: data.theme || 'dark',
      currency: data.currency || 'USD',
      timeZone: data.time_zone || 'America/New_York',
      dateFormat: data.date_format || 'YYYY-MM-DD',
      defaultRiskPercent: Number(data.default_risk_percent || 1.0),
      favoriteSymbols: data.favorite_symbols || ['EURUSD', 'GBPUSD', 'XAUUSD', 'NAS100'],
      strategies: data.strategies || ['ICT Fair Value Gap (FVG)', 'London Session Liquidity Sweep'],
      compactTableView: false,
    };
  }

  async updateUserSettings(updates: Partial<UserSettings>): Promise<UserSettings> {
    const userId = await this.getUserId();
    const payload: any = { updated_at: new Date().toISOString() };

    if (updates.traderName !== undefined) payload.trader_name = updates.traderName;
    if (updates.email !== undefined) payload.email = updates.email;
    if (updates.tradingBio !== undefined) payload.trading_bio = updates.tradingBio;
    if (updates.experienceLevel !== undefined) payload.experience_level = updates.experienceLevel;
    if (updates.theme !== undefined) payload.theme = updates.theme;
    if (updates.currency !== undefined) payload.currency = updates.currency;
    if (updates.timeZone !== undefined) payload.time_zone = updates.timeZone;
    if (updates.dateFormat !== undefined) payload.date_format = updates.dateFormat;
    if (updates.defaultRiskPercent !== undefined) payload.default_risk_percent = updates.defaultRiskPercent;
    if (updates.favoriteSymbols !== undefined) payload.favorite_symbols = updates.favoriteSymbols;
    if (updates.strategies !== undefined) payload.strategies = updates.strategies;

    const { error } = await this.client
      .from('profiles')
      .upsert({ id: userId, ...payload });

    if (error) {
      throw new Error(`Failed to update profile: ${error.message}`);
    }

    return this.getUserSettings();
  }

  // --- MT5 CONNECTIONS & TOKENS ---

  async getMt5Connections(): Promise<MT5ConnectionRecord[]> {
    const userId = await this.getUserId();
    const { data, error } = await this.client
      .from('mt5_connections')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`Failed to load MT5 connections: ${error.message}`);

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
        account_label: accountLabel.trim(),
        broker_server: brokerServer ? brokerServer.trim() : null,
        status: 'DISCONNECTED',
      })
      .select()
      .single();

    if (error || !data) throw new Error(`Failed to create MT5 connection: ${error?.message}`);

    return {
      id: data.id,
      accountLabel: data.account_label,
      brokerServer: data.broker_server || undefined,
      status: data.status,
      createdAt: data.created_at,
    };
  }

  async deleteMt5Connection(connectionId: string): Promise<boolean> {
    const userId = await this.getUserId();
    const { error } = await this.client
      .from('mt5_connections')
      .delete()
      .eq('id', connectionId)
      .eq('user_id', userId);

    if (error) throw new Error(`Failed to delete connection: ${error.message}`);
    return true;
  }

  async generateMt5Token(connectionId: string, name: string = 'MT5 EA Token'): Promise<{ plaintextToken: string; tokenRecord: MT5IngestTokenRecord }> {
    const userId = await this.getUserId();
    // Generate high-entropy 32-byte cryptographically random token
    const randomBytes = new Uint8Array(24);
    crypto.getRandomValues(randomBytes);
    const tokenSuffix = Array.from(randomBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    const plaintextToken = `tj_live_ea_${tokenSuffix}`;

    // SHA-256 hash of the token for database storage
    const msgBuffer = new TextEncoder().encode(plaintextToken);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const tokenHash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

    const tokenPrefix = plaintextToken.slice(0, 18) + '...';

    const { data, error } = await this.client
      .from('mt5_ingest_tokens')
      .insert({
        user_id: userId,
        connection_id: connectionId,
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        name: name.trim(),
        is_active: true,
      })
      .select()
      .single();

    if (error || !data) throw new Error(`Failed to create ingest token: ${error?.message}`);

    return {
      plaintextToken,
      tokenRecord: {
        id: data.id,
        connectionId: data.connection_id,
        tokenPrefix: data.token_prefix,
        name: data.name,
        isActive: data.is_active,
        createdAt: data.created_at,
      },
    };
  }

  async revokeMt5Token(tokenId: string): Promise<boolean> {
    const userId = await this.getUserId();
    const { error } = await this.client
      .from('mt5_ingest_tokens')
      .update({ is_active: false })
      .eq('id', tokenId)
      .eq('user_id', userId);

    if (error) throw new Error(`Failed to revoke token: ${error.message}`);
    return true;
  }

  // --- EXPORTS & RESETS ---

  exportDataAsJSON(): string {
    return JSON.stringify({ message: 'Cloud export available via query' }, null, 2);
  }

  exportTradesAsCSV(): string {
    return 'Trade ID,Symbol,Direction,Net PnL\n';
  }

  async resetToSeedData(): Promise<void> {
    // Cloud account does not reset to seed data automatically to prevent data loss
    throw new Error('Resetting seed data is only applicable in Local Demo Mode');
  }

  async clearAllData(): Promise<void> {
    const userId = await this.getUserId();
    await this.client.from('trades').delete().eq('user_id', userId);
    await this.client.from('journals').delete().eq('user_id', userId);
  }
}
