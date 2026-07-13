-- Migration: 20260713000008_fix_rls_recursion_and_grants.sql
-- Description: Grant essential table permissions to Supabase roles (service_role, authenticated, anon) and introduce a non-recursive SECURITY DEFINER helper function to prevent RLS infinite recursion when querying sessions and session participants.

-- 1. Table, Sequence, and Routine Grants for Supabase Roles
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;

-- Default privileges for future tables created by migrations
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon;

-- 2. Helper SECURITY DEFINER function to check session participation without triggering RLS recursion
CREATE OR REPLACE FUNCTION public.is_session_participant(p_session_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.session_participants
    WHERE session_id = p_session_id AND user_id = auth.uid()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_session_participant(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_session_participant(UUID) TO authenticated;

-- 3. Replace recursive RLS policies on sessions, session_participants, and session_feedback
DROP POLICY IF EXISTS "Sessions select participant" ON public.sessions;
CREATE POLICY "Sessions select participant"
ON public.sessions FOR SELECT TO authenticated
USING (public.is_session_participant(id));

DROP POLICY IF EXISTS "Participants select same session" ON public.session_participants;
CREATE POLICY "Participants select same session"
ON public.session_participants FOR SELECT TO authenticated
USING (
  user_id = auth.uid() OR public.is_session_participant(session_id)
);

DROP POLICY IF EXISTS "Feedback insert participant" ON public.session_feedback;
CREATE POLICY "Feedback insert participant"
ON public.session_feedback FOR INSERT TO authenticated
WITH CHECK (
  author_id = auth.uid() AND
  author_id <> partner_id AND
  public.is_session_participant(session_id)
);
