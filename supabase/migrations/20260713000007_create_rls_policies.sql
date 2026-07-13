-- Migration: 20260713000007_create_rls_policies.sql
-- Description: Enable Row Level Security (RLS) and define exact, restrictive policies on all tables.

-- 1. PROFILES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Users can read their own profile, plus active & onboarded public profiles for matching purposes.
CREATE POLICY "Profiles read policy"
ON public.profiles FOR SELECT TO authenticated
USING (id = auth.uid() OR (account_status = 'active' AND onboarding_completed = true));

-- Direct table updates/inserts/deletes by clients are denied.
-- All profile mutations must route through the update_my_profile() SECURITY DEFINER RPC
-- to strictly prevent clients from modifying account_status, suspended_at, or id.
CREATE POLICY "Profiles direct update denied"
ON public.profiles FOR UPDATE TO authenticated
USING (false);

CREATE POLICY "Profiles direct insert denied"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (false);

CREATE POLICY "Profiles direct delete denied"
ON public.profiles FOR DELETE TO authenticated
USING (false);

-- 2. LEARNING GOALS
ALTER TABLE public.learning_goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Learning goals read active"
ON public.learning_goals FOR SELECT TO authenticated
USING (is_active = true);

-- 3. INTERESTS
ALTER TABLE public.interests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Interests read active"
ON public.interests FOR SELECT TO authenticated
USING (is_active = true);

-- 4. USER GOALS
ALTER TABLE public.user_goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User goals select own"
ON public.user_goals FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "User goals insert own"
ON public.user_goals FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND (SELECT account_status FROM public.profiles WHERE id = auth.uid()) = 'active');

CREATE POLICY "User goals delete own"
ON public.user_goals FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- 5. USER INTERESTS
ALTER TABLE public.user_interests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User interests select own"
ON public.user_interests FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "User interests insert own"
ON public.user_interests FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND (SELECT account_status FROM public.profiles WHERE id = auth.uid()) = 'active');

CREATE POLICY "User interests delete own"
ON public.user_interests FOR DELETE TO authenticated
USING (user_id = auth.uid());

-- 6. MATCH REQUESTS
ALTER TABLE public.match_requests ENABLE ROW LEVEL SECURITY;

-- Users can view requests where they are either the requester or target.
CREATE POLICY "Match requests select own"
ON public.match_requests FOR SELECT TO authenticated
USING (requester_id = auth.uid() OR target_id = auth.uid());

-- Direct client mutation is denied; matching lifecycles route through the request-match Edge Function.
CREATE POLICY "Match requests client mutation denied"
ON public.match_requests FOR INSERT TO authenticated
WITH CHECK (false);

CREATE POLICY "Match requests client update denied"
ON public.match_requests FOR UPDATE TO authenticated
USING (false);

-- 7. SESSIONS
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;

-- Only expected participants can read session data.
CREATE POLICY "Sessions select participant"
ON public.sessions FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.session_participants sp
    WHERE sp.session_id = sessions.id AND sp.user_id = auth.uid()
  )
);

-- Direct client creation/lifecycle updates are denied (managed by LiveKit webhook / Edge Functions).
CREATE POLICY "Sessions client mutation denied"
ON public.sessions FOR INSERT TO authenticated
WITH CHECK (false);

CREATE POLICY "Sessions client update denied"
ON public.sessions FOR UPDATE TO authenticated
USING (false);

-- 8. SESSION PARTICIPANTS
ALTER TABLE public.session_participants ENABLE ROW LEVEL SECURITY;

-- Participants can read participant rows for any session they belong to.
CREATE POLICY "Participants select same session"
ON public.session_participants FOR SELECT TO authenticated
USING (
  user_id = auth.uid() OR
  EXISTS (
    SELECT 1 FROM public.session_participants my_sp
    WHERE my_sp.session_id = session_participants.session_id AND my_sp.user_id = auth.uid()
  )
);

