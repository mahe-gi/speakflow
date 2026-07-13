# SpeakFlow - Database Schema & Architecture

This document outlines the lean MVP PostgreSQL database schema for SpeakFlow, designed to run on Supabase (`PostgreSQL 15+`).

---

## 1. Schema Overview & Ownership

Every table in SpeakFlow resides in `public.*` and is strictly governed by Row Level Security (RLS) policies.

| Table Name             | Primary Key                | Ownership / Relationship                                                                        | Core Purpose                                                         |
| :--------------------- | :------------------------- | :---------------------------------------------------------------------------------------------- | :------------------------------------------------------------------- |
| `profiles`             | `id` (UUID)                | References `auth.users(id)` `ON DELETE CASCADE`                                                 | Core user profile, English proficiency, and availability.            |
| `learning_goals`       | `id` (TEXT)                | System Taxonomy (`public`)                                                                      | Preset learning goals (`daily_conversation`, `job_interview`, etc.). |
| `interests`            | `id` (TEXT)                | System Taxonomy (`public`)                                                                      | Preset conversation topics (`technology`, `travel`, etc.).           |
| `user_goals`           | `(user_id, goal_id)`       | Junction (`profiles` $\leftrightarrow$ `learning_goals`)                                        | User's selected learning goals.                                      |
| `user_interests`       | `(user_id, interest_id)`   | Junction (`profiles` $\leftrightarrow$ `interests`)                                             | User's selected conversation topics.                                 |
| `match_requests`       | `id` (UUID)                | `requester_id`, `target_id` $\rightarrow$ `profiles(id)`                                        | Directional speaking partner match requests.                         |
| `sessions`             | `id` (UUID)                | `match_request_id` $\rightarrow$ `match_requests(id)`                                           | Private voice call session lifecycle and LiveKit room tracking.      |
| `session_participants` | `(session_id, user_id)`    | `session_id` $\rightarrow$ `sessions`, `user_id` $\rightarrow$ `profiles`                       | Participant attendance, role, and connection statistics.             |
| `session_feedback`     | `id` (UUID)                | `session_id` $\rightarrow$ `sessions`, `author_id`/`partner_id` $\rightarrow$ `profiles`        | Post-session partner rating and practice-again feedback.             |
| `practice_partners`    | `id` (UUID)                | `user_low_id`, `user_high_id` $\rightarrow$ `profiles`                                          | Mutual ongoing practice partnerships established from sessions.      |
| `blocks`               | `(blocker_id, blocked_id)` | `blocker_id`, `blocked_id` $\rightarrow$ `profiles`                                             | User blocking to prevent future matching and interactions.           |
| `reports`              | `id` (UUID)                | `reporter_id`, `reported_id` $\rightarrow$ `profiles`, `session_id` $\rightarrow$ `sessions`    | Safety and abuse reports submitted by users.                         |
| `moderation_actions`   | `id` (UUID)                | `target_user_id`, `actor_user_id` $\rightarrow$ `profiles`, `report_id` $\rightarrow$ `reports` | Audit log of moderation interventions and suspensions.               |
| `push_tokens`          | `id` (UUID)                | `user_id` $\rightarrow$ `profiles(id)` `ON DELETE CASCADE`                                      | Registered FCM/APNs push notification device tokens.                 |

---

## 2. Table Specifications & Constraints

### `profiles`

- **`id`**: UUID primary key, cascades on `auth.users` deletion.
- **`display_name`**: Nullable until onboarding completion (`onboarding_completed = true`).
- **`english_level`**: Controlled CHECK (`english_level IN ('beginner', 'intermediate', 'advanced')`).
- **`availability_status`**: Controlled CHECK (`availability_status IN ('available', 'busy', 'in_session', 'unavailable')`). Default `'unavailable'`.
- **`account_status`**: Controlled CHECK (`account_status IN ('active', 'restricted', 'suspended', 'deleted')`). Default `'active'`.
- **`onboarding_completed`**: Boolean flag indicating profile readiness for partner matching.

### `match_requests`

