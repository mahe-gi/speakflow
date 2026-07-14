-- 1. Alter Reports Table to match MVP
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_reason_check;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE public.reports RENAME COLUMN description TO details;

ALTER TABLE public.reports ADD CONSTRAINT reports_reason_check CHECK (
  reason IN (
    'harassment',
    'inappropriate_language',
    'sexual_content',
    'hate_or_discrimination',
    'spam_or_scam',
    'fake_profile',
    'underage_concern',
    'unsafe_behavior',
    'other'
  )
);

ALTER TABLE public.reports ADD CONSTRAINT reports_status_check CHECK (
  status IN ('open', 'reviewed', 'dismissed', 'action_taken')
);

-- 2. Alter Moderation Actions Table
ALTER TABLE public.moderation_actions DROP CONSTRAINT IF EXISTS moderation_actions_type_check;
ALTER TABLE public.moderation_actions ADD CONSTRAINT moderation_actions_type_check CHECK (
  action_type IN (
    'warning',
    'temporary_suspension',
    'permanent_suspension',
    'cleared'
  )
);

-- 3. Harden Reports table
REVOKE INSERT, UPDATE, DELETE ON public.reports FROM PUBLIC, authenticated;
-- Allow SELECT for own authored reports
-- Ensure the policy exists or update it if needed.

-- 4. submit_user_report RPC
CREATE OR REPLACE FUNCTION public.submit_user_report(
  p_reported_user_id UUID,
  p_session_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT NULL,
  p_details TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reporter_id UUID := auth.uid();
  v_clean_details TEXT;
  v_report_id UUID;
  v_is_valid_relationship BOOLEAN := false;
BEGIN
  IF v_reporter_id IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  IF v_reporter_id = p_reported_user_id THEN
    RAISE EXCEPTION 'Cannot report yourself';
  END IF;

  -- Validate reported user exists
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_reported_user_id) THEN
    RAISE EXCEPTION 'Reported user does not exist';
  END IF;

  -- Reason validation
  IF p_reason NOT IN (
    'harassment', 'inappropriate_language', 'sexual_content',
    'hate_or_discrimination', 'spam_or_scam', 'fake_profile',
    'underage_concern', 'unsafe_behavior', 'other'
  ) THEN
    RAISE EXCEPTION 'Invalid report reason';
  END IF;

  -- Details validation
  v_clean_details := trim(p_details);
  IF v_clean_details = '' THEN
    v_clean_details := NULL;
  END IF;

  IF p_reason = 'other' AND v_clean_details IS NULL THEN
    RAISE EXCEPTION 'Details required for other reason';
  END IF;

  IF length(v_clean_details) > 1000 THEN
    RAISE EXCEPTION 'Details exceed maximum length';
  END IF;

  -- Relationship validation
  IF p_session_id IS NOT NULL THEN
    -- Verify both are in the session
    IF NOT EXISTS (
      SELECT 1 FROM public.session_participants
      WHERE session_id = p_session_id AND user_id = v_reporter_id
    ) OR NOT EXISTS (
      SELECT 1 FROM public.session_participants
      WHERE session_id = p_session_id AND user_id = p_reported_user_id
    ) THEN
      RAISE EXCEPTION 'Invalid session or participants';
    END IF;
  ELSE
    -- Verify prior relationship (shared session OR practice partner)
    IF EXISTS (
      SELECT 1 FROM public.session_participants sp1
      JOIN public.session_participants sp2 ON sp1.session_id = sp2.session_id
      WHERE sp1.user_id = v_reporter_id AND sp2.user_id = p_reported_user_id
    ) THEN
      v_is_valid_relationship := true;
    ELSIF EXISTS (
      SELECT 1 FROM public.practice_partners
      WHERE (user_low_id = v_reporter_id AND user_high_id = p_reported_user_id)
         OR (user_high_id = v_reporter_id AND user_low_id = p_reported_user_id)
    ) THEN
      v_is_valid_relationship := true;
    END IF;

    IF NOT v_is_valid_relationship THEN
      RAISE EXCEPTION 'No prior relationship exists to report this user';
    END IF;
  END IF;

  -- Create report
  INSERT INTO public.reports (
    reporter_id,
    reported_id,
    session_id,
    reason,
    details,
    status
  ) VALUES (
    v_reporter_id,
    p_reported_user_id,
    p_session_id,
    p_reason,
    v_clean_details,
    'open'
  ) RETURNING id INTO v_report_id;

  RETURN jsonb_build_object(
    'report_id', v_report_id,
    'submitted', true
  );
END;
$$;
REVOKE ALL ON FUNCTION public.submit_user_report(UUID, UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_user_report(UUID, UUID, TEXT, TEXT) TO authenticated;


-- 5. get_my_blocked_users RPC
CREATE OR REPLACE FUNCTION public.get_my_blocked_users()
RETURNS TABLE (
  blocked_user_id UUID,
  display_name TEXT,
  avatar_url TEXT,
  english_level TEXT,
  blocked_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  RETURN QUERY
  SELECT 
    b.blocked_id AS blocked_user_id,
    p.display_name,
    p.avatar_url,
    p.english_level::TEXT,
    b.created_at AS blocked_at
  FROM public.blocks b
  JOIN public.profiles p ON p.id = b.blocked_id
  WHERE b.blocker_id = v_caller_id
    AND p.account_status != 'deleted'
  ORDER BY b.created_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_blocked_users() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_blocked_users() TO authenticated;
