-- Migration: 20260714000013_create_livekit_voice_foundation.sql
-- Description: Create tables, constraints, Realtime publications, and SECURITY DEFINER RPCs for authoritative LiveKit voice sessions and webhook idempotency.

-- 1. Add actual_duration_seconds column to public.sessions if not already present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'actual_duration_seconds'
  ) THEN
    ALTER TABLE public.sessions ADD COLUMN actual_duration_seconds INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE public.sessions ADD CONSTRAINT sessions_actual_duration_check CHECK (actual_duration_seconds >= 0);
  END IF;
END;
$$;

-- 2. Create session_connection_intervals table to track per-participant connection and calculate exact overlap
CREATE TABLE IF NOT EXISTS public.session_connection_intervals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT session_connection_intervals_left_after_joined_check CHECK (left_at IS NULL OR left_at >= joined_at)
);

CREATE INDEX IF NOT EXISTS session_connection_intervals_session_user_idx ON public.session_connection_intervals (session_id, user_id);

-- 3. Create livekit_webhook_events table for webhook verification and idempotency
CREATE TABLE IF NOT EXISTS public.livekit_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  room_name TEXT NOT NULL,
  participant_identity TEXT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  processed_at TIMESTAMPTZ NULL,
  payload JSONB NULL,
  processing_error TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS livekit_webhook_events_room_idx ON public.livekit_webhook_events (room_name);

-- 4. Row Level Security (RLS) setup for new tables
ALTER TABLE public.session_connection_intervals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.livekit_webhook_events ENABLE ROW LEVEL SECURITY;

-- Session participants can read their own session's connection intervals
DROP POLICY IF EXISTS "Session participants can read connection intervals" ON public.session_connection_intervals;
CREATE POLICY "Session participants can read connection intervals"
ON public.session_connection_intervals
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.session_participants sp
    WHERE sp.session_id = session_connection_intervals.session_id
      AND sp.user_id = auth.uid()
  )
);

-- Deny direct client insertions, updates, and deletions on session_connection_intervals and livekit_webhook_events
-- Only service_role and SECURITY DEFINER RPCs can mutate these tables.

-- 5. Add session_connection_intervals to supabase_realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    JOIN pg_class c ON c.oid = pr.prrelid
    WHERE p.pubname = 'supabase_realtime' AND c.relname = 'session_connection_intervals'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.session_connection_intervals;
  END IF;
END;
$$;

-- 6. RPC: assign_livekit_room_name
-- Verifies caller authorization and assigns a deterministic, unique room name if not already assigned.
CREATE OR REPLACE FUNCTION public.assign_livekit_room_name(
  p_session_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_session public.sessions%ROWTYPE;
  v_participant_count INTEGER;
  v_room_name TEXT;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = 'P0001';
  END IF;

  -- Load session
  SELECT * INTO v_session FROM public.sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found' USING ERRCODE = 'P0001';
  END IF;

  IF v_session.status NOT IN ('waiting', 'active') THEN
    RAISE EXCEPTION 'Session is not in a joinable state (status: %)', v_session.status USING ERRCODE = 'P0001';
  END IF;

  -- Verify caller is a confirmed participant
  IF NOT EXISTS (
    SELECT 1 FROM public.session_participants
    WHERE session_id = p_session_id AND user_id = v_caller_id
  ) THEN
    RAISE EXCEPTION 'Caller is not a participant in this session' USING ERRCODE = 'P0001';
  END IF;

  -- Verify exactly two participants exist for this session
  SELECT COUNT(*) INTO v_participant_count
  FROM public.session_participants
  WHERE session_id = p_session_id;

  IF v_participant_count <> 2 THEN
    RAISE EXCEPTION 'Session must have exactly two participants (found %)', v_participant_count USING ERRCODE = 'P0001';
  END IF;

  -- Verify caller account active and onboarding completed
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_caller_id AND (account_status <> 'active' OR onboarding_completed = false)
  ) THEN
    RAISE EXCEPTION 'Caller profile is suspended or onboarding incomplete' USING ERRCODE = 'P0001';
  END IF;

  -- Return existing room name if already assigned
  IF v_session.livekit_room_name IS NOT NULL THEN
    RETURN v_session.livekit_room_name;
  END IF;

  -- Assign deterministic room name
  v_room_name := 'speakflow_session_' || p_session_id::TEXT;

  UPDATE public.sessions
  SET livekit_room_name = v_room_name,
      updated_at = NOW()
  WHERE id = p_session_id;

  RETURN v_room_name;
END;
$$;

