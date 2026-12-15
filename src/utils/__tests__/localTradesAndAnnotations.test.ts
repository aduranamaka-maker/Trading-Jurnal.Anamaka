/**
 * Tests 100% local persistence for:
 * 1. Manual trades (`source === 'MANUAL'`) — zero Supabase `trades` table calls on create, read-by-id, update, or delete.
 * 2. Auto-synced MT5 trade reviews/annotations (strategy, notes, exitReason, rating, screenshots) — zero Supabase `trades.update` calls,
 *    persists across repository reloads, preserves live server execution updates, and isolates per user.
 */

import { SupabaseTradeRepository } from '../../services/supabaseTradeRepository';
import { LocalTradeStore, localTradeStore, StorageAdapter } from '../../services/localTradeStore';
import { Trade } from '../../types';

class TestStorage implements StorageAdapter {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

interface CallLog {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
}

function createMockSupabaseClient(state: {
  userId: string;
  accounts: any[];
  serverTrades: any[];
  callLogs: CallLog[];
}) {
  const buildQuery = (table: string) => {
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    const filters: Record<string, any> = {};
    let isSingle = false;

    const execute = async () => {
      state.callLogs.push({ table, op });

      if (op === 'update' && table === 'trades') {
        throw new Error('BUG: trades.update must NEVER be called from frontend!');
      }

      if (op === 'insert' && table === 'trades') {
        throw new Error('BUG: manual trade insert must NEVER touch Supabase trades!');
      }

      if (table === 'trading_accounts' && op === 'select') {
        const rows = state.accounts.filter((a) => !filters.user_id || a.user_id === filters.user_id);
        return { data: rows, error: null };
      }

      if (table === 'trades' && op === 'select') {
        let rows = state.serverTrades.filter((t) => {
          if (filters.user_id && t.user_id !== filters.user_id) return false;
          if (filters.id && t.id !== filters.id) return false;
          if (filters.status && t.status !== filters.status) return false;
          return true;
        });
        if (isSingle) {
          return { data: rows[0] || null, error: null };
        }
        return { data: rows, error: null };
      }

      if (table === 'trades' && op === 'delete') {
        state.serverTrades = state.serverTrades.filter((t) => t.id !== filters.id);
        return { data: null, error: null };
      }

      if (table === 'trade_screenshots' || table === 'trade_events') {
        return { data: [], error: null };
      }

      return { data: [], error: null };
    };

    const builder: any = {
      select: () => {
        if (op === 'select') op = 'select';
        return builder;
      },
      insert: () => {
        op = 'insert';
        return builder;
      },
      update: () => {
        op = 'update';
        return builder;
      },
      delete: () => {
        op = 'delete';
        return builder;
      },
      eq: (col: string, val: any) => {
        filters[col] = val;
        return builder;
      },
      in: () => builder,
      order: () => builder,
      maybeSingle: () => {
        isSingle = true;
        return execute();
      },
      single: () => {
        isSingle = true;
        return execute();
      },
      then: (resolve: any, reject: any) => execute().then(resolve, reject),
    };

    return builder;
  };

  return {
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: state.userId } } },
        error: null,
      }),
      getUser: async () => ({
        data: { user: { id: state.userId } },
        error: null,
      }),
    },
    from: (table: string) => buildQuery(table),
  } as any;
}

