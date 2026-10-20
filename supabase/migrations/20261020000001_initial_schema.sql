-- ==============================================================================
-- TradeJournal Stage 2: Initial Normalized Schema & Row Level Security (RLS)
-- Version: 20261020000001
-- ==============================================================================

-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES TABLE (Linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    trader_name TEXT NOT NULL DEFAULT 'Trader',
    email TEXT,
    trading_bio TEXT,
    experience_level TEXT DEFAULT 'Intermediate',
    theme TEXT DEFAULT 'dark',
    currency TEXT DEFAULT 'USD',
    time_zone TEXT DEFAULT 'America/New_York',
    date_format TEXT DEFAULT 'YYYY-MM-DD',
    default_risk_percent NUMERIC(5,2) DEFAULT 1.00,
    favorite_symbols TEXT[] DEFAULT ARRAY['EURUSD', 'GBPUSD', 'XAUUSD', 'NAS100'],
    strategies TEXT[] DEFAULT ARRAY['ICT Fair Value Gap (FVG)', 'London Session Liquidity Sweep', 'NY Open Momentum Breakout', 'Daily Order Block Retest'],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. JOURNALS TABLE
CREATE TABLE IF NOT EXISTS public.journals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    account_label TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    initial_balance NUMERIC(15,2) NOT NULL DEFAULT 100000.00,
    current_balance NUMERIC(15,2) NOT NULL DEFAULT 100000.00,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    color_tag TEXT NOT NULL DEFAULT '#3B82F6',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_journals_user ON public.journals(user_id);

-- 3. TRADES TABLE
CREATE TABLE IF NOT EXISTS public.trades (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    journal_id UUID NOT NULL REFERENCES public.journals(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('LONG', 'SHORT')),
    status TEXT NOT NULL DEFAULT 'CLOSED' CHECK (status IN ('OPEN', 'CLOSED')),
    entry_time TIMESTAMPTZ NOT NULL,
    exit_time TIMESTAMPTZ,
    entry_price NUMERIC(15,5) NOT NULL,
    exit_price NUMERIC(15,5),
    volume NUMERIC(10,2) NOT NULL DEFAULT 1.00,
    stop_loss NUMERIC(15,5),
    take_profit NUMERIC(15,5),
    commission NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    swap NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    gross_pnl NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    net_pnl NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    r_multiple NUMERIC(8,2),
    pips NUMERIC(8,1),
    mt5_ticket TEXT,
    mt5_account TEXT,
    broker_server TEXT,
    source TEXT NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('MANUAL', 'MT5_EA')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trades_user ON public.trades(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_journal ON public.trades(journal_id);
CREATE INDEX IF NOT EXISTS idx_trades_entry_time ON public.trades(entry_time);
CREATE INDEX IF NOT EXISTS idx_trades_symbol ON public.trades(symbol);

-- 4. TRADE EVENTS TABLE (For multiple partial closes, SL modifications, order updates)
CREATE TABLE IF NOT EXISTS public.trade_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    trade_id UUID NOT NULL REFERENCES public.trades(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (event_type IN ('ORDER_OPEN', 'POSITION_FILLED', 'SL_MODIFIED', 'TP_MODIFIED', 'PARTIAL_CLOSE', 'POSITION_CLOSED', 'COMMENT_ADDED')),
    timestamp TIMESTAMPTZ NOT NULL,
    price NUMERIC(15,5),
    volume NUMERIC(10,2),
    sl NUMERIC(15,5),
    tp NUMERIC(15,5),
    realized_pnl NUMERIC(15,2),
    note TEXT,
    mt5_deal_ticket TEXT,
    mt5_order_ticket TEXT,
    idempotency_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trade_events_trade ON public.trade_events(trade_id);
CREATE INDEX IF NOT EXISTS idx_trade_events_idempotency ON public.trade_events(idempotency_key);

-- 5. TRADE REVIEWS TABLE (Separates trader reflections from broker facts)
CREATE TABLE IF NOT EXISTS public.trade_reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    trade_id UUID NOT NULL UNIQUE REFERENCES public.trades(id) ON DELETE CASCADE,
    is_complete BOOLEAN NOT NULL DEFAULT FALSE,
    strategy TEXT DEFAULT '',
    entry_rationale TEXT DEFAULT '',
    market_conditions TEXT DEFAULT 'Trending Bullish',
    emotional_state TEXT[] DEFAULT ARRAY['Disciplined'],
    rule_adherence TEXT DEFAULT 'Strictly Followed',
    mistakes TEXT DEFAULT '',
    lessons_learned TEXT DEFAULT '',
    follow_up_notes TEXT DEFAULT '',
    rating INT DEFAULT 4 CHECK (rating >= 1 AND rating <= 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trade_reviews_trade ON public.trade_reviews(trade_id);

-- 6. TRADE SCREENSHOTS TABLE
CREATE TABLE IF NOT EXISTS public.trade_screenshots (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    trade_id UUID NOT NULL REFERENCES public.trades(id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL,
    screenshot_type TEXT NOT NULL DEFAULT 'ENTRY' CHECK (screenshot_type IN ('ENTRY', 'EXIT', 'ANALYSIS')),
    timeframe TEXT NOT NULL DEFAULT 'M5',
    caption TEXT,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trade_screenshots_trade ON public.trade_screenshots(trade_id);

-- 7. MT5 CONNECTIONS TABLE
CREATE TABLE IF NOT EXISTS public.mt5_connections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    account_label TEXT NOT NULL,
    mt5_account_number TEXT,
    broker_server TEXT,
    terminal_build INT,
    status TEXT NOT NULL DEFAULT 'DISCONNECTED' CHECK (status IN ('DISCONNECTED', 'CONNECTED', 'STALE')),
    last_sync_at TIMESTAMPTZ,
    last_heartbeat_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mt5_connections_user ON public.mt5_connections(user_id);

-- 8. MT5 INGEST TOKENS (Secure Hashed Credentials for EA Authentication)
CREATE TABLE IF NOT EXISTS public.mt5_ingest_tokens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES public.mt5_connections(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE, -- SHA-256 hash of plaintext token
    token_prefix TEXT NOT NULL,     -- e.g. 'tj_live_ea_8f91...'
    name TEXT NOT NULL DEFAULT 'Default MT5 Token',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mt5_tokens_hash ON public.mt5_ingest_tokens(token_hash);

-- 9. MT5 SYNC RECEIPTS (Idempotency and deduplication)
CREATE TABLE IF NOT EXISTS public.mt5_sync_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    connection_id UUID NOT NULL REFERENCES public.mt5_connections(id) ON DELETE CASCADE,
    idempotency_key TEXT NOT NULL UNIQUE,
    event_count INT NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'SUCCESS',
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mt5_receipts_key ON public.mt5_sync_receipts(idempotency_key);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Strict isolation ensuring users only access and modify their own records.
-- ==============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_screenshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mt5_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mt5_ingest_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mt5_sync_receipts ENABLE ROW LEVEL SECURITY;

-- PROFILES RLS
CREATE POLICY "Users can view their own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert their own profile"
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

-- JOURNALS RLS
CREATE POLICY "Users can view their own journals"
    ON public.journals FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own journals"
    ON public.journals FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own journals"
    ON public.journals FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own journals"
    ON public.journals FOR DELETE
    USING (auth.uid() = user_id);

-- TRADES RLS
CREATE POLICY "Users can view their own trades"
    ON public.trades FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own trades"
    ON public.trades FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own trades"
    ON public.trades FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own trades"
    ON public.trades FOR DELETE
    USING (auth.uid() = user_id);

-- TRADE EVENTS RLS
CREATE POLICY "Users can view their own trade events"
    ON public.trade_events FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own trade events"
    ON public.trade_events FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own trade events"
    ON public.trade_events FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own trade events"
    ON public.trade_events FOR DELETE
    USING (auth.uid() = user_id);

-- TRADE REVIEWS RLS
CREATE POLICY "Users can view their own trade reviews"
    ON public.trade_reviews FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own trade reviews"
    ON public.trade_reviews FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own trade reviews"
    ON public.trade_reviews FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own trade reviews"
    ON public.trade_reviews FOR DELETE
    USING (auth.uid() = user_id);

-- TRADE SCREENSHOTS RLS
CREATE POLICY "Users can view their own trade screenshots"
    ON public.trade_screenshots FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own trade screenshots"
    ON public.trade_screenshots FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own trade screenshots"
    ON public.trade_screenshots FOR DELETE
    USING (auth.uid() = user_id);

-- MT5 CONNECTIONS RLS
CREATE POLICY "Users can view their own MT5 connections"
    ON public.mt5_connections FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own MT5 connections"
    ON public.mt5_connections FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own MT5 connections"
    ON public.mt5_connections FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own MT5 connections"
    ON public.mt5_connections FOR DELETE
    USING (auth.uid() = user_id);

-- MT5 INGEST TOKENS RLS
CREATE POLICY "Users can view their own MT5 tokens"
    ON public.mt5_ingest_tokens FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own MT5 tokens"
    ON public.mt5_ingest_tokens FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own MT5 tokens"
    ON public.mt5_ingest_tokens FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own MT5 tokens"
    ON public.mt5_ingest_tokens FOR DELETE
    USING (auth.uid() = user_id);

-- MT5 SYNC RECEIPTS RLS
CREATE POLICY "Users can view receipts for their connections"
    ON public.mt5_sync_receipts FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.mt5_connections c
        WHERE c.id = connection_id AND c.user_id = auth.uid()
    ));

-- ==============================================================================
-- STORAGE BUCKET CONFIGURATION FOR PRIVATE SCREENSHOTS
-- ==============================================================================

-- Create trade-screenshots storage bucket if storage schema exists
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'trade-screenshots',
    'trade-screenshots',
    false, -- Private bucket: access requires authenticated signed URLs
    5242880, -- 5 MB max per screenshot
    ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: path format is "{user_id}/{trade_id}/{filename}"
CREATE POLICY "Users can view their own screenshots"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'trade-screenshots'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can upload their own screenshots"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'trade-screenshots'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can delete their own screenshots"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'trade-screenshots'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Trigger to automatically create profile record on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, trader_name, email)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', 'Trader'),
        NEW.email
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
