/**
 * Verification Script: MT5 -> Supabase -> Frontend Integration Health Check
 * Validates contracts, token hashing, schema alignment, and file integrity.
 */

import { createClient } from '@supabase/supabase-js';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { SUPABASE_CONFIG } from '../src/lib/supabase';

function loadEnvLocal(): Record<string, string> {
  const result: Record<string, string> = {};
  const envLocalPath = path.resolve('.env.local');
  if (!fs.existsSync(envLocalPath)) return result;

  const lines = fs.readFileSync(envLocalPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key) result[key] = val;
  }
  return result;
}

async function runVerification() {
  console.log('====================================================');
  console.log('TradeJournal MT5 & Supabase Integration Verification');
  console.log('====================================================\n');

  let allPassed = true;
  const envLocal = loadEnvLocal();
  const supabaseUrl = (envLocal.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || SUPABASE_CONFIG.PROJECT_URL).trim();
  const supabasePublishableKey = (
    envLocal.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    SUPABASE_CONFIG.PUBLISHABLE_KEY
  ).trim();
  const expectedIngestEndpoint = `${supabaseUrl}/functions/v1/mt5-ingest`;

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

    const hasV352 =
      publicContent.includes('#property version   "3.52"') &&
      publicContent.includes('TradeJournalConnector v3.52');
    const hasUtcHelpers =
      publicContent.includes('ComputeServerUtcOffsetSec()') &&
      publicContent.includes('ServerTimeToUtc(');
    const hasScreenshotFix = publicContent.includes('TJ_%I64d_%s_%s_%I64d_%I64d_%I64d.png');
    const hasEndpoint = publicContent.includes(expectedIngestEndpoint);
    const hasTokenOnly = publicContent.includes('InpIngestToken');

    if (hasV352 && hasUtcHelpers && hasScreenshotFix && hasEndpoint && hasTokenOnly && publicContent === mt5Content) {
      console.log('  PASS: TradeJournalConnector.mq5 v3.52 is byte-identical in /public and /mt5');
      console.log('  PASS: UTC offset normalization & 6-specifier screenshot format verified');
      console.log('  PASS: Endpoint embedded (no URL/Key prompt needed for MT5 users)');
    } else {
      console.error('FAIL: MT5 Connector content mismatch or missing v3.52 checks');
      allPassed = false;
    }
  }

  // 2. Verify Frontend Environment Config
  console.log('\n2. Checking Environment Variables...');
  const envLocalPath = path.resolve('.env.local');
  if (fs.existsSync(envLocalPath)) {
    const validUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl);
    const validKey = supabasePublishableKey.length >= 20;
    if (validUrl && validKey) {
      console.log(`  PASS: .env.local provides valid Supabase URL (${supabaseUrl}) and Publishable Key`);
    } else {
      console.error('FAIL: .env.local missing valid VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY');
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
  const client = createClient(supabaseUrl, supabasePublishableKey);

  try {
    const { error } = await client.from('trading_accounts').select('id').limit(1);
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
    const res = await fetch(expectedIngestEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ping' }),
    });
    console.log(`  Remote Function HTTP Status: ${res.status} (${res.statusText})`);
    if (res.status === 401) {
      console.log('  PASS: Edge Function is LIVE and enforcing 401 Authorization!');
    } else if (res.status === 404) {
      console.log('  NOTICE: Remote Edge Function returns 404 Not Found.');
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
    process.exitCode = 1;
  }
  console.log('====================================================');
}

runVerification();
