-- 1. Create notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_type TEXT,
  source_id UUID,
  deduplication_key TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS notifications_deduplication_key_idx 
ON public.notifications (deduplication_key) 
WHERE deduplication_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS notifications_user_id_created_at_idx 
ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_unread_idx 
ON public.notifications (user_id) 
WHERE read_at IS NULL;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
ON public.notifications FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- 2. create_notification_internal
CREATE OR REPLACE FUNCTION public.create_notification_internal(
  p_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_message TEXT,
  p_source_type TEXT,
  p_source_id UUID,
  p_deduplication_key TEXT,
  p_data JSONB
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_notification_id UUID;
  v_user_status TEXT;
BEGIN
  -- Validate user exists and is not deleted
  SELECT account_status INTO v_user_status
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND OR v_user_status = 'deleted' THEN
    RETURN NULL;
  END IF;

  -- Filter notifications for suspended users
  IF v_user_status = 'suspended' AND p_type NOT IN ('account_restricted', 'moderation_warning') THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.notifications (
    user_id, type, title, message, source_type, source_id, deduplication_key, data
  ) VALUES (
    p_user_id, p_type, p_title, p_message, p_source_type, p_source_id, p_deduplication_key, p_data
  )
  ON CONFLICT (deduplication_key) WHERE deduplication_key IS NOT NULL
  DO NOTHING
  RETURNING id INTO v_notification_id;

  RETURN v_notification_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_notification_internal FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_notification_internal FROM authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification_internal TO service_role;

-- 3. Rewrite request_my_match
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
  FOR v_existing_req IN 
    UPDATE public.match_requests
    SET status = 'expired',
        updated_at = NOW()
    WHERE (requester_id = v_caller_id OR target_id = v_caller_id)
      AND status = 'pending'
      AND expires_at <= NOW()
    RETURNING *
  LOOP
    PERFORM public.create_notification_internal(
      v_existing_req.requester_id,
      'match_expired',
      'Match Request Expired',
      'Your match request has expired.',
      'match_request',
      v_existing_req.id,
      'match_expired:match_request:' || v_existing_req.id || ':' || v_existing_req.requester_id,
      '{}'::jsonb
    );
  END LOOP;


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

    
  -- Create notification for target
  PERFORM public.create_notification_internal(
    v_target_profile.id,
    'match_request_received',
    'New Match Request',
    v_caller_profile.display_name || ' wants to practice English with you.',
    'match_request',
    v_new_req.id,
    'match_request_received:match_request:' || v_new_req.id || ':' || v_target_profile.id,
    '{}'::jsonb
  );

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

  
  -- Create notification for target
  PERFORM public.create_notification_internal(
    v_target_profile.id,
    'match_request_received',
    'New Match Request',
    v_caller_profile.display_name || ' wants to practice English with you.',
    'match_request',
    v_new_req.id,
    'match_request_received:match_request:' || v_new_req.id || ':' || v_target_profile.id,
    '{}'::jsonb
  );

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

-- 4. Rewrite respond_to_match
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

-- 5. Rewrite request_practice_partner_match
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

-- 6. get_my_notifications
CREATE OR REPLACE FUNCTION public.get_my_notifications(
  p_limit INTEGER DEFAULT 30,
  p_before TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  type TEXT,
  title TEXT,
  message TEXT,
  source_type TEXT,
  source_id UUID,
  data JSONB,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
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

  IF p_limit < 1 OR p_limit > 50 THEN
    RAISE EXCEPTION 'Limit must be between 1 and 50';
  END IF;

  RETURN QUERY
  SELECT 
    n.id,
    n.type,
    n.title,
    n.message,
    n.source_type,
    n.source_id,
    n.data,
    n.read_at,
    n.created_at
  FROM public.notifications n
  WHERE n.user_id = v_uid
    AND (p_before IS NULL OR n.created_at < p_before)
  ORDER BY n.created_at DESC
  LIMIT p_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_notifications FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_notifications TO authenticated;

-- 7. get_my_unread_notification_count
CREATE OR REPLACE FUNCTION public.get_my_unread_notification_count()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_count INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  SELECT count(*)::INTEGER INTO v_count
  FROM public.notifications
  WHERE user_id = v_uid AND read_at IS NULL;

  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_unread_notification_count FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_unread_notification_count TO authenticated;

-- 8. mark_notification_read
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id UUID)
RETURNS BOOLEAN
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

  UPDATE public.notifications
  SET read_at = NOW()
  WHERE id = p_notification_id AND user_id = v_uid AND read_at IS NULL;

  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_notification_read FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_notification_read TO authenticated;

-- 9. mark_all_notifications_read
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_affected INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  WITH updated AS (
    UPDATE public.notifications
    SET read_at = NOW()
    WHERE user_id = v_uid AND read_at IS NULL
    RETURNING 1
  )
  SELECT count(*) INTO v_affected FROM updated;

  RETURN v_affected;
END;
$$;
REVOKE ALL ON FUNCTION public.mark_all_notifications_read FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read TO authenticated;

