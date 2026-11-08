-- ==============================================================================
-- TradeJournal: Add exit_reason column to trades table
-- Migration: 20261107000001_add_exit_reason_to_trades.sql
-- ==============================================================================

ALTER TABLE IF EXISTS public.trades
    ADD COLUMN IF NOT EXISTS exit_reason TEXT;