-- Direct client lifecycle mutation is denied.
CREATE POLICY "Participants client mutation denied"
ON public.session_participants FOR INSERT TO authenticated
WITH CHECK (false);

CREATE POLICY "Participants client update denied"
ON public.session_participants FOR UPDATE TO authenticated
USING (false);

-- 9. SESSION FEEDBACK
ALTER TABLE public.session_feedback ENABLE ROW LEVEL SECURITY;

-- Users can read only feedback they authored.
CREATE POLICY "Feedback select own authored"
ON public.session_feedback FOR SELECT TO authenticated
USING (author_id = auth.uid());

-- Participants may insert feedback only for themselves after participating in the session.
CREATE POLICY "Feedback insert participant"
ON public.session_feedback FOR INSERT TO authenticated
WITH CHECK (
  author_id = auth.uid() AND
  author_id <> partner_id AND
  EXISTS (
    SELECT 1 FROM public.session_participants sp
    WHERE sp.session_id = session_feedback.session_id AND sp.user_id = auth.uid()
  )
);

-- 10. PRACTICE PARTNERS
ALTER TABLE public.practice_partners ENABLE ROW LEVEL SECURITY;

-- Users may view partnerships containing their own ID.
CREATE POLICY "Partners select own"
ON public.practice_partners FOR SELECT TO authenticated
USING (user_low_id = auth.uid() OR user_high_id = auth.uid());

-- Direct client creation/update is denied (created via server logic after mutual consent).
CREATE POLICY "Partners client mutation denied"
ON public.practice_partners FOR INSERT TO authenticated
WITH CHECK (false);

CREATE POLICY "Partners client update denied"
ON public.practice_partners FOR UPDATE TO authenticated
USING (false);

-- 11. BLOCKS
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;

-- A user may read only blocks where they are the blocker (cannot list who blocked them).
CREATE POLICY "Blocks select own created"
ON public.blocks FOR SELECT TO authenticated
USING (blocker_id = auth.uid());

CREATE POLICY "Blocks insert own"
ON public.blocks FOR INSERT TO authenticated
WITH CHECK (blocker_id = auth.uid() AND blocker_id <> blocked_id);

CREATE POLICY "Blocks delete own"
ON public.blocks FOR DELETE TO authenticated
USING (blocker_id = auth.uid());

-- 12. REPORTS
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Reporters can view only their own submitted reports. Reported users NEVER see reports against themselves.
CREATE POLICY "Reports select own authored"
ON public.reports FOR SELECT TO authenticated
USING (reporter_id = auth.uid());

-- Users may submit open reports where reporter_id equals auth.uid().
CREATE POLICY "Reports insert own"
ON public.reports FOR INSERT TO authenticated
WITH CHECK (
  reporter_id = auth.uid() AND
  reporter_id <> reported_id AND
  status = 'open' AND
  reviewed_at IS NULL AND
  resolution_note IS NULL
);

-- Ordinary users cannot update reports.
CREATE POLICY "Reports update denied"
ON public.reports FOR UPDATE TO authenticated
USING (false);

-- 13. MODERATION ACTIONS
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;

-- Ordinary clients have no direct read/write access (audit logs managed by backend/admin).
CREATE POLICY "Moderation actions client select denied"
ON public.moderation_actions FOR SELECT TO authenticated
USING (false);

CREATE POLICY "Moderation actions client mutation denied"
ON public.moderation_actions FOR INSERT TO authenticated
WITH CHECK (false);

-- 14. PUSH TOKENS
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Push tokens select own"
ON public.push_tokens FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Push tokens insert own"
ON public.push_tokens FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND (SELECT account_status FROM public.profiles WHERE id = auth.uid()) = 'active');

CREATE POLICY "Push tokens update own"
ON public.push_tokens FOR UPDATE TO authenticated
USING (user_id = auth.uid() AND (SELECT account_status FROM public.profiles WHERE id = auth.uid()) = 'active');

CREATE POLICY "Push tokens delete own"
ON public.push_tokens FOR DELETE TO authenticated
USING (user_id = auth.uid());
