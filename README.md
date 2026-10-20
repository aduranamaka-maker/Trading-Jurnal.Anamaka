# TradeJournal — Trading Journal & Trade Review Platform

TradeJournal is a professional, modern, responsive trading journal and review platform for systematic and discretionary traders worldwide. It combines high-precision mathematical analytics with automated MetaTrader 5 (MT5) execution streaming, chart screenshot capture, and native historical candle replay.

---

## 1. Supabase Project Configuration

### Environment Variables
Configure the frontend environment in `/.env` (and documented in `/.env.example`):

```bash
# Supabase Project Connection
VITE_SUPABASE_URL="https://zodviluhritleedbqmmw.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_RMxWxwd4BDcV9rlSorFWuw_ZO5YXnJP"
```

- When these variables are present, the application connects directly to your hosted Supabase instance.
- If credentials are empty or missing, TradeJournal operates in a labeled **Local Demo Mode** using browser `localStorage` and IndexedDB.

### Applying Database Migrations
Migrations are stored in `/supabase/migrations/`:
1. `20261020000001_initial_schema.sql`: Core tables (`profiles`, `journals`, `trades`, `trade_events`, `trade_reviews`, `trade_screenshots`, `mt5_connections`, `mt5_ingest_tokens`, `mt5_sync_receipts`) with Row Level Security (RLS) policies.
2. `20261020000002_stage3_candles_and_hardening.sql`: Historical candle storage (`mt5_candle_bars`, `mt5_candle_datasets`), token expiration checks, cross-user isolation triggers, and private storage bucket policies.

To apply migrations using the Supabase CLI:
```bash
supabase db push
# or link to your remote project:
supabase link --project-ref zodviluhritleedbqmmw
supabase db push
```

### Deploying the MT5 Ingest Edge Function
The serverless ingestion webhook is located at `/supabase/functions/mt5-ingest/index.ts`.

Deploy using the Supabase CLI:
```bash
supabase functions deploy mt5-ingest --project-ref zodviluhritleedbqmmw
```
Set the server-side service role key secret:
```bash
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=your_service_role_key --project-ref zodviluhritleedbqmmw
```

### Private Storage Configuration
The `trade-screenshots` private bucket is automatically provisioned via the SQL migration with:
- Private access (`public = false`)
- 10 MB maximum file size limit
- Allowed MIME types: `image/png`, `image/jpeg`, `image/webp`
- RLS policy: `(storage.foldername(name))[1] = auth.uid()::text`

---

## 2. MetaTrader 5 (MT5) Expert Advisor Setup

### Download the EA
Download `TradeJournalConnector.mq5` directly from the web application's **Connections** page via the **"Download MT5 Expert Advisor"** button, or retrieve it from `/public/TradeJournalConnector.mq5` or `/mt5/TradeJournalConnector.mq5`.

