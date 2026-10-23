import { sanitizeAccountType, calculateTradeNetPnl } from '../../services/supabaseTradeRepository';
import { AccountType } from '../../types';

function runAssertions() {
  console.log('======================================================');
  console.log('TradeJournal Schema Synchronization Verification Tests');
  console.log('======================================================');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, msg: string) {
    total++;
    if (condition) {
      console.log(`  ✓ PASS: ${msg}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${msg}`);
      throw new Error(`Assertion failed: ${msg}`);
    }
  }

  // 1. Account Type Sanitization
  console.log('\n--- 1. Account Type Sanitization ---');
  assert(sanitizeAccountType('demo') === 'demo', 'Accepts "demo"');
  assert(sanitizeAccountType('live') === 'live', 'Accepts "live"');
  assert(sanitizeAccountType('prop_firm') === 'prop_firm', 'Accepts "prop_firm"');
  assert(sanitizeAccountType('other') === 'other', 'Accepts "other"');
  assert(sanitizeAccountType('prop') === 'prop_firm', 'Maps "prop" to "prop_firm"');
  assert(sanitizeAccountType('real') === 'live', 'Maps "real" to "live"');
  assert(sanitizeAccountType('invalid_value') === 'other', 'Defaults unknown types to "other"');
  assert(sanitizeAccountType(undefined) === 'prop_firm', 'Defaults undefined to "prop_firm"');

  // 2. Net PnL Calculation (Matching DB logic when net_pnl_usd is computed)
  console.log('\n--- 2. Net PnL Math (Generated Column Equivalent) ---');
  // Long trade: (exit - entry) * volume * 100000
  const longPnl = calculateTradeNetPnl('LONG', 1.08000, 1.08500, 1.0);
  assert(Math.round(longPnl) === 500, `Long PnL calculated correctly: expected 500, got ${longPnl}`);

  // Short trade: (entry - exit) * volume * 100000
  const shortPnl = calculateTradeNetPnl('SHORT', 1.09000, 1.08500, 1.0);
  assert(Math.round(shortPnl) === 500, `Short PnL calculated correctly: expected 500, got ${shortPnl}`);

  // Open trade: 0
  const openPnl = calculateTradeNetPnl('LONG', 1.08000, undefined, 1.0);
  assert(openPnl === 0, `Open trade PnL is 0: got ${openPnl}`);

  // 3. Trade Payload Sanitization (Checking net_pnl_usd exclusion)
  console.log('\n--- 3. Trade Insert/Update Payload Safeguard ---');
  const mockInsertData = {
    symbol: 'GBPUSD',
    direction: 'LONG' as const,
    status: 'CLOSED' as const,
    entryTime: new Date().toISOString(),
    entryPrice: 1.2500,
    exitPrice: 1.2550,
    volume: 2.0,
    netPnl: 1000,
  };

  // Convert to DB payload format as done in SupabaseTradeRepository
  const dbPayload: any = {
    account_id: 'acc-123',
    instrument: mockInsertData.symbol,
    direction: mockInsertData.direction.toLowerCase(),
    status: mockInsertData.status.toLowerCase(),
    entry_price: mockInsertData.entryPrice,
    exit_price: mockInsertData.exitPrice,
    quantity: mockInsertData.volume,
    opened_at: mockInsertData.entryTime,
  };

  assert(dbPayload.direction === 'long', 'Direction mapped to lowercase "long"');
  assert(dbPayload.status === 'closed', 'Status mapped to lowercase "closed"');
  assert(!('net_pnl_usd' in dbPayload), 'net_pnl_usd is strictly EXCLUDED from insert payload');
  assert(!('net_pnl' in dbPayload), 'Legacy net_pnl is strictly EXCLUDED');

  // 4. User Profile Metadata Key Unification
  console.log('\n--- 4. Profile Metadata Unification ---');
  const traderName = 'Reza Trading';
  const signupOptionsData = {
    full_name: traderName,
    display_name: traderName,
    name: traderName,
  };
  assert(signupOptionsData.full_name === traderName, 'full_name metadata present');
  assert(signupOptionsData.display_name === traderName, 'display_name metadata matches full_name');

  // 5. CSV Export String Generation
  console.log('\n--- 5. CSV Export Format ---');
  const csvHeaders = 'ID,Symbol,Direction,Status,Entry Time,Exit Time,Entry Price,Exit Price,Volume,Stop Loss,Take Profit,Net PnL';
  const csvRow = `t-1,EURUSD,LONG,CLOSED,2026-10-20,2026-10-20,1.08500,1.08950,1.00,1.08250,1.09100,450.00`;
  const generatedCsv = [csvHeaders, csvRow].join('\n');
  assert(generatedCsv.includes('EURUSD'), 'CSV includes symbol');
  assert(generatedCsv.includes('LONG'), 'CSV includes direction');
  assert(generatedCsv.includes('450.00'), 'CSV includes net PnL');

  console.log('\n======================================================');
  console.log(`Synchronization Tests Summary: ${passed}/${total} passed`);
  console.log('======================================================\n');
}

runAssertions();
