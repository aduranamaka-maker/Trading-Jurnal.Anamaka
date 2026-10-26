-- ==============================================================================
-- TradeJournal: Live Schema Alignment & Optimization (Safe, Idempotent)
-- Migration: 20261026000001_mt5_schema_alignment.sql
-- ==============================================================================

-- 1. Ensure mt5_ticket and source columns on trades table exist
ALTER TABLE IF EXISTS public.trades
    ADD COLUMN IF NOT EXISTS mt5_ticket TEXT,
    ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'MANUAL';

-- Create index for fast MT5 ticket lookups per user and account
CREATE INDEX IF NOT EXISTS idx_trades_user_mt5_ticket
    ON public.trades (user_id, mt5_ticket)
    WHERE mt5_ticket IS NOT NULL;

-- 2. Ensure mt5_ingest_tokens indexes
CREATE INDEX IF NOT EXISTS idx_mt5_ingest_tokens_hash_active
    ON public.mt5_ingest_tokens (token_hash)
    WHERE revoked_at IS NULL;

-- 3. Ensure mt5_candle_bars indexes for fast replay query
CREATE INDEX IF NOT EXISTS idx_mt5_candle_bars_user_sym_tf_time
    ON public.mt5_candle_bars (user_id, symbol, timeframe, bar_time ASC);

-- 4. Ensure trade_events idempotency index
CREATE UNIQUE INDEX IF NOT EXISTS uq_trade_events_idempotency_key
    ON public.trade_events (idempotency_key);

-- 5. Ensure trade-screenshots storage bucket is configured
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'trade-screenshots',
    'trade-screenshots',
    FALSE,
    10485760,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];
