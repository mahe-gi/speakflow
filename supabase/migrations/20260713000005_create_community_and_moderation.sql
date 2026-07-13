-- Migration: 20260713000005_create_community_and_moderation.sql
-- Description: Create session_feedback, practice_partners, blocks, reports, moderation_actions, and push_tokens tables.

-- 1. Session Feedback Table
CREATE TABLE public.session_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  was_helpful BOOLEAN NOT NULL,
  practice_again BOOLEAN NOT NULL,
  rating INTEGER NULL,
  technical_issue BOOLEAN NOT NULL DEFAULT false,
  comment TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT session_feedback_one_per_session_author UNIQUE (session_id, author_id),
  CONSTRAINT session_feedback_author_partner_diff_check CHECK (author_id <> partner_id),
  CONSTRAINT session_feedback_rating_check CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  CONSTRAINT session_feedback_comment_length_check CHECK (comment IS NULL OR char_length(comment) <= 1000)
);

-- 2. Practice Partners Table
CREATE TABLE public.practice_partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_high_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',
  created_from_session_id UUID NULL REFERENCES public.sessions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT practice_partners_unique_pair UNIQUE (user_low_id, user_high_id),
  CONSTRAINT practice_partners_canonical_order_check CHECK (user_low_id < user_high_id),
  CONSTRAINT practice_partners_status_check CHECK (status IN ('active', 'removed'))
);

CREATE OR REPLACE TRIGGER set_practice_partners_updated_at
BEFORE UPDATE ON public.practice_partners
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- 3. Blocks Table
CREATE TABLE public.blocks (
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT blocks_blocker_blocked_diff_check CHECK (blocker_id <> blocked_id)
);

-- 4. Reports Table
CREATE TABLE public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_id UUID NULL REFERENCES public.sessions(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  description TEXT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  reviewed_at TIMESTAMPTZ NULL,
  resolution_note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT reports_reporter_reported_diff_check CHECK (reporter_id <> reported_id),
  CONSTRAINT reports_reason_check CHECK (reason IN ('harassment', 'sexual_content', 'hate_or_abuse', 'spam', 'fake_profile', 'no_show', 'inappropriate_behavior', 'other')),
  CONSTRAINT reports_status_check CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed'))
);

CREATE OR REPLACE TRIGGER set_reports_updated_at
BEFORE UPDATE ON public.reports
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- 5. Moderation Actions Table
CREATE TABLE public.moderation_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  reason TEXT NOT NULL,
  report_id UUID NULL REFERENCES public.reports(id) ON DELETE SET NULL,
  actor_user_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT moderation_actions_type_check CHECK (action_type IN ('warning', 'restriction', 'temporary_suspension', 'permanent_suspension', 'reinstatement'))
);

-- 6. Push Tokens Table
CREATE TABLE public.push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT push_tokens_platform_check CHECK (platform IN ('android', 'ios'))
);

CREATE OR REPLACE TRIGGER set_push_tokens_updated_at
BEFORE UPDATE ON public.push_tokens
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();
