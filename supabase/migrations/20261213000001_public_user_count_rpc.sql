-- ==============================================================================
-- Multi-Server Load Balancing RPC: public.get_public_user_count()
-- Must be deployed on ALL 5 Supabase projects so registration can safely query
-- user counts without exposing any PII or bypassing RLS on profiles.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_public_user_count()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer FROM public.profiles;
$$;

REVOKE ALL ON FUNCTION public.get_public_user_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_user_count() TO anon, authenticated;
