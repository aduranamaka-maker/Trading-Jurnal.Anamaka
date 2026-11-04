-- ==============================================================================
-- TradeJournal: Trade Review Fields & Strategies Storage
-- Migration: 20261104000001_trade_review_and_strategies.sql
-- ==============================================================================

-- 1. Add review_complete, emotion, rating to trades table
ALTER TABLE IF EXISTS public.trades
    ADD COLUMN IF NOT EXISTS emotion TEXT,
    ADD COLUMN IF NOT EXISTS rating INTEGER,
    ADD COLUMN IF NOT EXISTS review_complete BOOLEAN DEFAULT FALSE;

-- 2. Add strategies array/jsonb to user profiles table
ALTER TABLE IF EXISTS public.profiles
    ADD COLUMN IF NOT EXISTS strategies JSONB DEFAULT '[]'::jsonb;

-- 3. Create index for fast retrieval of incomplete trades
CREATE INDEX IF NOT EXISTS idx_trades_review_complete ON public.trades(user_id, review_complete);
