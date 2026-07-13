# SpeakFlow - Row Level Security (RLS) & Threat Model

This document describes the security architecture, threat model, and Row Level Security (RLS) policies implemented for SpeakFlow.

---

## 1. Threat Model & Architectural Principles

SpeakFlow is an Android-first mobile application distributed to untrusted consumer devices. Our security architecture operates under three foundational principles:

1. **Never Trust Client Code or Variables**: Mobile application bundles (`.apk` / `.aab`) can be decompiled, inspected, and modified by attackers. Every network call originating from a client device is treated as untrusted input.
2. **The Public Anon Key is Not a Secret**: The `EXPO_PUBLIC_SUPABASE_ANON_KEY` is bundled directly into the client application. It allows the Supabase JS client to identify the project and authenticate against PostgREST. **Its security depends entirely on strict PostgreSQL Row Level Security (RLS) policies.**
3. **Zero Service-Role Key Exposure**: The `service_role` (`secret`) key bypasses all RLS checks. **It must never be added to `.env` files, client source code, or EAS environment variables.** Any privileged operations (e.g., LiveKit token minting, match request execution, account moderation) must occur exclusively inside secure backend Edge Functions using server-controlled credentials.

---

## 2. Table Policy Summary

| Table                           | SELECT (Read) Policy                                                           | INSERT (Create) Policy                                            | UPDATE / DELETE Policy                                           |
| :------------------------------ | :----------------------------------------------------------------------------- | :---------------------------------------------------------------- | :--------------------------------------------------------------- |
| `profiles`                      | Own profile OR (`account_status = 'active'` AND `onboarding_completed = true`) | Denied (Created via `handle_new_user` auth trigger)               | Denied direct table updates (Must use `update_my_profile()` RPC) |
| `learning_goals` / `interests`  | Active taxonomy rows (`is_active = true`)                                      | Denied (`public` taxonomy is read-only for clients)               | Denied                                                           |
| `user_goals` / `user_interests` | Own rows (`user_id = auth.uid()`)                                              | Own rows (`user_id = auth.uid()`) IF profile is active            | Own rows (`DELETE` where `user_id = auth.uid()`)                 |
| `match_requests`                | Own rows (`requester_id = auth.uid()` OR `target_id = auth.uid()`)             | Denied (Must route through `request-match` Edge Function)         | Denied (Must route through `request-match` Edge Function)        |
| `sessions`                      | Only confirmed session participants                                            | Denied (Created via server matching logic / webhook)              | Denied (Updated via `livekit-webhook` / server logic)            |
| `session_participants`          | Participants of the same session                                               | Denied (Managed by server logic during session setup)             | Denied (Managed by server logic / connection tracking)           |
| `session_feedback`              | Own authored feedback (`author_id = auth.uid()`)                               | Own feedback (`author_id = auth.uid()`) IF participant in session | Denied                                                           |
| `practice_partners`             | Own partnerships (`user_low_id = auth.uid()` OR `user_high_id = auth.uid()`)   | Denied (Created by server logic after mutual consent)             | Denied                                                           |
| `blocks`                        | Own created blocks (`blocker_id = auth.uid()`)                                 | Own created blocks (`blocker_id = auth.uid()`)                    | Own created blocks (`DELETE` where `blocker_id = auth.uid()`)    |
| `reports`                       | Own submitted reports (`reporter_id = auth.uid()`)                             | Own reports (`reporter_id = auth.uid()` AND `status = 'open'`)    | Denied                                                           |
| `moderation_actions`            | Denied (Backend/admin only audit log)                                          | Denied                                                            | Denied                                                           |
| `push_tokens`                   | Own tokens (`user_id = auth.uid()`)                                            | Own tokens (`user_id = auth.uid()`) IF profile is active          | Own tokens (`UPDATE`/`DELETE` where `user_id = auth.uid()`)      |

---

## 3. Profile Update RPC Security (`update_my_profile`)

Allowing direct client `UPDATE` queries against `public.profiles` poses a severe privilege escalation risk, because a malicious user could execute:

```javascript
supabase
  .from('profiles')
  .update({ account_status: 'active', suspended_at: null })
  .eq('id', auth.uid());
```

To eliminate this vulnerability, direct client `UPDATE` permissions on `public.profiles` are explicitly revoked (`USING (false)`). Instead, all profile modifications must route through the `update_my_profile(...)` PL/pgSQL function:

- Runs with `SECURITY DEFINER` and explicitly locks `SET search_path = public`.
- Validates the caller's identity via `v_user_id := auth.uid()`.
- Validates exact allowed domain values for `english_level` and `availability_status`.
- Whitelists only safe, user-editable columns (`display_name`, `avatar_url`, `country_code`, `native_language`, `english_level`, `onboarding_completed`, `availability_status`).
- Completely prevents any client manipulation of `account_status`, `suspended_at`, `id`, or `created_at`.

---

## 4. Mutations Requiring Future Edge Functions

To enforce transactional integrity, moderation checks, and secret API key boundaries, the following mutations are intentionally blocked from direct client execution via RLS and must be implemented as secure Supabase Edge Functions in later steps:

1. `request-match`: Validates availability, checks mutual block lists, verifies active account status, enforces rate limits, and creates the `match_requests` and `sessions` rows atomically.
2. `livekit-token`: Verifies that the requesting user is a legitimate participant in an `active` session before minting a signed LiveKit WebRTC access token (`EXPO_PUBLIC_LIVEKIT_URL` + server secret).
3. `livekit-webhook`: Processes server-to-server WebRTC disconnection events (`participant_left`, `room_finished`) to reliably close sessions and update `connected_seconds`.
4. `push-notification`: Dispatches FCM/APNs match request alerts and incoming call notifications safely using the Expo Push API.
5. `moderation-action`: Executed by moderation systems to issue warnings, restrictions, or suspensions against abusive profiles.