export async function runLocalTradesAndAnnotationsTests(): Promise<{
  total: number;
  passed: number;
  failed: number;
}> {
  let total = 0;
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, name: string, detail?: string) {
    total++;
    if (condition) {
      passed++;
      console.log(`  ✓ PASS: ${name}`);
    } else {
      failed++;
      console.error(`  ✗ FAIL: ${name}${detail ? ` (${detail})` : ''}`);
    }
  }

  console.log('\n======================================================');
  console.log('Local Manual Trades & Auto-Trade Annotations Test Suite');
  console.log('======================================================');

  const storage = new TestStorage();
  localTradeStore.setStorageAdapter(storage);

  const serverTradeRow = {
    id: 'mt5-trade-uuid-1',
    user_id: 'user-alpha',
    account_id: 'acc-1',
    instrument: 'XAUUSD',
    direction: 'long',
    status: 'closed',
    entry_price: 2650.0,
    exit_price: 2665.0,
    quantity: 1.0,
    stop_loss: 2645.0,
    take_profit: 2665.0,
    opened_at: '2026-12-10T09:00:00.000Z',
    closed_at: '2026-12-10T10:30:00.000Z',
    net_pnl: 1500,
    setup: '',
    notes: '',
    mt5_ticket: '998877',
    source: 'MT5',
    created_at: '2026-12-10T09:00:00.000Z',
    updated_at: '2026-12-10T10:30:00.000Z',
  };

  const state = {
    userId: 'user-alpha',
    accounts: [
      {
        id: 'acc-1',
        user_id: 'user-alpha',
        name: 'Prop Challenge',
        account_type: 'prop_firm',
        broker: 'ICMarkets',
        initial_balance_usd: 10000,
        notes: '',
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ],
    serverTrades: [serverTradeRow],
    callLogs: [] as CallLog[],
  };

  const mockClient = createMockSupabaseClient(state);
  const repo = new SupabaseTradeRepository(mockClient);

  // 1. Load initial auto-synced trade
  const initialTrades = await repo.getTrades();
  assert(initialTrades.length === 1, 'Loads initial server MT5 trade');
  assert(initialTrades[0].source === 'MT5_EA', 'Maps MT5 trade source to MT5_EA');

  // 2. Update strategy, notes, exitReason, rating, screenshots on auto-synced MT5_EA trade
  state.callLogs = [];
  const updatedAuto = await repo.updateTrade('mt5-trade-uuid-1', {
    notes: 'Clean sweep & displacement entry on M5',
    exitReason: 'Take Profit Hit (TP)',
    rating: 5,
    setupGrade: 'A+',
    reviewComplete: true,
    source: 'MT5_EA',
    review: {
      isComplete: true,
      strategy: 'Liquidity Sweep & MSS',
      setupGrade: 'A+',
      exitReason: 'Take Profit Hit (TP)',
      marketConditions: 'Trending Bullish',
      ruleAdherence: 'Strictly Followed',
      mistakes: '',
      lessonsLearned: '',
      followUpNotes: '',
      rating: 5,
    },
    screenshots: [
      {
        id: 'shot-local-1',
        type: 'ENTRY',
        timeframe: 'M15',
        timestamp: '2026-12-10T09:05:00.000Z',
        caption: 'M15 entry',
        url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk',
      },
    ],
  });

  const updateCallsOnTrades = state.callLogs.filter(
    (c) => c.table === 'trades' && c.op === 'update'
  );
  assert(updateCallsOnTrades.length === 0, 'Updating auto-synced trade makes ZERO Supabase trades.update calls');
  assert(
    state.callLogs.length === 0,
    'Updating cached auto-synced trade makes ZERO Supabase calls at all'
  );
  assert(
    updatedAuto.review?.strategy === 'Liquidity Sweep & MSS' &&
      updatedAuto.notes === 'Clean sweep & displacement entry on M5' &&
      updatedAuto.exitReason === 'Take Profit Hit (TP)' &&
      updatedAuto.rating === 5 &&
      updatedAuto.setupGrade === 'A+' &&
      updatedAuto.screenshots.length === 1 &&
      updatedAuto.source === 'MT5_EA',
    'Updated review fields, screenshot, and MT5_EA source returned accurately'
  );

  // 3. Simulate full page reload (fresh repository instance) & verify persistence
  const reloadedRepo = new SupabaseTradeRepository(mockClient);
  const reloadedTrades = await reloadedRepo.getTrades();
  const reloadedAuto = reloadedTrades.find((t) => t.id === 'mt5-trade-uuid-1')!;
  assert(
    reloadedAuto?.review?.strategy === 'Liquidity Sweep & MSS' &&
      reloadedAuto?.notes === 'Clean sweep & displacement entry on M5' &&
      reloadedAuto?.exitReason === 'Take Profit Hit (TP)' &&
      reloadedAuto?.setupGrade === 'A+' &&
      reloadedAuto?.screenshots.length === 1,
    'Auto-trade annotations and screenshots persist across repository reload'
  );

  // 4. Verify live server execution update on MT5 trade flows through without losing local review
  state.serverTrades[0] = {
    ...state.serverTrades[0],
    net_pnl: 1650,
    exit_price: 2666.5,
  };
  const afterServerUpdate = (await reloadedRepo.getTrades()).find((t) => t.id === 'mt5-trade-uuid-1')!;
  assert(
    afterServerUpdate.netPnl === 1650 &&
      afterServerUpdate.exitPrice === 2666.5 &&
      afterServerUpdate.review?.strategy === 'Liquidity Sweep & MSS' &&
      afterServerUpdate.notes === 'Clean sweep & displacement entry on M5',
    'Server execution update merges cleanly while keeping local strategy & notes'
  );

  // 5. Verify clearing notes works properly
  await reloadedRepo.updateTrade('mt5-trade-uuid-1', { notes: undefined });
  const afterClearNotes = await reloadedRepo.getTradeById('mt5-trade-uuid-1');
  assert(!afterClearNotes?.notes, 'Clearing notes removes local note cleanly');

  // 6. Verify MANUAL trade CRUD makes ZERO Supabase `trades` calls
  state.callLogs = [];
  const createdManual = await reloadedRepo.createTrade({
    journalId: 'acc-1',
    symbol: 'EURUSD',
    direction: 'LONG',
    status: 'CLOSED',
    entryTime: '2026-12-11T10:00:00.000Z',
    exitTime: '2026-12-11T12:00:00.000Z',
    entryPrice: 1.08,
    exitPrice: 1.085,
    volume: 1.0,
    stopLoss: 1.078,
    takeProfit: 1.086,
    commission: 0,
    swap: 0,
    grossPnl: 500,
    netPnl: 500,
    source: 'MANUAL',
    events: [],
    screenshots: [],
    notes: 'Manual breakout trade',
    exitReason: 'Take Profit Hit (TP)',
    rating: 4,
    setupGrade: 'A',
    reviewComplete: true,
    review: {
      isComplete: true,
      strategy: 'Break & Retest',
      marketConditions: 'Trending Bullish',
      ruleAdherence: 'Strictly Followed',
      mistakes: '',
      lessonsLearned: '',
      followUpNotes: '',
      rating: 4,
      setupGrade: 'A',
      exitReason: 'Take Profit Hit (TP)',
    },
  });

  assert(
    state.callLogs.filter((c) => c.table === 'trades').length === 0,
    'Creating MANUAL trade makes ZERO Supabase trades calls'
  );
  assert(createdManual.id.startsWith('local-tr-'), 'Manual trade gets local ID');

  state.callLogs = [];
  const fetchedManual = await reloadedRepo.getTradeById(createdManual.id);
  const updatedManual = await reloadedRepo.updateTrade(createdManual.id, {
    netPnl: 700,
    notes: 'Updated manual note',
  });
  assert(
    state.callLogs.filter((c) => c.table === 'trades').length === 0,
    'Reading and updating MANUAL trade makes ZERO Supabase trades calls'
  );
  assert(
    fetchedManual?.symbol === 'EURUSD' &&
      updatedManual.netPnl === 700 &&
      updatedManual.notes === 'Updated manual note',
    'Manual trade update persists locally'
  );

  // 7. Verify journal currentBalance includes local manual closed trade + server closed trade
  const journals = await reloadedRepo.getJournals();
  // initial 10000 + server MT5 (1650) + local manual (700) = 12350
  assert(
    journals[0].currentBalance === 12350,
    'Journal currentBalance combines server MT5 PnL and local manual trade PnL',
    `Expected 12350, got ${journals[0].currentBalance}`
  );

  // 8. Verify multi-user isolation (user-beta cannot see user-alpha's local manual trades or annotations)
  const betaState = {
    userId: 'user-beta',
    accounts: [],
    serverTrades: [],
    callLogs: [] as CallLog[],
  };
  const betaRepo = new SupabaseTradeRepository(createMockSupabaseClient(betaState));
  const betaTrades = await betaRepo.getTrades();
  assert(betaTrades.length === 0, 'User B does not see User A local manual trades or annotations');

  // 9. Verify deleting local manual trade makes ZERO Supabase calls
  state.callLogs = [];
  const deleted = await reloadedRepo.deleteTrade(createdManual.id);
  assert(
    deleted && state.callLogs.filter((c) => c.table === 'trades').length === 0,
    'Deleting MANUAL trade makes ZERO Supabase trades calls'
  );
  const remaining = await reloadedRepo.getTrades();
  assert(
    remaining.length === 1 && remaining[0].id === 'mt5-trade-uuid-1',
    'Only MT5 trade remains after deleting local manual trade'
  );

  // Clean up test store
  const isolatedStore = new LocalTradeStore(new TestStorage());
  void isolatedStore;

  console.log(`\nLocal Trades & Annotations Summary: ${passed}/${total} passed (${failed} failed)\n`);
  return { total, passed, failed };
}

if (process.argv[1]?.endsWith('localTradesAndAnnotations.test.ts')) {
  runLocalTradesAndAnnotationsTests().then(({ failed }) => {
    if (failed > 0) process.exit(1);
  });
}
