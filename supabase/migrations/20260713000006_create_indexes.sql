-- Migration: 20260713000006_create_indexes.sql
-- Description: Create indexes for known SpeakFlow MVP query patterns without duplicating primary key or unique constraints.

-- 1. Active and onboarded profiles by English level and availability status for matching
CREATE INDEX profiles_active_onboarded_avail_idx
ON public.profiles (english_level, availability_status)
WHERE account_status = 'active' AND onboarding_completed = true;

-- 2. Match requests by target and status (e.g., fetching incoming pending requests)
CREATE INDEX match_requests_target_status_idx
ON public.match_requests (target_id, status);

-- 3. Match requests by requester and status (e.g., checking outgoing requests)
CREATE INDEX match_requests_requester_status_idx
ON public.match_requests (requester_id, status);

-- 4. Expiring pending match requests (for cron or Edge Function cleanup)
CREATE INDEX match_requests_pending_expires_idx
ON public.match_requests (expires_at)
WHERE status = 'pending';

-- 5. Sessions by status (for active room lookups and monitoring)
CREATE INDEX sessions_status_idx
ON public.sessions (status);

-- 6. Session participants by user (to list user's participation history; PK covers session_id prefix)
CREATE INDEX session_participants_user_id_idx
ON public.session_participants (user_id);

-- 7. Session feedback by author and partner (UNIQUE covers session_id prefix)
CREATE INDEX session_feedback_author_id_idx
ON public.session_feedback (author_id);

CREATE INDEX session_feedback_partner_id_idx
ON public.session_feedback (partner_id);

-- 8. Practice partners by user_high_id (UNIQUE covers user_low_id prefix) and status
CREATE INDEX practice_partners_high_id_idx
ON public.practice_partners (user_high_id);

CREATE INDEX practice_partners_status_idx
ON public.practice_partners (status);

-- 9. Reports by status and reported user (for moderation dashboard and safety checks)
CREATE INDEX reports_status_reported_idx
ON public.reports (status, reported_id);

CREATE INDEX reports_reporter_id_idx
ON public.reports (reporter_id);

-- 10. Push tokens by user and active state (for notification fanout)
CREATE INDEX push_tokens_user_active_idx
ON public.push_tokens (user_id, active);
