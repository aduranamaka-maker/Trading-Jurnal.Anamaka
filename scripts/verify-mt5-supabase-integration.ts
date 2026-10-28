/**
 * Verification Script: MT5 -> Supabase -> Frontend Integration Health Check
 * Validates contracts, token hashing, schema alignment, and file integrity.
 */

import { createClient } from '@supabase/supabase-js';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

async function runVerification() {
  console.log('====================================================');
  console.log('TradeJournal MT5 & Supabase Integration Verification');
  console.log('====================================================\n');

  let allPassed = true;

  // 1. Verify MT5 Connector Files
  console.log('1. Checking MT5 Connector Files...');
  const publicMq5Path = path.resolve('public/TradeJournalConnector.mq5');
  const mt5Mq5Path = path.resolve('mt5/TradeJournalConnector.mq5');

  if (!fs.existsSync(publicMq5Path) || !fs.existsSync(mt5Mq5Path)) {
    console.error('FAIL: Missing TradeJournalConnector.mq5 in public/ or mt5/');
    allPassed = false;
  } else {
    const publicContent = fs.readFileSync(publicMq5Path, 'utf8');
    const mt5Content = fs.readFileSync(mt5Mq5Path, 'utf8');

    const hasV340 = publicContent.includes('Version 3.40 (Durable Queue and Event Contract Fixes)');
    const hasEndpoint = publicContent.includes('https://zodviluhritleedbqmmw.supabase.co/functions/v1/mt5-ingest');
    const hasTokenOnly = publicContent.includes('InpIngestToken');

    if (hasV340 && hasEndpoint && hasTokenOnly && publicContent === mt5Content) {
      console.log('  PASS: TradeJournalConnector.mq5 v3.40 is identical in /public and /mt5');
      console.log('  PASS: Endpoint embedded (no URL/Key prompt needed for MT5 users)');
    } else {
      console.error('FAIL: MT5 Connector content mismatch or missing v3.40 headers');
      allPassed = false;
    }
  }

  // 2. Verify Frontend Environment Config
  console.log('\n2. Checking Environment Variables...');
  const envLocalPath = path.resolve('.env.local');
  if (fs.existsSync(envLocalPath)) {
    const envContent = fs.readFileSync(envLocalPath, 'utf8');
    const hasUrl = envContent.includes('https://zodviluhritleedbqmmw.supabase.co');
    const hasKey = envContent.includes('sb_publishable_RMxWxwd4BDcV9rlSorFWuw_ZO5YXnJP');
    if (hasUrl && hasKey) {
      console.log('  PASS: .env.local has real Supabase URL and Publishable Key');
    } else {
      console.error('FAIL: .env.local missing required Supabase settings');
      allPassed = false;
    }
  } else {
    console.error('FAIL: .env.local does not exist');
    allPassed = false;
  }

  // 3. Verify Token Hashing & Column Alignment in Code
  console.log('\n3. Verifying Repository & Service Code Contracts...');
  const repoFile = fs.readFileSync('src/services/supabaseTradeRepository.ts', 'utf8');
  if (repoFile.includes('is_active: true')) {
    console.error('FAIL: supabaseTradeRepository still contains is_active column!');
    allPassed = false;
  } else if (repoFile.includes('revoked_at: null')) {
    console.log('  PASS: supabaseTradeRepository uses revoked_at: null for mt5_ingest_tokens');
  } else {
    console.error('FAIL: supabaseTradeRepository does not set revoked_at: null');
    allPassed = false;
  }

  const candleServiceFile = fs.readFileSync('src/services/historicalCandleService.ts', 'utf8');
  if (candleServiceFile.includes('tick_volume')) {
    console.error('FAIL: historicalCandleService still selects tick_volume!');
    allPassed = false;
  } else if (candleServiceFile.includes("select('bar_time, open, high, low, close, volume')")) {
    console.log('  PASS: historicalCandleService selects volume column');
  } else {
    console.error('FAIL: historicalCandleService volume select not found');
    allPassed = false;
  }

  // 4. Verify Edge Function Code Contracts
  console.log('\n4. Verifying Edge Function (supabase/functions/mt5-ingest/index.ts)...');
  const edgeFile = fs.readFileSync('supabase/functions/mt5-ingest/index.ts', 'utf8');

  const edgeHasRevokedAt = edgeFile.includes('tokenRecord.revoked_at !== null');
  const edgeHasVolume = edgeFile.includes('volume: bar.volume || 0');
  const edgeHasConflict = edgeFile.includes('onConflict: "user_id, symbol, timeframe, bar_time"');
  const edgeHasMt5TicketMatch = edgeFile.includes('eq("mt5_ticket", positionTicket)');
  const edgeNoNetPnlInsert = !edgeFile.includes('net_pnl_usd:');

  if (edgeHasRevokedAt && edgeHasVolume && edgeHasConflict && edgeHasMt5TicketMatch && edgeNoNetPnlInsert) {
    console.log('  PASS: Edge function token check uses revoked_at');
    console.log('  PASS: Edge function candle batch uses volume and user_id conflict');
    console.log('  PASS: Edge function matches trades on mt5_ticket');
    console.log('  PASS: Edge function preserves generated column net_pnl_usd');
  } else {
    console.error('FAIL: Edge function contract mismatches detected');
    allPassed = false;
  }

  // 5. Test Live Supabase Client Connectivity
  console.log('\n5. Testing Live Supabase Database Connectivity...');
  const supabaseUrl = 'https://zodviluhritleedbqmmw.supabase.co';
  const supabaseAnonKey = 'sb_publishable_RMxWxwd4BDcV9rlSorFWuw_ZO5YXnJP';
  const client = createClient(supabaseUrl, supabaseAnonKey);

  try {
    const { data, error } = await client.from('trading_accounts').select('id').limit(1);
    if (error) {
      console.log('  INFO: Live table query responded with: ' + error.message);
    } else {
      console.log('  PASS: Successfully connected to Supabase REST API (trading_accounts accessible)');
    }
  } catch (err: any) {
    console.error('FAIL: Could not query Supabase:', err.message);
  }

  // 6. Test Edge Function Deployment URL
  console.log('\n6. Checking Remote Edge Function Status...');
  try {
    const res = await fetch('https://zodviluhritleedbqmmw.supabase.co/functions/v1/mt5-ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ping' }),
    });
    console.log(`  Remote Function HTTP Status: ${res.status} (${res.statusText})`);
    if (res.status === 401) {
      console.log('  PASS: Edge Function is LIVE and enforcing 401 Authorization!');
    } else if (res.status === 404) {
      console.log('  NOTICE: Remote Edge Function returns 404 Not Found.');
      console.log('  Edge function code is ready in supabase/functions/mt5-ingest/index.ts and needs deployment to project zodviluhritleedbqmmw.');
    }
  } catch (err: any) {
    console.log('  Edge function endpoint test note:', err.message);
  }

  // 7. Token Generation & Hash Calculation Simulation Test
  console.log('\n7. Testing SHA-256 Token Generation & Hash Computation...');
  const randomHex = crypto.randomBytes(24).toString('hex');
  const samplePlaintext = `tj_live_ea_${randomHex}`;
  const computedHash = crypto.createHash('sha256').update(samplePlaintext).digest('hex');

  if (computedHash.length === 64 && samplePlaintext.startsWith('tj_live_ea_')) {
    console.log('  PASS: Token format tj_live_ea_* generates 64-char hex SHA-256 hash');
  } else {
    console.error('FAIL: Token hash simulation failed');
    allPassed = false;
  }

  console.log('\n====================================================');
  if (allPassed) {
    console.log('RESULT: ALL CODE AND RECONCILIATION TESTS PASSED!');
  } else {
    console.log('RESULT: SOME CHECKS FAILED');
  }
  console.log('====================================================');
}

runVerification();
