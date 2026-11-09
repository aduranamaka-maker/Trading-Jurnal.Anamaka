-- ==============================================================================
-- Migration: 20261109075456_mt5_delivery_queue_service_role_policy.sql
-- Description: Strict Service-Role Isolation for mt5_delivery_queue
-- Note: Already applied to Supabase project zodviluhritleedbqmmw.
-- ==============================================================================

-- 1. Enable RLS on mt5_delivery_queue
ALTER TABLE public.mt5_delivery_queue ENABLE ROW LEVEL SECURITY;

-- 2. Revoke public/authenticated direct table access
REVOKE ALL ON TABLE public.mt5_delivery_queue FROM anon, authenticated;

-- 3. Grant full table access ONLY to service_role
GRANT ALL ON TABLE public.mt5_delivery_queue TO service_role;

-- 4. Secure RPC function executions (only service_role or functions can execute)
REVOKE EXECUTE ON FUNCTION public.claim_mt5_delivery_messages(UUID, INT) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ack_mt5_delivery_message(UUID, UUID) FROM anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_mt5_delivery_messages(UUID, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.ack_mt5_delivery_message(UUID, UUID) TO service_role;

-- 5. Service Role Policy for mt5_delivery_queue
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'mt5_delivery_queue' AND policyname = 'Service role has full access to delivery queue'
    ) THEN
        CREATE POLICY "Service role has full access to delivery queue"
            ON public.mt5_delivery_queue
            FOR ALL
            TO service_role
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;