-- 7. RPC: process_livekit_webhook_event
-- Authoritatively updates session lifecycle and participant intervals from verified LiveKit webhooks.
CREATE OR REPLACE FUNCTION public.process_livekit_webhook_event(
  p_event_id TEXT,
  p_event_type TEXT,
  p_room_name TEXT,
  p_participant_identity TEXT DEFAULT NULL,
  p_occurred_at TIMESTAMPTZ DEFAULT NOW(),
  p_payload JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_webhook_id UUID;
  v_session public.sessions%ROWTYPE;
  v_participant_id UUID;
  v_joined_count INTEGER;
  v_user_total_secs INTEGER;
  v_overlap_secs INTEGER;
  v_new_status TEXT;
BEGIN
  -- Idempotent insertion
  INSERT INTO public.livekit_webhook_events (
    provider_event_id, event_type, room_name, participant_identity, occurred_at, payload, processed_at
  )
  VALUES (
    p_event_id, p_event_type, p_room_name, p_participant_identity, p_occurred_at, p_payload, NOW()
  )
  ON CONFLICT (provider_event_id) DO NOTHING
  RETURNING id INTO v_webhook_id;

  IF v_webhook_id IS NULL THEN
    -- Already processed, harmless duplicate
    RETURN json_build_object('success', true, 'idempotent_rejection', true, 'event_id', p_event_id);
  END IF;

  -- Find session by room name
  SELECT * INTO v_session FROM public.sessions WHERE livekit_room_name = p_room_name FOR UPDATE;
  IF NOT FOUND THEN
    UPDATE public.livekit_webhook_events
    SET processing_error = 'Session not found for room name'
    WHERE id = v_webhook_id;

    RETURN json_build_object('success', true, 'ignored', true, 'reason', 'Room name not found');
  END IF;

  -- Handle event types
  IF p_event_type = 'room_started' THEN
    -- Room started on LiveKit server. Do not activate session until both participants join.
    RETURN json_build_object('success', true, 'status', v_session.status, 'event', 'room_started');

  ELSIF p_event_type = 'participant_joined' THEN
    IF p_participant_identity IS NULL THEN
      RETURN json_build_object('success', false, 'error', 'Missing participant identity');
    END IF;

    BEGIN
      v_participant_id := p_participant_identity::UUID;
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.livekit_webhook_events SET processing_error = 'Invalid UUID identity' WHERE id = v_webhook_id;
      RETURN json_build_object('success', false, 'error', 'Invalid UUID identity');
    END;

    -- Verify expected participant
    IF NOT EXISTS (
      SELECT 1 FROM public.session_participants WHERE session_id = v_session.id AND user_id = v_participant_id
    ) THEN
      UPDATE public.livekit_webhook_events SET processing_error = 'Unexpected participant joined' WHERE id = v_webhook_id;
      RETURN json_build_object('success', false, 'error', 'Unexpected participant joined');
    END IF;

    -- Update participant joined status
    UPDATE public.session_participants
    SET first_joined_at = COALESCE(first_joined_at, p_occurred_at),
        attendance_status = 'joined',
        updated_at = NOW()
    WHERE session_id = v_session.id AND user_id = v_participant_id;

    -- Close any existing unclosed interval for this participant before opening a new one
    IF EXISTS (SELECT 1 FROM public.session_connection_intervals WHERE session_id = v_session.id AND user_id = v_participant_id AND joined_at > p_occurred_at) THEN
      INSERT INTO public.session_connection_intervals (session_id, user_id, joined_at, left_at)
      VALUES (v_session.id, v_participant_id, p_occurred_at, p_occurred_at);
    ELSE
      UPDATE public.session_connection_intervals
      SET left_at = GREATEST(joined_at, p_occurred_at)
      WHERE session_id = v_session.id AND user_id = v_participant_id AND left_at IS NULL AND joined_at <= p_occurred_at;

      INSERT INTO public.session_connection_intervals (session_id, user_id, joined_at)
      VALUES (v_session.id, v_participant_id, p_occurred_at);
    END IF;

    -- Check if both participants are currently joined/connected
    SELECT COUNT(DISTINCT user_id) INTO v_joined_count
    FROM public.session_participants
    WHERE session_id = v_session.id AND attendance_status = 'joined';

    IF v_joined_count = 2 AND v_session.status = 'waiting' THEN
      UPDATE public.sessions
      SET status = 'active',
          activated_at = COALESCE(activated_at, p_occurred_at),
          updated_at = NOW()
      WHERE id = v_session.id;
    END IF;

    RETURN json_build_object('success', true, 'event', 'participant_joined', 'participant_id', v_participant_id);

  ELSIF p_event_type IN ('participant_left', 'participant_connection_aborted') THEN
    IF p_participant_identity IS NULL THEN
      RETURN json_build_object('success', true, 'ignored', true, 'reason', 'Missing participant identity on leave');
    END IF;

    BEGIN
      v_participant_id := p_participant_identity::UUID;
    EXCEPTION WHEN OTHERS THEN
      RETURN json_build_object('success', true, 'ignored', true, 'reason', 'Invalid UUID on leave');
    END;

    -- Close open interval
    UPDATE public.session_connection_intervals
    SET left_at = GREATEST(joined_at, p_occurred_at)
    WHERE session_id = v_session.id AND user_id = v_participant_id AND left_at IS NULL AND joined_at <= p_occurred_at;

    -- Calculate total connected seconds
    SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(left_at, p_occurred_at) - joined_at))::INTEGER), 0)
    INTO v_user_total_secs
    FROM public.session_connection_intervals
    WHERE session_id = v_session.id AND user_id = v_participant_id;

    -- Update participant record
    UPDATE public.session_participants
    SET last_left_at = p_occurred_at,
        connected_seconds = v_user_total_secs,
        disconnect_count = disconnect_count + 1,
        updated_at = NOW()
    WHERE session_id = v_session.id AND user_id = v_participant_id;

    RETURN json_build_object('success', true, 'event', p_event_type, 'participant_id', v_participant_id, 'connected_seconds', v_user_total_secs);

  ELSIF p_event_type = 'room_finished' THEN
    -- Close any remaining open intervals for all participants
    UPDATE public.session_connection_intervals
    SET left_at = GREATEST(joined_at, p_occurred_at)
    WHERE session_id = v_session.id AND left_at IS NULL AND joined_at <= p_occurred_at;

    -- Update connected_seconds for all participants
    UPDATE public.session_participants sp
    SET connected_seconds = COALESCE((
      SELECT SUM(EXTRACT(EPOCH FROM (COALESCE(sci.left_at, p_occurred_at) - sci.joined_at))::INTEGER)
      FROM public.session_connection_intervals sci
      WHERE sci.session_id = v_session.id AND sci.user_id = sp.user_id
    ), 0),
    last_left_at = COALESCE(sp.last_left_at, p_occurred_at),
    updated_at = NOW()
    WHERE sp.session_id = v_session.id;

    -- Calculate exact overlap duration when both participants were simultaneously connected
    SELECT COALESCE(SUM(
      GREATEST(0, EXTRACT(EPOCH FROM (
        LEAST(COALESCE(i_a.left_at, p_occurred_at), COALESCE(i_b.left_at, p_occurred_at)) -
        GREATEST(i_a.joined_at, i_b.joined_at)
      ))::INTEGER)
    ), 0)
    INTO v_overlap_secs
    FROM public.session_connection_intervals i_a
    JOIN public.session_connection_intervals i_b ON i_a.session_id = i_b.session_id
    WHERE i_a.session_id = v_session.id
      AND i_a.user_id < i_b.user_id
      AND i_a.joined_at < COALESCE(i_b.left_at, p_occurred_at)
      AND i_b.joined_at < COALESCE(i_a.left_at, p_occurred_at);

    -- Determine terminal status
    IF v_session.status IN ('waiting', 'active') THEN
      IF v_overlap_secs >= 10 OR v_session.status = 'active' THEN
        v_new_status := 'completed';
      ELSIF EXISTS (SELECT 1 FROM public.session_participants WHERE session_id = v_session.id AND first_joined_at IS NOT NULL) THEN
        v_new_status := 'abandoned';
      ELSE
        v_new_status := 'no_show';
      END IF;

      UPDATE public.sessions
      SET status = v_new_status,
          ended_at = p_occurred_at,
          actual_duration_seconds = v_overlap_secs,
          updated_at = NOW()
      WHERE id = v_session.id;

      -- Transition busy participants to unavailable (so they explicitly set available when ready again)
      UPDATE public.profiles
      SET availability_status = 'unavailable',
          updated_at = NOW()
      WHERE id IN (SELECT user_id FROM public.session_participants WHERE session_id = v_session.id)
        AND availability_status = 'busy';

      -- Finalize participant attendance status
      UPDATE public.session_participants sp
      SET attendance_status = CASE
        WHEN sp.first_joined_at IS NULL THEN 'no_show'
        WHEN v_new_status = 'completed' AND sp.connected_seconds >= (v_session.scheduled_duration_seconds * 0.5) THEN 'completed'
        WHEN sp.first_joined_at IS NOT NULL THEN 'left_early'
        ELSE sp.attendance_status
      END,
      updated_at = NOW()
      WHERE sp.session_id = v_session.id;
    END IF;

    RETURN json_build_object('success', true, 'event', 'room_finished', 'status', v_new_status, 'overlap_seconds', v_overlap_secs);
  END IF;

  -- Default response for unhandled events
  RETURN json_build_object('success', true, 'ignored', true, 'event_type', p_event_type);
END;
$$;

-- Grant execution to service_role and authenticated for assign_livekit_room_name
GRANT EXECUTE ON FUNCTION public.assign_livekit_room_name(UUID) TO authenticated, service_role;
-- Grant execution to service_role only for process_livekit_webhook_event
REVOKE ALL ON FUNCTION public.process_livekit_webhook_event(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, JSONB) FROM PUBLIC, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.process_livekit_webhook_event(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, JSONB) TO service_role;
