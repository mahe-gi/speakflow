-- Migration: 20260714000011_create_matching_rpc_foundation.sql
-- Description: Create narrow transactional RPCs for Step 5 matching foundation (set_my_availability, request_my_match, respond_to_match), enforce session uniqueness per match request, and ensure Realtime publication.

-- 1. Enforce unique constraint on sessions.match_request_id if not already present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'sessions_match_request_id_key' AND conrelid = 'public.sessions'::regclass
  ) THEN
    ALTER TABLE public.sessions ADD CONSTRAINT sessions_match_request_id_key UNIQUE (match_request_id);
  END IF;
END;
$$;

-- 2. Add match_requests and sessions to Supabase Realtime publication idempotently
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    JOIN pg_class c ON c.oid = pr.prrelid
    WHERE p.pubname = 'supabase_realtime' AND c.relname = 'match_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.match_requests;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    JOIN pg_class c ON c.oid = pr.prrelid
    WHERE p.pubname = 'supabase_realtime' AND c.relname = 'sessions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sessions;
  END IF;
END;
$$;

-- Read-only inspection function for Realtime publication verification
CREATE OR REPLACE FUNCTION public.check_realtime_publication(p_table TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    JOIN pg_class c ON c.oid = pr.prrelid
    WHERE p.pubname = 'supabase_realtime' AND c.relname = p_table
  );
$$;

