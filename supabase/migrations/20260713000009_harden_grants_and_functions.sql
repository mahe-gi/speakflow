-- Migration: 20260713000009_harden_grants_and_functions.sql
-- Description: Enforce strict least-privilege table grants on authenticated and anon roles, and harden security-definer helper functions (SQL language, STABLE, fully qualified objects, narrow search_path, explicit execution revokes/grants).

-- 1. Revoke broad SELECT access from anon
REVOKE SELECT ON ALL TABLES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE SELECT ON TABLES FROM anon;

-- 2. Enforce exact least-privilege table grants on authenticated role
-- First revoke broad insert/update/delete granted in 08
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM authenticated;

-- Now grant only what authenticated clients strictly need for their RLS-controlled workflows:
-- user_goals / user_interests: SELECT, INSERT, DELETE
GRANT INSERT, DELETE ON public.user_goals TO authenticated;
GRANT INSERT, DELETE ON public.user_interests TO authenticated;

-- session_feedback: SELECT, INSERT
GRANT INSERT ON public.session_feedback TO authenticated;

-- blocks: SELECT, INSERT, DELETE
GRANT INSERT, DELETE ON public.blocks TO authenticated;

-- reports: SELECT, INSERT
GRANT INSERT ON public.reports TO authenticated;

-- push_tokens: SELECT, INSERT, UPDATE, DELETE
GRANT INSERT, UPDATE, DELETE ON public.push_tokens TO authenticated;

-- Note: profiles, learning_goals, interests, match_requests, sessions, session_participants, practice_partners remain SELECT only for authenticated.
-- moderation_actions remains revoked/denied.

-- 3. Harden is_session_participant (read-only, LANGUAGE sql, STABLE, fully qualified, auth.uid() internal check)
CREATE OR REPLACE FUNCTION public.is_session_participant(p_session_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.session_participants
    WHERE session_id = p_session_id AND user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_session_participant(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_session_participant(UUID) TO authenticated;

-- 4. Harden handle_new_user (explicit search_path, revoke from PUBLIC)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    display_name,
    avatar_url,
    country_code,
    native_language,
    english_level,
    onboarding_completed,
    availability_status,
    account_status
  )
  VALUES (
    NEW.id,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    false,
    'unavailable',
    'active'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

-- 5. Harden set_updated_at (explicit search_path, revoke from PUBLIC)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;
