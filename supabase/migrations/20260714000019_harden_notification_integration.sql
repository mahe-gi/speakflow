-- Migration 19: Harden notification privacy, idempotency, and integration

-- 1. Add type constraint to notifications
ALTER TABLE public.notifications
ADD CONSTRAINT notifications_type_check CHECK (
  type IN (
    'match_request_received',
    'match_accepted',
    'match_declined',
    'match_cancelled',
    'match_expired',
    'practice_partner_request',
    'practice_partner_accepted',
    'moderation_warning',
    'account_restricted'
  )
);

-- 2. Update respond_to_match to emit notifications
CREATE OR REPLACE FUNCTION public.respond_to_match(p_match_request_id UUID, p_action TEXT)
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

  SELECT * INTO v_req
  FROM public.match_requests
  WHERE id = p_match_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match request not found' USING ERRCODE = 'P0001';
  END IF;

  IF v_req.expires_at <= NOW() AND v_req.status = 'pending' THEN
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

    SELECT * INTO v_target_profile FROM public.profiles WHERE id = v_caller_id;

    PERFORM public.create_notification_internal(
      v_req.requester_id,
      'match_declined',
      'Match Declined',
      v_target_profile.display_name || ' is unavailable to practice right now.',
      'match_request',
      v_req.id,
      'match_declined_' || v_req.id::text,
      '{}'::jsonb
    );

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

    SELECT * INTO v_requester_profile FROM public.profiles WHERE id = v_caller_id;

    PERFORM public.create_notification_internal(
      v_req.target_id,
      'match_cancelled',
      'Match Cancelled',
      v_requester_profile.display_name || ' cancelled the match request.',
      'match_request',
      v_req.id,
      'match_cancelled_' || v_req.id::text,
      '{}'::jsonb
    );

    RETURN json_build_object('success', true, 'status', 'cancelled');
  ELSIF p_action = 'accept' THEN
    IF v_caller_id <> v_req.target_id THEN
      RAISE EXCEPTION 'Only target may accept' USING ERRCODE = 'P0001';
    END IF;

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

    UPDATE public.match_requests
    SET status = 'accepted',
        responded_at = NOW(),
        updated_at = NOW()
    WHERE id = v_req.id;

    INSERT INTO public.sessions (match_request_id, status, scheduled_duration_seconds)
    VALUES (v_req.id, 'waiting', 900)
    RETURNING * INTO v_session;

    INSERT INTO public.session_participants (session_id, user_id, role, attendance_status)
    VALUES
      (v_session.id, v_req.requester_id, 'learner', 'expected'),
      (v_session.id, v_req.target_id, 'learner', 'expected');

    UPDATE public.profiles
    SET availability_status = 'busy',
        updated_at = NOW()
    WHERE id IN (v_req.requester_id, v_req.target_id);

    SELECT * INTO v_partner_profile FROM public.profiles WHERE id = v_req.requester_id;

    PERFORM public.create_notification_internal(
      v_req.requester_id,
      'match_accepted',
      'Match Accepted',
      v_target_profile.display_name || ' accepted your match request!',
      'match_request',
      v_req.id,
      'match_accepted_' || v_req.id::text,
      '{}'::jsonb
    );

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

-- 3. Update request_practice_partner_match to emit notification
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
  v_caller_avail TEXT;
  v_partner_avail TEXT;
  v_new_request public.match_requests;
  v_caller_profile public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  SELECT * INTO v_relationship
  FROM public.practice_partners
  WHERE id = p_relationship_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Relationship not found';
  END IF;

  IF v_uid NOT IN (v_relationship.user_low_id, v_relationship.user_high_id) THEN
    RAISE EXCEPTION 'Not a participant in this relationship';
  END IF;

  IF v_relationship.status <> 'active' THEN
    RAISE EXCEPTION 'Practice partner relationship is not active';
  END IF;

  v_partner_id := CASE WHEN v_uid = v_relationship.user_low_id THEN v_relationship.user_high_id ELSE v_relationship.user_low_id END;

  SELECT account_status, availability_status, display_name INTO v_caller_status, v_caller_avail, v_caller_profile.display_name FROM public.profiles WHERE id = v_uid FOR UPDATE;
  SELECT account_status, availability_status INTO v_partner_status, v_partner_avail FROM public.profiles WHERE id = v_partner_id FOR UPDATE;

  IF v_caller_status <> 'active' OR v_partner_status <> 'active' THEN
    RAISE EXCEPTION 'One or both users are not active';
  END IF;

  IF v_caller_avail <> 'available' THEN
    RAISE EXCEPTION 'You must be available to request a match';
  END IF;
  IF v_partner_avail <> 'available' THEN
    RAISE EXCEPTION 'Partner is not available';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.match_requests
    WHERE status = 'pending'
      AND (
        (requester_id = v_uid AND target_id = v_partner_id)
        OR (requester_id = v_partner_id AND target_id = v_uid)
      )
  ) THEN
    RAISE EXCEPTION 'A pending request already exists between these users';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.session_participants sp
    JOIN public.sessions s ON s.id = sp.session_id
    WHERE sp.user_id IN (v_uid, v_partner_id) AND s.status IN ('waiting', 'active')
  ) THEN
    RAISE EXCEPTION 'User is already in a session';
  END IF;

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

  PERFORM public.create_notification_internal(
    v_partner_id,
    'practice_partner_request',
    'Practice Partner Request',
    v_caller_profile.display_name || ' wants to practice with you again.',
    'match_request',
    v_new_request.id,
    'practice_partner_request_' || v_new_request.id::text,
    '{}'::jsonb
  );

  RETURN v_new_request;
