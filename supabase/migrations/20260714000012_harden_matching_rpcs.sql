-- Migration: 20260714000012_harden_matching_rpcs.sql
-- Description: Harden set_my_availability RPC to enforce session invariants and pending request boundaries.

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

  -- Prevent changing availability while involved in an active or waiting session (or overwriting busy)
  IF v_profile.availability_status = 'busy' OR EXISTS (
    SELECT 1 FROM public.session_participants sp
    JOIN public.sessions s ON s.id = sp.session_id
    WHERE sp.user_id = v_user_id AND s.status IN ('waiting', 'active')
  ) THEN
    RAISE EXCEPTION 'Cannot change availability while in an active or waiting practice session' USING ERRCODE = 'P0001';
  END IF;

  -- Prevent changing availability while involved in an unexpired pending match request
  IF EXISTS (
    SELECT 1 FROM public.match_requests
    WHERE (requester_id = v_user_id OR target_id = v_user_id)
      AND status = 'pending'
      AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'Cannot change availability while involved in a pending practice request' USING ERRCODE = 'P0001';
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
