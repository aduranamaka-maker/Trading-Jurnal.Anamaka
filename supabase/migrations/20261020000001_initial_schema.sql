-- ==============================================================================
-- TradeJournal Normalized Live Schema & Row Level Security (RLS)
-- Synchronized with live Supabase schema
-- ==============================================================================

-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES TABLE (Linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    display_name TEXT,
    avatar_url TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS for profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'profiles' AND policyname = 'Users can view their own profile'
    ) THEN
        CREATE POLICY "Users can view their own profile"
            ON public.profiles FOR SELECT
            USING (auth.uid() = id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'profiles' AND policyname = 'Users can update their own profile'
    ) THEN
        CREATE POLICY "Users can update their own profile"
            ON public.profiles FOR UPDATE
            USING (auth.uid() = id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'profiles' AND policyname = 'Users can insert their own profile'
    ) THEN
        CREATE POLICY "Users can insert their own profile"
            ON public.profiles FOR INSERT
            WITH CHECK (auth.uid() = id);
    END IF;
END $$;

-- Automatic trigger to populate profiles on auth.users creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, display_name, updated_at)
    VALUES (
        new.id,
        COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', 'Trader'),
        COALESCE(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', 'Trader'),
        NOW()
    )
    ON CONFLICT (id) DO UPDATE
    SET
        full_name = EXCLUDED.full_name,
        display_name = EXCLUDED.display_name,
        updated_at = NOW();
    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. TRADING ACCOUNTS TABLE
CREATE TABLE IF NOT EXISTS public.trading_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    account_type TEXT NOT NULL DEFAULT 'prop_firm' CHECK (account_type IN ('demo', 'live', 'prop_firm', 'other')),
    broker TEXT,
    initial_balance_usd NUMERIC(15,2) NOT NULL DEFAULT 10000.00,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trading_accounts_user ON public.trading_accounts(user_id);

ALTER TABLE public.trading_accounts ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'trading_accounts' AND policyname = 'Users can view own trading accounts'
    ) THEN
        CREATE POLICY "Users can view own trading accounts"
            ON public.trading_accounts FOR SELECT
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'trading_accounts' AND policyname = 'Users can insert own trading accounts'
    ) THEN
        CREATE POLICY "Users can insert own trading accounts"
            ON public.trading_accounts FOR INSERT
            WITH CHECK (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'trading_accounts' AND policyname = 'Users can update own trading accounts'
    ) THEN
        CREATE POLICY "Users can update own trading accounts"
            ON public.trading_accounts FOR UPDATE
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'trading_accounts' AND policyname = 'Users can delete own trading accounts'
    ) THEN
        CREATE POLICY "Users can delete own trading accounts"
            ON public.trading_accounts FOR DELETE
            USING (auth.uid() = user_id);
    END IF;
END $$;

-- 3. TRADES TABLE
-- Note: direction is lowercase ('long'/'short')
-- Note: status is lowercase ('open'/'closed')
-- Note: net_pnl_usd is a PostgreSQL generated column ALWAYS STORED
CREATE TABLE IF NOT EXISTS public.trades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES public.trading_accounts(id) ON DELETE CASCADE,
    instrument TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('long', 'short')),
    status TEXT NOT NULL DEFAULT 'closed' CHECK (status IN ('open', 'closed')),
    entry_price NUMERIC(15,5) NOT NULL,
    exit_price NUMERIC(15,5),
    quantity NUMERIC(10,2) NOT NULL DEFAULT 1.00,
    stop_loss NUMERIC(15,5),
    take_profit NUMERIC(15,5),
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    setup TEXT,
    notes TEXT,
    net_pnl_usd NUMERIC(15,2) GENERATED ALWAYS AS (
        CASE
            WHEN status = 'closed' AND exit_price IS NOT NULL THEN
                CASE
                    WHEN direction = 'long' THEN (exit_price - entry_price) * quantity * 100000.0
                    ELSE (entry_price - exit_price) * quantity * 100000.0
                END
            ELSE NULL
        END
    ) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trades_user_id ON public.trades(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_account_id ON public.trades(account_id);
CREATE INDEX IF NOT EXISTS idx_trades_opened_at ON public.trades(opened_at);
CREATE INDEX IF NOT EXISTS idx_trades_instrument ON public.trades(instrument);

ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'trades' AND policyname = 'Users can view own trades'
    ) THEN
        CREATE POLICY "Users can view own trades"
            ON public.trades FOR SELECT
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'trades' AND policyname = 'Users can insert own trades'
    ) THEN
        CREATE POLICY "Users can insert own trades"
            ON public.trades FOR INSERT
            WITH CHECK (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'trades' AND policyname = 'Users can update own trades'
    ) THEN
        CREATE POLICY "Users can update own trades"
            ON public.trades FOR UPDATE
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'trades' AND policyname = 'Users can delete own trades'
    ) THEN
        CREATE POLICY "Users can delete own trades"
            ON public.trades FOR DELETE
            USING (auth.uid() = user_id);
    END IF;
