-- ==============================================================================
-- TradeJournal Stage 3: Historical Candle Storage, Offline Replay, & Security Hardening
-- Version: 20261020000002
-- ==============================================================================

-- 1. HISTORICAL CANDLE BARS TABLE
-- Stores native OHLC bars copied from MT5 broker feed for high-fidelity replay.
CREATE TABLE IF NOT EXISTS public.mt5_candle_bars (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    connection_id UUID NOT NULL REFERENCES public.mt5_connections(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    timeframe TEXT NOT NULL CHECK (timeframe IN ('M1', 'M5', 'M15', 'H1', 'D1')),
    bar_time TIMESTAMPTZ NOT NULL,
    open NUMERIC(15, 5) NOT NULL,
    high NUMERIC(15, 5) NOT NULL,
    low NUMERIC(15, 5) NOT NULL,
    close NUMERIC(15, 5) NOT NULL,
    tick_volume BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_candle_connection_sym_tf_time UNIQUE (connection_id, symbol, timeframe, bar_time),
    CONSTRAINT chk_candle_high_low CHECK (high >= low),
    CONSTRAINT chk_candle_high_open CHECK (high >= open),
    CONSTRAINT chk_candle_high_close CHECK (high >= close),
    CONSTRAINT chk_candle_low_open CHECK (low <= open),
    CONSTRAINT chk_candle_low_close CHECK (low <= close)
);

CREATE INDEX IF NOT EXISTS idx_candle_bars_user_sym_tf ON public.mt5_candle_bars(user_id, symbol, timeframe, bar_time ASC);
CREATE INDEX IF NOT EXISTS idx_candle_bars_conn_time ON public.mt5_candle_bars(connection_id, bar_time ASC);

-- 2. CANDLE DATASETS METADATA TABLE
-- Tracks contiguous ingested historical intervals to optimize cache synchronization.
CREATE TABLE IF NOT EXISTS public.mt5_candle_datasets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    connection_id UUID NOT NULL REFERENCES public.mt5_connections(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    timeframe TEXT NOT NULL CHECK (timeframe IN ('M1', 'M5', 'M15', 'H1', 'D1')),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    bar_count INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_candle_dataset_conn_sym_tf UNIQUE (connection_id, symbol, timeframe)
);

CREATE INDEX IF NOT EXISTS idx_candle_datasets_user ON public.mt5_candle_datasets(user_id, symbol, timeframe);

-- 3. ENABLE ROW LEVEL SECURITY
ALTER TABLE public.mt5_candle_bars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mt5_candle_datasets ENABLE ROW LEVEL SECURITY;

-- 4. RLS POLICIES FOR CANDLES
CREATE POLICY "Users can view their own candle bars"
    ON public.mt5_candle_bars FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own candle bars"
    ON public.mt5_candle_bars FOR DELETE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own candle datasets"
    ON public.mt5_candle_datasets FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own candle datasets"
    ON public.mt5_candle_datasets FOR ALL
    USING (auth.uid() = user_id);

-- 5. HARDENING: ENSURE TOKEN BELONGS TO SAME USER AS CONNECTION
CREATE OR REPLACE FUNCTION public.validate_token_connection_ownership()
RETURNS TRIGGER AS $$
DECLARE
    conn_owner UUID;
BEGIN
    SELECT user_id INTO conn_owner FROM public.mt5_connections WHERE id = NEW.connection_id;
    IF conn_owner IS NULL OR conn_owner <> NEW.user_id THEN
        RAISE EXCEPTION 'MT5 Ingest Token user_id does not match connection owner user_id';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_validate_token_ownership ON public.mt5_ingest_tokens;
CREATE TRIGGER trg_validate_token_ownership
    BEFORE INSERT OR UPDATE ON public.mt5_ingest_tokens
    FOR EACH ROW EXECUTE FUNCTION public.validate_token_connection_ownership();

-- 6. PRIVATE STORAGE BUCKET FOR TRADE SCREENSHOTS
-- Create the private bucket if it doesn't already exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'trade-screenshots',
    'trade-screenshots',
    FALSE,
    10485760, -- 10 MB limit per screenshot
    ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp'];

-- Storage RLS Policies: strict isolation by user_id folder prefix
CREATE POLICY "Users can upload screenshots into their own folder"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'trade-screenshots' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can read screenshots in their own folder"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'trade-screenshots' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );

CREATE POLICY "Users can delete screenshots in their own folder"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'trade-screenshots' AND
        (storage.foldername(name))[1] = auth.uid()::text
    );