REVOKE ALL ON FUNCTION public.check_realtime_publication(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_realtime_publication(TEXT) TO authenticated, service_role;


-- 3. public.set_my_availability(p_status text)
CREATE OR REPLACE FUNCTION public.set_my_availability(p_status TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_profile public.profiles%ROWTYPE;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = 'P0001';
  END IF;

  IF p_status NOT IN ('available', 'unavailable') THEN
    RAISE EXCEPTION 'Invalid availability status: %', p_status USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0001';
  END IF;

  IF v_profile.onboarding_completed IS NOT TRUE THEN
    RAISE EXCEPTION 'Profile onboarding incomplete' USING ERRCODE = 'P0001';
  END IF;

  IF v_profile.account_status <> 'active' THEN
    RAISE EXCEPTION 'Account is not active' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.profiles
  SET availability_status = p_status,
      updated_at = NOW()
  WHERE id = v_user_id;

  RETURN p_status;
END;
$$;

REVOKE ALL ON FUNCTION public.set_my_availability(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_my_availability(TEXT) TO authenticated;

-- 4. public.request_my_match()
CREATE OR REPLACE FUNCTION public.request_my_match()
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_profile public.profiles%ROWTYPE;
  v_existing_req public.match_requests%ROWTYPE;
  v_candidate public.profiles%ROWTYPE;
  v_new_req public.match_requests%ROWTYPE;
  v_target_profile public.profiles%ROWTYPE;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = 'P0001';
  END IF;

  -- Lock caller profile to prevent concurrent matching calls from same user
  SELECT * INTO v_caller_profile
  FROM public.profiles
  WHERE id = v_caller_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caller profile not found' USING ERRCODE = 'P0001';
  END IF;

  IF v_caller_profile.onboarding_completed IS NOT TRUE THEN
    RAISE EXCEPTION 'Profile onboarding incomplete' USING ERRCODE = 'P0001';
  END IF;

  IF v_caller_profile.account_status <> 'active' THEN
    RAISE EXCEPTION 'Account is not active' USING ERRCODE = 'P0001';
  END IF;

  IF v_caller_profile.availability_status <> 'available' THEN
    RAISE EXCEPTION 'Caller must be marked as available to find a partner' USING ERRCODE = 'P0001';
  END IF;

  IF v_caller_profile.english_level IS NULL THEN
    RAISE EXCEPTION 'Caller English level is required' USING ERRCODE = 'P0001';
  END IF;

  -- Expire stale pending requests involving the caller
  UPDATE public.match_requests
  SET status = 'expired',
      updated_at = NOW()
  WHERE (requester_id = v_caller_id OR target_id = v_caller_id)
    AND status = 'pending'
    AND expires_at <= NOW();

  -- Check if caller is already involved in an active or waiting session
  IF EXISTS (
    SELECT 1 FROM public.session_participants sp
    JOIN public.sessions s ON s.id = sp.session_id
    WHERE sp.user_id = v_caller_id AND s.status IN ('waiting', 'active')
  ) THEN
    RAISE EXCEPTION 'User is already in an active or waiting session' USING ERRCODE = 'P0001';
  END IF;

  -- Check if caller already has an active unexpired pending request involving them
  SELECT * INTO v_existing_req
  FROM public.match_requests
  WHERE (requester_id = v_caller_id OR target_id = v_caller_id)
    AND status = 'pending'
    AND expires_at > NOW()
  LIMIT 1;

  IF FOUND THEN
    -- Return existing active request without throwing an error
    SELECT * INTO v_target_profile
    FROM public.profiles
    WHERE id = CASE WHEN v_existing_req.requester_id = v_caller_id THEN v_existing_req.target_id ELSE v_existing_req.requester_id END;

    RETURN json_build_object(
      'success', true,
      'is_existing', true,
      'matchRequest', json_build_object(
        'id', v_existing_req.id,
        'status', v_existing_req.status,
        'expires_at', v_existing_req.expires_at,
        'requester_id', v_existing_req.requester_id,
        'target_id', v_existing_req.target_id
      ),
      'targetUser', json_build_object(
        'id', v_target_profile.id,
        'display_name', v_target_profile.display_name,
        'avatar_url', v_target_profile.avatar_url,
        'english_level', v_target_profile.english_level
      )
    );
  END IF;

  -- Select one eligible candidate with row-level locking
  SELECT p.* INTO v_candidate
  FROM public.profiles p
  WHERE p.id <> v_caller_id
    AND p.onboarding_completed = true
    AND p.account_status = 'active'
    AND p.availability_status = 'available'
    AND p.english_level = v_caller_profile.english_level
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = v_caller_id AND b.blocked_id = p.id)
         OR (b.blocker_id = p.id AND b.blocked_id = v_caller_id)
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.match_requests r
      WHERE (r.requester_id = p.id OR r.target_id = p.id)
        AND r.status = 'pending'
        AND r.expires_at > NOW()
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.session_participants sp
      JOIN public.sessions s ON s.id = sp.session_id
      WHERE sp.user_id = p.id AND s.status IN ('waiting', 'active')
    )
  ORDER BY random()
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND OR v_candidate.id IS NULL THEN
    RAISE EXCEPTION 'no_compatible_users' USING ERRCODE = 'P0001';
  END IF;

  -- Double-check for concurrent inserts to prevent MVCC snapshot race condition
  IF EXISTS (
    SELECT 1 FROM public.match_requests r
    WHERE (r.requester_id = v_candidate.id OR r.target_id = v_candidate.id)
      AND r.status = 'pending'
      AND r.expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'no_compatible_users' USING ERRCODE = 'P0001';
  END IF;

  -- Insert pending match request
  INSERT INTO public.match_requests (
    requester_id,
    target_id,
    status,
    expires_at
  )
  VALUES (
    v_caller_id,
    v_candidate.id,
    'pending',
    NOW() + INTERVAL '60 seconds'
  )
  RETURNING * INTO v_new_req;

  RETURN json_build_object(
    'success', true,
    'is_existing', false,
    'matchRequest', json_build_object(
      'id', v_new_req.id,
      'status', v_new_req.status,
      'expires_at', v_new_req.expires_at,
      'requester_id', v_new_req.requester_id,
      'target_id', v_new_req.target_id
    ),
    'targetUser', json_build_object(
      'id', v_candidate.id,
      'display_name', v_candidate.display_name,
      'avatar_url', v_candidate.avatar_url,
      'english_level', v_candidate.english_level
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_my_match() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_my_match() TO authenticated;

-- 5. public.respond_to_match(p_match_request_id uuid, p_action text)
CREATE OR REPLACE FUNCTION public.respond_to_match(
  p_match_request_id UUID,
  p_action TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_req public.match_requests%ROWTYPE;
  v_requester_profile public.profiles%ROWTYPE;
  v_target_profile public.profiles%ROWTYPE;
  v_session public.sessions%ROWTYPE;
  v_partner_profile public.profiles%ROWTYPE;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = 'P0001';
  END IF;

  IF p_action NOT IN ('accept', 'decline', 'cancel') THEN
    RAISE EXCEPTION 'Invalid action: %', p_action USING ERRCODE = 'P0001';
  END IF;

  -- Lock match request row
  SELECT * INTO v_req
  FROM public.match_requests
  WHERE id = p_match_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match request not found' USING ERRCODE = 'P0001';
  END IF;

  IF v_req.requester_id <> v_caller_id AND v_req.target_id <> v_caller_id THEN
    RAISE EXCEPTION 'User is not a participant in this match request' USING ERRCODE = 'P0001';
  END IF;

  -- Check expiration
  IF v_req.status = 'pending' AND v_req.expires_at <= NOW() THEN
    UPDATE public.match_requests
    SET status = 'expired',
        updated_at = NOW()
    WHERE id = v_req.id;
    v_req.status := 'expired';
  END IF;

  IF v_req.status <> 'pending' THEN
    RETURN json_build_object(
      'success', false,
      'reason', 'Request already resolved or expired',
      'status', v_req.status
    );
  END IF;

  IF p_action = 'decline' THEN
    IF v_caller_id <> v_req.target_id THEN
      RAISE EXCEPTION 'Only target may decline' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.match_requests
    SET status = 'declined',
        responded_at = NOW(),
        updated_at = NOW()
    WHERE id = v_req.id;

    RETURN json_build_object('success', true, 'status', 'declined');
  ELSIF p_action = 'cancel' THEN
    IF v_caller_id <> v_req.requester_id THEN
      RAISE EXCEPTION 'Only requester may cancel' USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.match_requests
    SET status = 'cancelled',
        responded_at = NOW(),
        updated_at = NOW()
    WHERE id = v_req.id;

    RETURN json_build_object('success', true, 'status', 'cancelled');
  ELSIF p_action = 'accept' THEN
    IF v_caller_id <> v_req.target_id THEN
      RAISE EXCEPTION 'Only target may accept' USING ERRCODE = 'P0001';
    END IF;

    -- Recheck eligibility of both users
    SELECT * INTO v_requester_profile FROM public.profiles WHERE id = v_req.requester_id FOR UPDATE;
    SELECT * INTO v_target_profile FROM public.profiles WHERE id = v_req.target_id FOR UPDATE;

    IF v_requester_profile.account_status <> 'active' OR v_target_profile.account_status <> 'active' THEN
      RAISE EXCEPTION 'One or both users are no longer active' USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.session_participants sp
      JOIN public.sessions s ON s.id = sp.session_id
      WHERE sp.user_id IN (v_req.requester_id, v_req.target_id) AND s.status IN ('waiting', 'active')
    ) THEN
      RAISE EXCEPTION 'One or both users are already in an active or waiting session' USING ERRCODE = 'P0001';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.sessions WHERE match_request_id = v_req.id
    ) THEN
      RAISE EXCEPTION 'Session already exists for this match request' USING ERRCODE = 'P0001';
    END IF;

    -- Update request status
    UPDATE public.match_requests
    SET status = 'accepted',
        responded_at = NOW(),
        updated_at = NOW()
    WHERE id = v_req.id;

    -- Create session
    INSERT INTO public.sessions (
      match_request_id,
      status,
      scheduled_duration_seconds
    )
    VALUES (
      v_req.id,
      'waiting',
      900
    )
    RETURNING * INTO v_session;

    -- Create two participants (role = 'learner', attendance_status = 'expected')
    INSERT INTO public.session_participants (
      session_id,
      user_id,
      role,
      attendance_status
    )
    VALUES
      (v_session.id, v_req.requester_id, 'learner', 'expected'),
      (v_session.id, v_req.target_id, 'learner', 'expected');

    -- Set both profiles busy
    UPDATE public.profiles
    SET availability_status = 'busy',
        updated_at = NOW()
    WHERE id IN (v_req.requester_id, v_req.target_id);

    SELECT * INTO v_partner_profile FROM public.profiles WHERE id = v_req.requester_id;

    RETURN json_build_object(
      'success', true,
      'status', 'accepted',
      'session', json_build_object(
        'id', v_session.id,
        'status', v_session.status,
        'scheduled_duration_seconds', v_session.scheduled_duration_seconds
      ),
      'partner', json_build_object(
        'id', v_partner_profile.id,
        'display_name', v_partner_profile.display_name,
        'avatar_url', v_partner_profile.avatar_url,
        'english_level', v_partner_profile.english_level
      )
    );
  END IF;

  RETURN json_build_object('success', false, 'reason', 'Unknown action');
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_match(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_to_match(UUID, TEXT) TO authenticated;
