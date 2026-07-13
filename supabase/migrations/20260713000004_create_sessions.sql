-- Migration: 20260713000004_create_sessions.sql
-- Description: Create sessions and session_participants tables with duration and attendance status constraints.

-- 1. Sessions Table
CREATE TABLE public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_request_id UUID NOT NULL REFERENCES public.match_requests(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'waiting',
  livekit_room_name TEXT NULL UNIQUE,
  scheduled_duration_seconds INTEGER NOT NULL DEFAULT 900,
  activated_at TIMESTAMPTZ NULL,
  ended_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sessions_status_check CHECK (status IN ('waiting', 'active', 'completed', 'cancelled', 'no_show', 'abandoned')),
  CONSTRAINT sessions_scheduled_duration_check CHECK (scheduled_duration_seconds >= 180 AND scheduled_duration_seconds <= 3600),
  CONSTRAINT sessions_ended_after_activated_check CHECK (ended_at IS NULL OR activated_at IS NULL OR ended_at >= activated_at)
);

-- Attach updated_at trigger to sessions
CREATE OR REPLACE TRIGGER set_sessions_updated_at
BEFORE UPDATE ON public.sessions
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- 2. Session Participants Table
CREATE TABLE public.session_participants (
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'learner',
  first_joined_at TIMESTAMPTZ NULL,
  last_left_at TIMESTAMPTZ NULL,
  connected_seconds INTEGER NOT NULL DEFAULT 0,
  disconnect_count INTEGER NOT NULL DEFAULT 0,
  attendance_status TEXT NOT NULL DEFAULT 'expected',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, user_id),
  CONSTRAINT session_participants_attendance_status_check CHECK (attendance_status IN ('expected', 'joined', 'completed', 'no_show', 'left_early')),
  CONSTRAINT session_participants_connected_seconds_check CHECK (connected_seconds >= 0),
  CONSTRAINT session_participants_disconnect_count_check CHECK (disconnect_count >= 0)
);

-- Attach updated_at trigger to session_participants
CREATE OR REPLACE TRIGGER set_session_participants_updated_at
BEFORE UPDATE ON public.session_participants
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