END;
$$;

-- 4. Rewrite request_my_match to fix notification target profile bug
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

  SELECT * INTO v_caller_profile FROM public.profiles WHERE id = v_caller_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Caller profile not found' USING ERRCODE = 'P0001'; END IF;
  IF v_caller_profile.onboarding_completed IS NOT TRUE THEN RAISE EXCEPTION 'Profile onboarding incomplete' USING ERRCODE = 'P0001'; END IF;
  IF v_caller_profile.account_status <> 'active' THEN RAISE EXCEPTION 'Account is not active' USING ERRCODE = 'P0001'; END IF;
  IF v_caller_profile.availability_status <> 'available' THEN RAISE EXCEPTION 'Caller must be marked as available to find a partner' USING ERRCODE = 'P0001'; END IF;
  IF v_caller_profile.english_level IS NULL THEN RAISE EXCEPTION 'Caller English level is required' USING ERRCODE = 'P0001'; END IF;

  FOR v_existing_req IN 
    UPDATE public.match_requests SET status = 'expired', updated_at = NOW()
    WHERE (requester_id = v_caller_id OR target_id = v_caller_id) AND status = 'pending' AND expires_at <= NOW() RETURNING *
  LOOP
    PERFORM public.create_notification_internal(
      v_existing_req.requester_id, 'match_expired', 'Match Request Expired', 'Your match request has expired.', 'match_request', v_existing_req.id,
      'match_expired:match_request:' || v_existing_req.id || ':' || v_existing_req.requester_id, '{}'::jsonb
    );
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM public.session_participants sp
    JOIN public.sessions s ON s.id = sp.session_id
    WHERE sp.user_id = v_caller_id AND s.status IN ('waiting', 'active')
  ) THEN
    RAISE EXCEPTION 'User is already in an active or waiting session' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_existing_req FROM public.match_requests
  WHERE (requester_id = v_caller_id OR target_id = v_caller_id) AND status = 'pending' AND expires_at > NOW() LIMIT 1;

  IF FOUND THEN
    SELECT * INTO v_target_profile FROM public.profiles WHERE id = CASE WHEN v_existing_req.requester_id = v_caller_id THEN v_existing_req.target_id ELSE v_existing_req.requester_id END;

    PERFORM public.create_notification_internal(
      v_target_profile.id, 'match_request_received', 'New Match Request', v_caller_profile.display_name || ' wants to practice English with you.', 'match_request', v_existing_req.id,
      'match_request_received:match_request:' || v_existing_req.id || ':' || v_target_profile.id, '{}'::jsonb
    );

    RETURN json_build_object('success', true, 'is_existing', true,
      'matchRequest', json_build_object('id', v_existing_req.id, 'status', v_existing_req.status, 'expires_at', v_existing_req.expires_at, 'requester_id', v_existing_req.requester_id, 'target_id', v_existing_req.target_id),
      'targetUser', json_build_object('id', v_target_profile.id, 'display_name', v_target_profile.display_name, 'avatar_url', v_target_profile.avatar_url, 'english_level', v_target_profile.english_level)
    );
  END IF;

  SELECT p.* INTO v_candidate FROM public.profiles p
  WHERE p.id <> v_caller_id AND p.onboarding_completed = true AND p.account_status = 'active' AND p.availability_status = 'available' AND p.english_level = v_caller_profile.english_level
    AND NOT EXISTS (SELECT 1 FROM public.blocks b WHERE (b.blocker_id = v_caller_id AND b.blocked_id = p.id) OR (b.blocker_id = p.id AND b.blocked_id = v_caller_id))
    AND NOT EXISTS (SELECT 1 FROM public.match_requests r WHERE (r.requester_id = p.id OR r.target_id = p.id) AND r.status = 'pending' AND r.expires_at > NOW())
    AND NOT EXISTS (SELECT 1 FROM public.session_participants sp JOIN public.sessions s ON s.id = sp.session_id WHERE sp.user_id = p.id AND s.status IN ('waiting', 'active'))
  ORDER BY random() LIMIT 1 FOR UPDATE SKIP LOCKED;

  IF NOT FOUND OR v_candidate.id IS NULL THEN RAISE EXCEPTION 'no_compatible_users' USING ERRCODE = 'P0001'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.match_requests r
    WHERE (r.requester_id = v_candidate.id OR r.target_id = v_candidate.id) AND r.status = 'pending' AND r.expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'no_compatible_users' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.match_requests (requester_id, target_id, status, expires_at)
  VALUES (v_caller_id, v_candidate.id, 'pending', NOW() + INTERVAL '60 seconds') RETURNING * INTO v_new_req;

  PERFORM public.create_notification_internal(
    v_candidate.id, 'match_request_received', 'New Match Request', v_caller_profile.display_name || ' wants to practice English with you.', 'match_request', v_new_req.id,
    'match_request_received:match_request:' || v_new_req.id || ':' || v_candidate.id, '{}'::jsonb
  );

  RETURN json_build_object('success', true, 'is_existing', false,
    'matchRequest', json_build_object('id', v_new_req.id, 'status', v_new_req.status, 'expires_at', v_new_req.expires_at, 'requester_id', v_new_req.requester_id, 'target_id', v_new_req.target_id),
    'targetUser', json_build_object('id', v_candidate.id, 'display_name', v_candidate.display_name, 'avatar_url', v_candidate.avatar_url, 'english_level', v_candidate.english_level)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_my_match() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_my_match() TO authenticated;
