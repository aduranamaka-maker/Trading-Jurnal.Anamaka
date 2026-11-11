-- ==============================================================================
-- TradeJournal: Economic Calendar Automatic Purge & Realtime Enablement
-- Migration: 20261110000001_economic_calendar_cleanup.sql
-- ==============================================================================

-- 1. Function to purge events older than the start of the current day UTC
CREATE OR REPLACE FUNCTION public.cleanup_old_economic_events()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deleted_count INTEGER := 0;
    v_today_start_utc TIMESTAMPTZ := date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
BEGIN
    -- Only delete events whose actual event_timestamp occurred strictly before 00:00:00 UTC of today.
    -- Today's and future events are strictly preserved.
    DELETE FROM public.economic_events
    WHERE event_timestamp < v_today_start_utc;

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    -- Update metadata counter if table exists
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'economic_calendar_feed_meta'
    ) THEN
        UPDATE public.economic_calendar_feed_meta
        SET event_count = (SELECT COUNT(*) FROM public.economic_events),
            updated_at = NOW()
        WHERE singleton = TRUE;
    END IF;

    RETURN v_deleted_count;
END;
$$;

-- 2. Schedule Daily Automated Purge via pg_cron at 01:00 UTC
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        PERFORM cron.unschedule('tradejournal-economic-calendar-cleanup');
        PERFORM cron.schedule(
            'tradejournal-economic-calendar-cleanup',
            '0 1 * * *', -- Daily at 01:00 UTC
            $$SELECT public.cleanup_old_economic_events();$$
        );
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END $$;

-- 3. Ensure economic_events is published to Realtime for live actual/status broadcast
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'economic_events'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.economic_events;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END $$;

-- 4. Ensure public read access for economic events and sessions
GRANT SELECT ON TABLE public.economic_events TO anon, authenticated;
GRANT SELECT ON TABLE public.economic_calendar_feed_meta TO anon, authenticated;
GRANT SELECT ON TABLE public.market_sessions TO anon, authenticated;
