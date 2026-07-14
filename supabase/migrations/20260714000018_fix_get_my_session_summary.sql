-- Migration 18: Fix get_my_session_summary to include p.id in partner resolution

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
