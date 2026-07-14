-- Migration: 20260714000015_create_practice_partners_rpcs.sql
-- Description: RPCs for practice partners mutual creation, management, blocking, and matching.

-- 1. Modify Blocks RLS
-- Remove permissive policies
DROP POLICY IF EXISTS "Blocks insert own" ON public.blocks;
DROP POLICY IF EXISTS "Blocks delete own" ON public.blocks;

-- Revoke direct mutation access from authenticated clients
REVOKE INSERT, UPDATE, DELETE ON public.blocks FROM authenticated;

-- 2. Modify Practice Partners RLS
DROP POLICY IF EXISTS "Practice partners view own" ON public.practice_partners;
DROP POLICY IF EXISTS "Practice partners insert own" ON public.practice_partners;
DROP POLICY IF EXISTS "Practice partners update own" ON public.practice_partners;
DROP POLICY IF EXISTS "Practice partners delete own" ON public.practice_partners;

-- Read-only policy
CREATE POLICY "Practice partners view own"
ON public.practice_partners FOR SELECT TO authenticated
USING (user_low_id = auth.uid() OR user_high_id = auth.uid());

-- Revoke direct mutation access from authenticated clients
REVOKE INSERT, UPDATE, DELETE ON public.practice_partners FROM authenticated;


-- 3. Block and Unblock RPCs
CREATE OR REPLACE FUNCTION public.block_user(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_low_id UUID;
  v_high_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  IF v_uid = p_user_id THEN
    RAISE EXCEPTION 'Cannot block yourself';
  END IF;

  -- Ensure target exists
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  -- Insert block
  INSERT INTO public.blocks (blocker_id, blocked_id)
  VALUES (v_uid, p_user_id)
  ON CONFLICT DO NOTHING;

  -- Remove relationship
  v_low_id := LEAST(v_uid, p_user_id);
  v_high_id := GREATEST(v_uid, p_user_id);

  UPDATE public.practice_partners
  SET status = 'removed', updated_at = NOW()
  WHERE user_low_id = v_low_id AND user_high_id = v_high_id AND status = 'active';

END;
$$;
REVOKE ALL ON FUNCTION public.block_user(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.block_user(UUID) TO authenticated;


CREATE OR REPLACE FUNCTION public.unblock_user(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  DELETE FROM public.blocks
  WHERE blocker_id = v_uid AND blocked_id = p_user_id;

  -- Note: We do NOT automatically reactivate the practice_partners relationship.
END;
$$;
REVOKE ALL ON FUNCTION public.unblock_user(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.unblock_user(UUID) TO authenticated;


-- 4. Replace submit_session_feedback to include mutual relationship creation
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
  v_partner_practice_again BOOLEAN;
  v_low_id UUID;
  v_high_id UUID;
  v_blocked BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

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

  IF EXISTS (
    SELECT 1 FROM public.session_feedback
    WHERE session_id = p_session_id AND author_id = v_uid
  ) THEN
    RETURN 'already_submitted';
  END IF;

  SELECT status INTO v_session_status
  FROM public.sessions
  WHERE id = p_session_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found';
  END IF;

  IF v_session_status NOT IN ('completed', 'abandoned', 'no_show', 'cancelled') THEN
    RAISE EXCEPTION 'Session is not finalized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.session_participants
    WHERE session_id = p_session_id AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'Not a participant in this session';
  END IF;

  SELECT count(*) INTO v_participant_count
  FROM public.session_participants
  WHERE session_id = p_session_id;

  IF v_participant_count <> 2 THEN
    RAISE EXCEPTION 'Feedback requires exactly two participants in the session';
  END IF;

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

  -- Handle mutual partner creation
  IF p_practice_again THEN
    -- Check partner feedback for same session
    SELECT practice_again INTO v_partner_practice_again
    FROM public.session_feedback
    WHERE session_id = p_session_id AND author_id = v_partner_id;

    IF v_partner_practice_again THEN
      -- Check if either blocked the other
      SELECT EXISTS (
        SELECT 1 FROM public.blocks 
        WHERE (blocker_id = v_uid AND blocked_id = v_partner_id)
           OR (blocker_id = v_partner_id AND blocked_id = v_uid)
      ) INTO v_blocked;

      IF NOT v_blocked THEN
        v_low_id := LEAST(v_uid, v_partner_id);
        v_high_id := GREATEST(v_uid, v_partner_id);

        INSERT INTO public.practice_partners (
          user_low_id, user_high_id, status, created_from_session_id, updated_at
        ) VALUES (
          v_low_id, v_high_id, 'active', p_session_id, NOW()
        )
        ON CONFLICT (user_low_id, user_high_id) DO UPDATE
        SET status = 'active', 
            created_from_session_id = EXCLUDED.created_from_session_id,
            updated_at = NOW();
      END IF;
    END IF;
  END IF;

  RETURN 'submitted';
END;
$$;
REVOKE ALL ON FUNCTION public.submit_session_feedback(UUID, BOOLEAN, BOOLEAN, INTEGER, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_session_feedback(UUID, BOOLEAN, BOOLEAN, INTEGER, BOOLEAN, TEXT) TO authenticated;


-- 5. Partner Queries
DO $$ BEGIN
  CREATE TYPE public.practice_partner_result AS (
    relationship_id UUID,
    partner_user_id UUID,
    partner_display_name TEXT,
    partner_avatar_url TEXT,
    partner_english_level TEXT,
    relationship_created_at TIMESTAMPTZ,
    last_practice_session_at TIMESTAMPTZ
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE OR REPLACE FUNCTION public.get_my_practice_partners()
RETURNS SETOF public.practice_partner_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  RETURN QUERY
  SELECT 
    pp.id AS relationship_id,
    p.id AS partner_user_id,
    p.display_name AS partner_display_name,
    p.avatar_url AS partner_avatar_url,
    p.english_level AS partner_english_level,
    pp.created_at AS relationship_created_at,
    (
      SELECT MAX(s.ended_at)
      FROM public.sessions s
      JOIN public.session_participants sp1 ON s.id = sp1.session_id
      JOIN public.session_participants sp2 ON s.id = sp2.session_id
      WHERE sp1.user_id = v_uid AND sp2.user_id = p.id AND s.status = 'completed'
    ) AS last_practice_session_at
  FROM public.practice_partners pp
  JOIN public.profiles p ON p.id = CASE WHEN pp.user_low_id = v_uid THEN pp.user_high_id ELSE pp.user_low_id END
  WHERE (pp.user_low_id = v_uid OR pp.user_high_id = v_uid)
    AND pp.status = 'active'
    AND p.account_status = 'active'
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = v_uid AND b.blocked_id = p.id)
         OR (b.blocker_id = p.id AND b.blocked_id = v_uid)
    )
  ORDER BY 
    last_practice_session_at DESC NULLS LAST, 
    pp.updated_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_practice_partners() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_practice_partners() TO authenticated;


CREATE OR REPLACE FUNCTION public.remove_my_practice_partner(p_relationship_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  UPDATE public.practice_partners
  SET status = 'removed', updated_at = NOW()
  WHERE id = p_relationship_id 
    AND (user_low_id = v_uid OR user_high_id = v_uid)
    AND status = 'active';
END;
$$;
REVOKE ALL ON FUNCTION public.remove_my_practice_partner(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.remove_my_practice_partner(UUID) TO authenticated;


-- 6. Match Request with Partner
CREATE OR REPLACE FUNCTION public.request_practice_partner_match(p_relationship_id UUID)
RETURNS public.match_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_partner_id UUID;
  v_relationship RECORD;
  v_caller_status TEXT;
  v_partner_status TEXT;
  v_partner_account TEXT;
  v_blocked BOOLEAN;
  v_new_request public.match_requests;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  -- Retrieve relationship
  SELECT * INTO v_relationship
  FROM public.practice_partners
  WHERE id = p_relationship_id AND (user_low_id = v_uid OR user_high_id = v_uid);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Relationship not found';
  END IF;

  IF v_relationship.status <> 'active' THEN
    RAISE EXCEPTION 'Relationship is removed';
  END IF;

  v_partner_id := CASE WHEN v_relationship.user_low_id = v_uid THEN v_relationship.user_high_id ELSE v_relationship.user_low_id END;

  -- Check blocks
  SELECT EXISTS (
    SELECT 1 FROM public.blocks 
    WHERE (blocker_id = v_uid AND blocked_id = v_partner_id)
       OR (blocker_id = v_partner_id AND blocked_id = v_uid)
  ) INTO v_blocked;

  IF v_blocked THEN
    RAISE EXCEPTION 'Cannot request session with blocked user';
  END IF;

  -- Verify accounts
  SELECT availability_status INTO v_caller_status FROM public.profiles WHERE id = v_uid;
  SELECT availability_status, account_status INTO v_partner_status, v_partner_account FROM public.profiles WHERE id = v_partner_id;

  IF v_caller_status <> 'available' THEN
    RAISE EXCEPTION 'You are not available';
  END IF;

  IF v_partner_account <> 'active' THEN
    RAISE EXCEPTION 'Partner account is not active';
  END IF;

  IF v_partner_status <> 'available' THEN
    RAISE EXCEPTION 'Partner is not available';
  END IF;

  -- Same advisory lock as standard matching
  PERFORM pg_advisory_xact_lock(hashtext('matching_lock'));

  -- Check conflicts (pending requests)
  IF EXISTS (
    SELECT 1 FROM public.match_requests
    WHERE (requester_id IN (v_uid, v_partner_id) OR target_id IN (v_uid, v_partner_id))
      AND status = 'pending'
      AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'User has pending match request';
  END IF;

  -- Check conflicts (waiting/active sessions)
  IF EXISTS (
    SELECT 1 FROM public.sessions s
    JOIN public.session_participants sp ON s.id = sp.session_id
    WHERE sp.user_id IN (v_uid, v_partner_id)
      AND s.status IN ('waiting', 'active')
  ) THEN
    RAISE EXCEPTION 'User is already in a session';
  END IF;

  -- Create request
  INSERT INTO public.match_requests (
    requester_id,
    target_id,
    status,
    expires_at
  ) VALUES (
    v_uid,
    v_partner_id,
    'pending',
    NOW() + INTERVAL '60 seconds'
  ) RETURNING * INTO v_new_request;

  RETURN v_new_request;
END;
$$;
REVOKE ALL ON FUNCTION public.request_practice_partner_match(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_practice_partner_match(UUID) TO authenticated;
