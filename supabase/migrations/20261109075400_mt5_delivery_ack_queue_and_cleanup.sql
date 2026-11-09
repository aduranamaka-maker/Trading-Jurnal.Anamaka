-- ==============================================================================
-- Migration: 20261109075400_mt5_delivery_ack_queue_and_cleanup.sql
-- Description: MT5 Durable Delivery Queue, Claim/ACK RPCs, and 60-Second Retention Cleanup
-- Note: Already applied to Supabase project zodviluhritleedbqmmw.
-- ==============================================================================

-- 1. Create MT5 Delivery Queue Table
CREATE TABLE IF NOT EXISTS public.mt5_delivery_queue (
    delivery_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    connection_id UUID REFERENCES public.mt5_connections(id) ON DELETE CASCADE,
    idempotency_key TEXT NOT NULL,
    payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'acknowledged')),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    delivered_at TIMESTAMPTZ,
    last_attempt_at TIMESTAMPTZ,
    acknowledged_at TIMESTAMPTZ,
    delete_after TIMESTAMPTZ,
    delivery_attempts INT NOT NULL DEFAULT 0,
    last_error TEXT
);

-- Unique index to prevent duplicate queue entries per connection and idempotency key
CREATE UNIQUE INDEX IF NOT EXISTS uq_mt5_delivery_queue_conn_idemp
    ON public.mt5_delivery_queue (connection_id, idempotency_key);

-- Index for fast user claim polling
CREATE INDEX IF NOT EXISTS idx_mt5_delivery_queue_user_status
    ON public.mt5_delivery_queue (user_id, status);

-- Index for cron cleanup of expired acknowledged messages
CREATE INDEX IF NOT EXISTS idx_mt5_delivery_queue_cleanup
    ON public.mt5_delivery_queue (status, delete_after)
    WHERE status = 'acknowledged';

-- 2. Claim RPC Function (locks & claims pending or retryable unacked messages)
CREATE OR REPLACE FUNCTION public.claim_mt5_delivery_messages(
    p_user_id UUID,
    p_limit INT DEFAULT 50
)
RETURNS TABLE (
    delivery_id UUID,
    user_id UUID,
    connection_id UUID,
    idempotency_key TEXT,
    payload JSONB,
    status TEXT,
    received_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    last_attempt_at TIMESTAMPTZ,
    delivery_attempts INT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    WITH claimable AS (
        SELECT q.delivery_id
        FROM public.mt5_delivery_queue q
        WHERE q.user_id = p_user_id
          AND (
              q.status = 'pending'
              OR (q.status = 'delivered' AND q.last_attempt_at < (NOW() - INTERVAL '15 seconds'))
          )
        ORDER BY q.received_at ASC
        LIMIT p_limit
        FOR UPDATE SKIP LOCKED
    ),
    updated AS (
        UPDATE public.mt5_delivery_queue q
        SET
            status = 'delivered',
            delivery_attempts = q.delivery_attempts + 1,
            last_attempt_at = NOW(),
            delivered_at = COALESCE(q.delivered_at, NOW())
        FROM claimable c
        WHERE q.delivery_id = c.delivery_id
        RETURNING q.delivery_id, q.user_id, q.connection_id, q.idempotency_key,
                  q.payload, q.status, q.received_at, q.delivered_at,
                  q.last_attempt_at, q.delivery_attempts
    )
    SELECT * FROM updated;
END;
$$;

-- 3. ACK RPC Function (marks message acknowledged and schedules delete_after = NOW() + 60s)
CREATE OR REPLACE FUNCTION public.ack_mt5_delivery_message(
    p_user_id UUID,
    p_delivery_id UUID
)
RETURNS TABLE (
    success BOOLEAN,
    delivery_id UUID,
    status TEXT,
    acknowledged_at TIMESTAMPTZ,
    delete_after TIMESTAMPTZ,
    retention_seconds INT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_ack_time TIMESTAMPTZ := NOW();
    v_delete_time TIMESTAMPTZ := NOW() + INTERVAL '60 seconds';
    v_found_id UUID;
BEGIN
    UPDATE public.mt5_delivery_queue
    SET
        status = 'acknowledged',
        acknowledged_at = v_ack_time,
        delete_after = v_delete_time
    WHERE delivery_id = p_delivery_id
      AND user_id = p_user_id
      AND status IN ('pending', 'delivered')
    RETURNING mt5_delivery_queue.delivery_id INTO v_found_id;

    IF v_found_id IS NOT NULL THEN
        RETURN QUERY SELECT TRUE, v_found_id, 'acknowledged'::TEXT, v_ack_time, v_delete_time, 60;
    ELSE
        RETURN QUERY SELECT FALSE, p_delivery_id, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TIMESTAMPTZ, 0;
    END IF;
END;
$$;

-- 4. 30-Second Scheduled Cleanup Cron Job for Acknowledged Records
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.unschedule('tradejournal-mt5-delivery-cleanup');
        PERFORM cron.schedule(
            'tradejournal-mt5-delivery-cleanup',
            '30 seconds',
            $$DELETE FROM public.mt5_delivery_queue WHERE status = 'acknowledged' AND delete_after <= NOW()$$
        );
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END $$;
