-- Migration: 20260713000003_create_matching.sql
-- Description: Create match_requests table and constraints for directional partner matching.

CREATE TABLE public.match_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  expires_at TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT match_requests_requester_target_diff_check CHECK (requester_id <> target_id),
  CONSTRAINT match_requests_status_check CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  CONSTRAINT match_requests_expires_after_created_check CHECK (expires_at > created_at)
);

-- Prevent duplicate active (pending) requests between the same directional pair
CREATE UNIQUE INDEX match_requests_active_directional_pair_idx ON public.match_requests (requester_id, target_id) WHERE status = 'pending';

-- Attach updated_at trigger
CREATE OR REPLACE TRIGGER set_match_requests_updated_at
BEFORE UPDATE ON public.match_requests
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
