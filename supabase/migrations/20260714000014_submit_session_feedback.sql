-- Migration: 20260714000014_submit_session_feedback.sql
-- Description: RPCs for session summary and feedback submission. Corrects direct insert policies on session_feedback.

-- 1. Correct session_feedback RLS Policies
-- We explicitly drop the client insert policy because all feedback must route through the RPC.
DROP POLICY IF EXISTS "Feedback insert participant" ON public.session_feedback;

-- Ensure direct insert is explicitly denied
CREATE POLICY "Feedback direct insert denied"
ON public.session_feedback FOR INSERT TO authenticated
WITH CHECK (false);

-- 2. Define custom type for Session Summary
DO $$ BEGIN
  CREATE TYPE public.session_summary_result AS (
    session_id UUID,
    session_status TEXT,
    actual_duration_seconds INTEGER,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    partner_id UUID,
    partner_display_name TEXT,
    partner_avatar_url TEXT,
    partner_english_level TEXT,
    current_user_feedback_submitted BOOLEAN
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 3. get_my_session_summary RPC
CREATE OR REPLACE FUNCTION public.get_my_session_summary(p_session_id UUID)
RETURNS public.session_summary_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_session RECORD;
  v_partner RECORD;
  v_feedback_exists BOOLEAN;
  v_result public.session_summary_result;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  -- Verify participant and get session
  SELECT s.* INTO v_session
  FROM public.sessions s
  JOIN public.session_participants sp ON s.id = sp.session_id
  WHERE s.id = p_session_id AND sp.user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found or not a participant';
  END IF;

  -- Only terminal sessions are allowed
  IF v_session.status NOT IN ('completed', 'abandoned', 'no_show', 'cancelled') THEN
    RAISE EXCEPTION 'Session is not finalized';
  END IF;

  -- Resolve partner
  SELECT p.id, p.display_name, p.avatar_url, p.english_level INTO v_partner
  FROM public.profiles p
  JOIN public.session_participants sp ON p.id = sp.user_id
  WHERE sp.session_id = p_session_id AND sp.user_id <> v_uid
  LIMIT 1;

  -- If no partner exists (e.g. cancelled before partner joined), that's fine, fields will be null
  
  -- Check if user submitted feedback
  SELECT EXISTS (
    SELECT 1 FROM public.session_feedback
    WHERE session_id = p_session_id AND author_id = v_uid
  ) INTO v_feedback_exists;

  v_result.session_id := v_session.id;
  v_result.session_status := v_session.status;
  v_result.actual_duration_seconds := v_session.actual_duration_seconds;
  v_result.started_at := v_session.activated_at;
  v_result.ended_at := v_session.ended_at;
  v_result.partner_id := v_partner.id;
  v_result.partner_display_name := v_partner.display_name;
  v_result.partner_avatar_url := v_partner.avatar_url;
  v_result.partner_english_level := v_partner.english_level;
  v_result.current_user_feedback_submitted := v_feedback_exists;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_session_summary(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_session_summary(UUID) TO authenticated;


-- 4. submit_session_feedback RPC
CREATE OR REPLACE FUNCTION public.submit_session_feedback(
  p_session_id UUID,
  p_was_helpful BOOLEAN,
  p_practice_again BOOLEAN,
  p_rating INTEGER DEFAULT NULL,
  p_technical_issue BOOLEAN DEFAULT FALSE,
  p_comment TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_session_status TEXT;
  v_partner_id UUID;
  v_participant_count INTEGER;
  v_trimmed_comment TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  -- Trim comment and nullify if empty
  v_trimmed_comment := btrim(p_comment, E' \t\n\r');
  IF v_trimmed_comment = '' THEN
    v_trimmed_comment := NULL;
  END IF;

  IF v_trimmed_comment IS NOT NULL AND char_length(v_trimmed_comment) > 500 THEN
    RAISE EXCEPTION 'Comment exceeds maximum length of 500 characters';
  END IF;

  IF p_rating IS NOT NULL AND (p_rating < 1 OR p_rating > 5) THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5';
  END IF;

  -- Check if feedback already exists
  IF EXISTS (
    SELECT 1 FROM public.session_feedback
    WHERE session_id = p_session_id AND author_id = v_uid
  ) THEN
    RETURN 'already_submitted';
  END IF;

  -- Validate session and participant count
  SELECT status INTO v_session_status
  FROM public.sessions
  WHERE id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found';
  END IF;

  IF v_session_status NOT IN ('completed', 'abandoned', 'no_show', 'cancelled') THEN
    RAISE EXCEPTION 'Session is not finalized';
  END IF;

  -- Ensure caller is a participant
  IF NOT EXISTS (
    SELECT 1 FROM public.session_participants
    WHERE session_id = p_session_id AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Not a participant in this session';
  END IF;

  -- Ensure there were exactly 2 participants
  SELECT count(*) INTO v_participant_count
  FROM public.session_participants
  WHERE session_id = p_session_id;

  IF v_participant_count <> 2 THEN
    RAISE EXCEPTION 'Feedback requires exactly two participants in the session';
  END IF;

  -- Resolve partner ID
  SELECT user_id INTO v_partner_id
  FROM public.session_participants
  WHERE session_id = p_session_id AND user_id <> v_uid;

  -- Insert feedback
  INSERT INTO public.session_feedback (
    session_id,
    author_id,
    partner_id,
    was_helpful,
    practice_again,
    rating,
    technical_issue,
    comment
  ) VALUES (
    p_session_id,
    v_uid,
    v_partner_id,
    p_was_helpful,
    p_practice_again,
    p_rating,
    p_technical_issue,
    v_trimmed_comment
  );

  RETURN 'submitted';
END;
$$;

REVOKE ALL ON FUNCTION public.submit_session_feedback(UUID, BOOLEAN, BOOLEAN, INTEGER, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_session_feedback(UUID, BOOLEAN, BOOLEAN, INTEGER, BOOLEAN, TEXT) TO authenticated;
