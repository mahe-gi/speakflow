-- Migration 20: Finalize Notification Integrity
-- Replaces get_my_notifications to include source_type and source_id

DROP FUNCTION IF EXISTS public.get_my_notifications(INTEGER, TIMESTAMPTZ);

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
REVOKE ALL ON FUNCTION public.get_my_notifications(INTEGER, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_notifications(INTEGER, TIMESTAMPTZ) TO authenticated;
