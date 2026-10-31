-- ==============================================================================
-- TradeJournal: Manual Net PnL Alignment & Commission/Swap Storage
-- Migration: 20261031000001_manual_net_pnl_alignment.sql
-- ==============================================================================

-- 1. Drop GENERATED ALWAYS expression from net_pnl_usd so actual P&L can be saved manually and accurately
ALTER TABLE IF EXISTS public.trades
    ALTER COLUMN net_pnl_usd DROP EXPRESSION IF EXISTS;

-- 2. Ensure explicit columns exist for net_pnl, commission, swap
ALTER TABLE IF EXISTS public.trades
    ADD COLUMN IF NOT EXISTS net_pnl NUMERIC(15,2),
    ADD COLUMN IF NOT EXISTS commission NUMERIC(15,2) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS swap NUMERIC(15,2) DEFAULT 0;

-- 3. Update view account_dashboard_stats to use COALESCE(t.net_pnl, t.net_pnl_usd, 0)
CREATE OR REPLACE VIEW public.account_dashboard_stats AS
SELECT
    ta.user_id,
    ta.id AS account_id,
    COUNT(t.id) AS count,
    COUNT(CASE WHEN t.status = 'open' THEN 1 END) AS open_trades,
    COUNT(CASE WHEN t.status = 'closed' THEN 1 END) AS closed_trades,
    COUNT(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) > 0 THEN 1 END) AS winning_trades,
    COUNT(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) < 0 THEN 1 END) AS losing_trades,
    COUNT(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) = 0 THEN 1 END) AS breakeven_trades,
    COALESCE(SUM(CASE WHEN t.status = 'closed' THEN COALESCE(t.net_pnl, t.net_pnl_usd, 0) ELSE 0 END), 0) AS total_net_pnl,
    ta.initial_balance_usd + COALESCE(SUM(CASE WHEN t.status = 'closed' THEN COALESCE(t.net_pnl, t.net_pnl_usd, 0) ELSE 0 END), 0) AS balance_usd,
    COALESCE(SUM(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) > 0 THEN COALESCE(t.net_pnl, t.net_pnl_usd, 0) ELSE 0 END), 0) AS gross_profit_usd,
    COALESCE(SUM(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) < 0 THEN ABS(COALESCE(t.net_pnl, t.net_pnl_usd, 0)) ELSE 0 END), 0) AS gross_loss_usd,
    CASE
        WHEN COUNT(CASE WHEN t.status = 'closed' THEN 1 END) > 0 THEN
            ROUND((COUNT(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) > 0 THEN 1 END)::NUMERIC / COUNT(CASE WHEN t.status = 'closed' THEN 1 END)::NUMERIC) * 100.0, 2)
        ELSE 0.0
    END AS win_rate_pct,
    CASE
        WHEN COALESCE(SUM(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) < 0 THEN ABS(COALESCE(t.net_pnl, t.net_pnl_usd, 0)) ELSE 0 END), 0) > 0 THEN
            ROUND((COALESCE(SUM(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) > 0 THEN COALESCE(t.net_pnl, t.net_pnl_usd, 0) ELSE 0 END), 0)::NUMERIC /
                   COALESCE(SUM(CASE WHEN t.status = 'closed' AND COALESCE(t.net_pnl, t.net_pnl_usd, 0) < 0 THEN ABS(COALESCE(t.net_pnl, t.net_pnl_usd, 0)) ELSE 0 END), 0)::NUMERIC), 2)
        ELSE 0.0
    END AS profit_factor
FROM public.trading_accounts ta
LEFT JOIN public.trades t ON ta.id = t.account_id AND ta.user_id = t.user_id
GROUP BY ta.user_id, ta.id, ta.initial_balance_usd;