END $$;

-- 4. VIEW: account_dashboard_stats
CREATE OR REPLACE VIEW public.account_dashboard_stats AS
SELECT
    ta.id AS account_id,
    ta.user_id,
    ta.name AS account_name,
    ta.account_type,
    ta.broker,
    ta.initial_balance_usd,
    COUNT(t.id) AS total_trades,
    COUNT(CASE WHEN t.status = 'closed' AND t.net_pnl_usd > 0 THEN 1 END) AS winning_trades,
    COUNT(CASE WHEN t.status = 'closed' AND t.net_pnl_usd < 0 THEN 1 END) AS losing_trades,
    COUNT(CASE WHEN t.status = 'open' THEN 1 END) AS open_trades,
    COALESCE(SUM(CASE WHEN t.status = 'closed' THEN t.net_pnl_usd ELSE 0 END), 0) AS total_net_pnl,
    ta.initial_balance_usd + COALESCE(SUM(CASE WHEN t.status = 'closed' THEN t.net_pnl_usd ELSE 0 END), 0) AS current_balance_usd,
    CASE
        WHEN COUNT(CASE WHEN t.status = 'closed' THEN 1 END) > 0 THEN
            ROUND((COUNT(CASE WHEN t.status = 'closed' AND t.net_pnl_usd > 0 THEN 1 END)::NUMERIC / COUNT(CASE WHEN t.status = 'closed' THEN 1 END)::NUMERIC) * 100.0, 2)
        ELSE 0.00
    END AS win_rate_percent
FROM public.trading_accounts ta
LEFT JOIN public.trades t ON ta.id = t.account_id
GROUP BY ta.id, ta.user_id, ta.name, ta.account_type, ta.broker, ta.initial_balance_usd;

-- 5. MT5 CONNECTIONS AND TOKENS
CREATE TABLE IF NOT EXISTS public.mt5_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

ALTER TABLE public.mt5_connections ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'mt5_connections' AND policyname = 'Users can view own mt5 connections'
    ) THEN
        CREATE POLICY "Users can view own mt5 connections"
            ON public.mt5_connections FOR SELECT
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'mt5_connections' AND policyname = 'Users can manage own mt5 connections'
    ) THEN
        CREATE POLICY "Users can manage own mt5 connections"
            ON public.mt5_connections FOR ALL
            USING (auth.uid() = user_id);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.mt5_ingest_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES public.mt5_connections(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    token_prefix TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT 'MT5 Token',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.mt5_ingest_tokens ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'mt5_ingest_tokens' AND policyname = 'Users can view own mt5 tokens'
    ) THEN
        CREATE POLICY "Users can view own mt5 tokens"
            ON public.mt5_ingest_tokens FOR SELECT
            USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'mt5_ingest_tokens' AND policyname = 'Users can manage own mt5 tokens'
    ) THEN
        CREATE POLICY "Users can manage own mt5 tokens"
            ON public.mt5_ingest_tokens FOR ALL
            USING (auth.uid() = user_id);
    END IF;
END $$;