- **Directional Pair Index**: `UNIQUE INDEX (requester_id, target_id) WHERE status = 'pending'` prevents duplicate concurrent invitations between the exact same requester and target.
- **Constraints**: `requester_id <> target_id`, `expires_at > created_at`.

### `sessions` & `session_participants`

- **Duration Constraint**: `scheduled_duration_seconds >= 180 AND scheduled_duration_seconds <= 3600` (3 to 60 minutes).
- **Time Check**: `ended_at IS NULL OR activated_at IS NULL OR ended_at >= activated_at`.
- **Participants**: Composite primary key `(session_id, user_id)` ensures idempotent participation tracking without restricting sessions strictly to fixed columns (`participant_1`/`participant_2`).

### `practice_partners`

- **Canonical Ordering**: To prevent duplicate bidirectional rows (`A-B` vs `B-A`), every partnership enforces `CHECK (user_low_id < user_high_id)` and `UNIQUE (user_low_id, user_high_id)`.

---

## 3. Status Lifecycles

### Match Request (`match_requests.status`)

```text
[pending] ---> (Accepted by target) ----> [accepted]  ---> (Session created)
          ---> (Declined by target) ----> [declined]
          ---> (Cancelled by requester)-> [cancelled]
          ---> (Timer expired) ---------> [expired]
```

### Session (`sessions.status`)

```text
[waiting] ---> (Both joined & LiveKit active) ---> [active] ---> (Duration reached / hung up) ---> [completed]
          ---> (Neither joined / timeout) -------> [no_show]
          ---> (Cancelled before activation) ----> [cancelled]
          ---> (One participant dropped out) ----> [abandoned]
```

### Profile Availability (`profiles.availability_status`)

```text
[unavailable] <---> (Marked by user / app opened) <---> [available] <---> (On call) <---> [in_session]
                                                      <---> [busy]
```

---

## 4. Intentionally Deferred Features & Tables

To maintain strict alignment with our lean MVP scope (`docs/MVP_SCOPE.md`), the following complex database structures are **intentionally omitted**:

1. **Presence & Heartbeat Tables (`user_presence`, `online_heartbeats`)**: Real-time availability (`is_online`) will be tracked ephemerally via Supabase Realtime Channels rather than writing high-frequency heartbeats to PostgreSQL disk.
2. **Reputation Event Sourcing & Trust Scores**: Complex numerical reputation scoring, karma events, and pronunciation ratings are omitted.
3. **Payment & Subscription Tables**: Billing and Stripe/revenue tables are out of scope for MVP.
4. **AI Tutors & Grammar Tables**: Automated AI speech grading and lesson histories are excluded.
5. **Video & Group Rooms**: Only one-to-one voice calls (`@livekit/react-native`) are supported.

---

## 5. Security-Definer Helper Functions & Verification

To protect privileged columns, prevent infinite RLS recursion (`42P17`), and automate profile creation, the schema defines three core functions with `prosecdef = t` (`SECURITY DEFINER`) and explicit `SET search_path = public`:

1. **`handle_new_user()` (`TRIGGER ON auth.users`)**: Fires immediately on sign-up, inserting a default linked `profiles` row (`display_name: null`, `onboarding_completed: false`, `availability_status: 'unavailable'`). Execution is revoked from `PUBLIC`.
2. **`update_my_profile(...)` (`RPC`)**: Whitelists user-editable profile columns and validates enum domains (`english_level`, `availability_status`) while preventing client manipulation of `account_status`, `suspended_at`, `id`, or `created_at`. Execution is restricted to `authenticated`.
3. **`is_session_participant(p_session_id UUID)` (`STABLE SQL Helper`)**: Checks participation in `public.session_participants` (`user_id = auth.uid()`) without triggering recursive RLS evaluations on nested session queries. Marked `STABLE` and restricted to `authenticated`.

### Automated Schema & Security Testing

All table definitions, RLS boundaries, and function grants are continuously verified by running:

```bash
pnpm run db:reset         # Reset local database and re-apply all 9 migrations
pnpm run db:types         # Regenerate exact TypeScript definitions
pnpm run test:db-security  # Execute the 17-point automated security test suite
```