---

## 5. Non-Recursive Session Participation Helper (`is_session_participant`)

When Row Level Security policies on `sessions`, `session_participants`, and `session_feedback` reference each other (`EXISTS (SELECT 1 FROM session_participants ...)`), PostgreSQL can encounter infinite recursion (`42P17 infinite recursion detected in policy for relation "session_participants"`).

To eliminate any possibility of recursive RLS or ambiguous table joins while maximizing query performance, migrations `20260713000008_fix_rls_recursion_and_grants.sql` and `20260713000009_harden_grants_and_functions.sql` introduce and harden a non-recursive `SECURITY DEFINER` helper function:

```sql
CREATE OR REPLACE FUNCTION public.is_session_participant(p_session_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.session_participants
    WHERE session_id = p_session_id AND user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_session_participant(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_session_participant(UUID) TO authenticated;
```

This function runs with elevated permissions inside the database engine (`SECURITY DEFINER`) and is marked `STABLE` for optimizer caching, securely checking participation in `public.session_participants` without triggering recursive RLS evaluations. Execution is explicitly revoked from `PUBLIC` and restricted solely to `authenticated` (and `service_role`).

---

## 6. Least-Privilege Table Grant Model

In addition to Row Level Security (`rowsecurity = t`), SpeakFlow enforces strict least-privilege PostgreSQL table grants (`GRANT`/`REVOKE`) via migration `20260713000009_harden_grants_and_functions.sql`:

- **`anon` Role**: Broad table `SELECT` access is explicitly revoked (`REVOKE SELECT ON ALL TABLES IN SCHEMA public FROM anon`). Unauthenticated users cannot query application tables at the PostgREST layer.
- **`authenticated` Role**: Granted only table privileges required for RLS-controlled workflows:
  - **SELECT Only**: `profiles`, `learning_goals`, `interests`, `match_requests`, `sessions`, `session_participants`, `practice_partners`. Any client attempt to `INSERT`, `UPDATE`, or `DELETE` these tables directly is rejected at the table grant layer (`42501 permission denied`) before RLS is even evaluated.
  - **Granular Mutations**: `user_goals` / `user_interests` (`SELECT`, `INSERT`, `DELETE`), `session_feedback` / `reports` (`SELECT`, `INSERT`), `blocks` (`SELECT`, `INSERT`, `DELETE`), `push_tokens` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`).
  - **No Access**: `moderation_actions` (all table grants revoked).
- **`service_role` Role**: Receives `ALL` table and routine access required by backend Edge Functions (`request-match`, `livekit-token`, etc.).

---

## 7. Live Database & RLS Verification Suite (`test:db-security`)

The database foundation, Row Level Security policies, RPC access controls, and least-privilege grants have been verified against a live local Supabase PostgreSQL engine (`pnpm run db:reset` / `pnpm run test:db-security`) with a 100% test pass rate across 17 automated checkpoints (`supabase/tests/rls-smoke-test.mjs`):

1. **Auth Profile Bootstrap**: Verified `on_auth_user_created` trigger fires on `auth.users` insertion, automatically creating a clean default `profiles` row (`display_name: null`, `onboarding_completed: false`, `availability_status: 'unavailable'`).
2. **Profile Update Security**: Verified `update_my_profile()` RPC permits valid attribute modifications while rejecting invalid enum values (`english_level`, `availability_status`).
3. **Unauthenticated Invocation**: Verified rejection when unauthenticated (`anon`) callers invoke `update_my_profile()` or attempt direct table updates.
4. **Public Profile Visibility**: Verified users can read own profile OR active onboarded profiles, while incomplete/inactive profiles remain private.
5. **Lookup Table Protection**: Verified `learning_goals` / `interests` are readable by authenticated users while mutations are strictly denied.
6. **User Goal Ownership**: Verified users can insert/delete own `user_goals` but cannot query or modify another user's goals.
7. **Match Request Isolation**: Verified direct client mutations are denied and read access is limited to the involved `requester_id` and `target_id`.
8. **Session Participant Visibility**: Verified confirmed participants (`session_participants`) can query their sessions.
9. **Unrelated Session Denial**: Verified non-participants (`User C`) are completely blocked from reading private sessions between A and B.
10. **Session Direct Mutation Denial**: Verified clients cannot directly insert or update `sessions` records.
11. **Feedback Author/Participant Enforcement**: Verified `session_feedback` policies enforce confirmed participant status and exact `author_id` matching.
12. **Block Ownership & Blocker Privacy**: Verified users can create blocks (`blocker_id = auth.uid()`) and the blocked target cannot see who blocked them.
13. **Report Author Enforcement**: Verified `reports` require exact `reporter_id` matching and reported users cannot view complaints.
14. **Moderation Action Denial**: Verified ordinary authenticated clients cannot read or write `moderation_actions`.
15. **Push Token Ownership**: Verified `push_tokens` enforce strict `user_id = auth.uid()` ownership across all operations.
16. **RLS Recursion Regression**: Verified nested queries across `sessions -> session_participants -> profiles` and `profiles -> user_goals -> learning_goals` execute cleanly without `42P17` recursion errors.
17. **Disposable Data Cleanup**: Verified complete cleanup of test users and cascaded application records.