### 12-Step Installation Guide
1. **Download the EA source**: Download `TradeJournalConnector.mq5` (v3.00, ~23 KB).
2. **Open MetaTrader 5**: Launch your MT5 desktop terminal on Windows or VPS.
3. **Open Data Folder**: In MT5 top menu, click **File > Open Data Folder**.
4. **Open Experts Directory**: In the opened file browser, navigate to `MQL5\Experts\`.
5. **Copy the EA Source File**: Copy `TradeJournalConnector.mq5` into `MQL5\Experts\`.
6. **Compile in MetaEditor**:
   - Press **F4** in MT5 to open MetaEditor.
   - In Navigator, double-click `TradeJournalConnector.mq5`.
   - Click **Compile (F7)** or press F7.
   - Verify that compilation completes with **0 errors, 0 warnings**. This generates `TradeJournalConnector.ex5`.
7. **Refresh Navigator in MT5**: Return to MT5, right-click **Navigator > Expert Advisors**, and select **Refresh**.
8. **Attach EA to Chart**: Drag `TradeJournalConnector` onto any chart (e.g., EURUSD M5).
9. **Enable Algo Trading**: Click the **Algo Trading** button on the MT5 main toolbar to ensure automated transactions are allowed (icon turns green).
10. **Allow WebRequest URL**:
    - In MT5 top menu, click **Tools > Options > Expert Advisors**.
    - Check **"Allow WebRequest for listed URL"**.
    - Click **"Add new URL"** and paste the exact HTTPS endpoint:
      ```
      https://zodviluhritleedbqmmw.supabase.co/functions/v1/mt5-ingest
      ```
11. **Configure EA Inputs**:
    - In the EA settings dialog (Inputs tab):
      - `InpIngestToken`: Paste your unique secret token generated in TradeJournal (**Connections** page).
      - `InpApiEndpoint`: Confirm matches the allowed WebRequest URL.
      - `InpSyncHistoryBars`: `true` (enables M1, M5, M15 candle synchronization).
      - `InpCaptureScreenshots`: `true` (enables chart screenshot capture).
12. **Verify Genuine Connection Health**:
    - Return to the TradeJournal **Connections** page.
    - Check the terminal status: It will switch to **"Connected & Active"** once the first timer heartbeat or trade event is transmitted.

---

## 3. Historical Candle Replay Engine & Offline Cache

### Real Candlestick Engine
- Powered by **TradingView Lightweight Charts™** (Apache-2.0 License).
- Supported timeframes: **M1, M5, M15**.
- Includes volume histogram bars, entry and exit price markers, Stop Loss, and Take Profit lines.
- Transport controls: Start/Play, Pause, Resume, Restart, Step Forward (+1 candle), Step Back (-1 candle).
- Playback speeds: **0.25x (4s/bar), 0.5x (2s/bar), 1x (1s/bar), 2x (0.5s/bar), 5x (0.2s/bar), 10x (0.1s/bar)**.

### Strict Candle Timing Rule (Zero Lookahead Bias)
- MT5 candle timestamps represent the bar's **opening time**.
- Candle close time = open time + timeframe duration (M1: +60s, M5: +300s, M15: +900s).
- **Initial Replay Candle**: Strictly calculated as the **last fully closed candle whose closing time is $\le$ the trade's actual entry timestamp**. A candle that was still forming at the moment of entry is never revealed.
- **Progressive Reveal**: At each playback step, only historical bars up to the cursor are passed to the charting series. Future candles are strictly omitted from the data feed until reached.

### Browser-Side IndexedDB Offline Cache
- High-volume OHLC datasets are stored in the browser's native **IndexedDB** (`TradeJournal_ReplayCache_v1`), not in localStorage.
- Cached datasets are isolated by authenticated `userId`, `symbol`, and `timeframe`.
- If the trader goes offline, previously viewed or cached replays work completely without network connectivity.
- Storage quota limits are automatically managed via least-recently-used (LRU) pruning.

---

## 4. Verification & Testing Status

### What Was Actually Tested & Passed in Source Code
- **Automated Test Suite (`npm test`)**: 26 unit tests passed with 0 failures:
  - Initial candle selection at exact boundaries (12:00:00 exact).
  - Initial candle selection at non-exact boundaries (12:02:00 with M1, M5, M15).
  - Prevention of future-candle leakage across progressive steps.
  - Mathematical OHLC integrity validation.
  - Ingest token expiration and revocation enforcement.
  - Partial-close and full-close trade accounting.
  - Currency formatting and financial metric calculations without RangeError.
- **TypeScript & Linter (`npm run lint`)**: 0 errors with `tsc --noEmit`.
- **Application Compilation (`compile_applet`)**: Clean Vite build.
- **Static Download Asset**: Verified `/public/TradeJournalConnector.mq5` exists, is non-empty (23,321 bytes, 622 lines), and contains the complete MQL5 source code.

### What Requires Live Deployment / Manual Verification
- **Supabase CLI Deployment**: Applying migrations to `zodviluhritleedbqmmw.supabase.co` and deploying `mt5-ingest` Edge Function with the service role secret requires Supabase CLI credentials.
- **MetaEditor Compilation**: Producing the compiled binary (`TradeJournalConnector.ex5`) must be performed inside MetaTrader 5's MetaEditor on Windows/VPS (F7 compile).
- **Live MT5 Ingestion**: Transmitting real trades requires running the compiled EA on an MT5 demo/live terminal with WebRequest enabled.
