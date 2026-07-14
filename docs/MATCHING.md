# Availability & Partner Matching Foundation (Step 5)

SpeakFlow provides an authoritative, database-enforced real-time matching system that allows onboarded English learners to discover compatible peers, invite them to practice, and establish waiting sessions.

---

## 1. Architectural Overview

The matching foundation strictly enforces a **Server-Authoritative / Directional Invitation** architecture:

1. **Directional Request:** An available user (`requester`) initiates a practice search. The database selects a random compatible peer (`target`) who is currently `available` and shares the same `english_level`, creating a time-limited invitation (`pending` status, 60-second expiration).
2. **Mutual Consent:** Practice sessions cannot begin unilaterally. The target partner must explicitly review and `accept` the invitation. Either party can terminate the flow (`decline` by target, `cancel` by requester, or automatic expiration).
3. **Transactional Integrity:** All state transitions, candidate selections, and session creations execute atomically inside PostgreSQL via `SECURITY DEFINER` RPCs using `FOR UPDATE SKIP LOCKED` and `FOR UPDATE` row-level locks, preventing race conditions and double-booking.

---

## 2. Database Schema & State Transitions

### Table Structures

#### `match_requests`

Tracks directional invitations between two distinct users.

- `id` (UUID, Primary Key)
- `requester_id` (UUID, References `profiles(id)` ON DELETE CASCADE)
- `target_id` (UUID, References `profiles(id)` ON DELETE CASCADE)
- `status` (TEXT: `'pending'`, `'accepted'`, `'declined'`, `'cancelled'`, `'expired'`)
- `expires_at` (TIMESTAMPTZ, default `NOW() + INTERVAL '60 seconds'`)
- `responded_at` (TIMESTAMPTZ, nullable)
- `created_at`, `updated_at` (TIMESTAMPTZ)
- **Constraints:**
  - `CHECK (requester_id <> target_id)`
  - `CHECK (expires_at > created_at)`
  - Unique Partial Index: `match_requests_active_directional_pair_idx` on `(requester_id, target_id) WHERE status = 'pending'`

#### `sessions`

Tracks scheduled or active practice sessions.

- `id` (UUID, Primary Key)
- `match_request_id` (UUID, Unique Reference to `match_requests(id)`)
- `status` (TEXT: `'waiting'`, `'active'`, `'completed'`, `'cancelled'`)
- `scheduled_duration_seconds` (INTEGER, default `900` for 15 minutes)
- `started_at`, `ended_at` (TIMESTAMPTZ, nullable)

#### `session_participants`

Links users to sessions with role and attendance tracking.

- `session_id` (UUID, References `sessions(id)` ON DELETE CASCADE)
- `user_id` (UUID, References `profiles(id)` ON DELETE CASCADE)
- `role` (TEXT: `'learner'`)
- `attendance_status` (TEXT: `'expected'`, `'joined'`, `'left'`, `'missed'`)
- **Primary Key:** `(session_id, user_id)`

#### `profiles.availability_status`

Tracks peer readiness.

- Values: `'available'`, `'unavailable'`, `'busy'`

---

## 3. State Machine & Lifecycle Diagrams

### Availability Transitions

```
[unavailable] <---> [available] ---> [busy] (upon match acceptance)
                                       |
                                       v
                             [available/unavailable] (upon session end/cancel)
```

### Match Request & Session Lifecycle

```
[Requester Initiates Search]
             |
             v
 [SELECT FOR UPDATE SKIP LOCKED]
             |
             +---> No Candidate Available ---> Return 404 (No matching partner)
             |
             +---> Candidate Found
                         |
                         v
                [status: 'pending'] (expires in 60s)
                         |
      +------------------+------------------+
      |                  |                  |
      v                  v                  v
[Target Declines]  [Requester Cancels] [Timer Expired]
      |                  |                  |
      v                  v                  v
 [declined]         [cancelled]         [expired]

      |
      +---> [Target Accepts]
                 |
                 v
        [status: 'accepted']
                 |
                 +---> Creates exactly 1 `sessions` row (`status: 'waiting'`)
                 +---> Creates exactly 2 `session_participants` (`role: 'learner'`, `'expected'`)
                 +---> Updates both profiles (`availability_status: 'busy'`)
```

---

## 4. Row Level Security (RLS) & Access Rules

Direct client table mutations on `match_requests`, `sessions`, and `session_participants` are strictly disabled (`REVOKE ALL FROM PUBLIC, authenticated, anon`). All state transitions must pass through authorized RPC boundary functions.

Read visibility rules enforced via RLS:

- **`match_requests`**: Users can `SELECT` rows where `requester_id = auth.uid() OR target_id = auth.uid()`. Unrelated users are strictly denied read access.
- **`sessions` & `session_participants`**: Users can `SELECT` rows only for sessions in which they are a confirmed participant (`user_id = auth.uid()`).
- **`profiles`**: Public profile columns and `availability_status` are readable by all active onboarded users to facilitate UI rendering.

---

## 5. Transactional RPC Boundaries

All matching mutations run via `SECURITY DEFINER` functions that verify `auth.uid()`, confirm `onboarding_completed = true`, and enforce account status:

### `public.set_my_availability(p_status TEXT)`

- Validates status domain (`'available' | 'unavailable' | 'busy'`).
- Prevents switching to `'available'` if the user is currently involved in an active/waiting session (`SQLSTATE P0001`).
- Atomically updates `profiles.availability_status`.

### `public.request_my_match()`

- Expires stale pending requests involving the caller.
- If caller already has an unexpired pending request, returns it idempotently (`is_existing: true`).
- Enforces readiness: rejects callers who are not `available` or already inside an active session.
- Locks a random compatible candidate row using `SELECT id FROM public.profiles ... FOR UPDATE SKIP LOCKED LIMIT 1`. Candidate must be:
  - `onboarding_completed = true` and `account_status = 'active'`
  - `availability_status = 'available'`
  - Same `english_level` as caller (`requester_id <> target_id`)
  - Not involved in any active/waiting session
  - Not blocked by or blocking the caller in `public.blocks`
- Inserts a new `match_requests` row (`status = 'pending'`, `expires_at = NOW() + 60s`).

### `public.respond_to_match(p_match_request_id UUID, p_action TEXT)`

- Locks the `match_requests` row (`FOR UPDATE`).
- Validates expiration and verifies that the caller (`auth.uid()`) is an authorized participant (`requester_id` or `target_id`).
- Enforces action permissions:
  - `'accept' | 'decline'`: Allowed only for `target_id`.
  - `'cancel'`: Allowed only for `requester_id`.
- If `'accept'`:
  - Transitions request to `'accepted'`, sets `responded_at = NOW()`.
  - Inserts `sessions` (`status = 'waiting'`) and two `session_participants` (`'expected'`).
  - Transitions both `profiles.availability_status` to `'busy'`.

---

## 6. Edge Functions (`request-match` & `respond-match`)

Edge Functions serve as secure, REST-accessible orchestration wrappers around the transactional database RPCs:

- **`request-match`**: Invoked via `POST /functions/v1/request-match`. Extracts caller JWT, initializes a user-scoped Supabase client, calls `request_my_match()`, and returns standardized JSON responses (`200 OK` on match found/existing, `404 Not Found` if no candidate available, `400/403/409` on validation or session conflicts).
- **`respond-match`**: Invoked via `POST /functions/v1/respond-match` (`{ matchRequestId, action }`). Calls `respond_to_match()`, maps state failures to accurate HTTP codes (`404` for expired/missing, `403` for unauthorized action, `400` for already resolved, `200` on success), and returns the generated session details.

---

## 7. Frontend Architecture & React Native Hooks

The matching UI is modularized under `src/features/matching/`:

### Custom Hooks

- **`useAvailability()`**: Manages user availability toggle state, synchronizes with `profiles.availability_status`, and handles foreground/background AppState transitions.
- **`useFindPartner()`**: Orchestrates `request-match` invocation, manages 60-second countdown timers (`secondsRemaining`), and subscribes to Realtime updates for outgoing invitations.
- **`useIncomingRequests()`**: Polls and subscribes to incoming `pending` invitations where `target_id = auth.uid()`.
- **`useRespondToRequest()`**: Manages acceptance, decline, and cancellation via `respond-match`, and monitors the resulting `waiting` session state.

### UI Components

- **`AvailabilityToggle`**: Header switch allowing quick status changes (`Available` vs `Unavailable`).
- **`FindPartnerButton`**: Primary CTA on the authenticated dashboard to initiate a peer search.
- **`SearchingModal`**: Displays countdown and cancellation controls while waiting for a target partner to respond.
- **`IncomingRequestModal`**: Alerts target users to an incoming invitation with `Accept` and `Decline` actions.
- **`WaitingScreen`**: Displayed immediately upon mutual match acceptance, confirming participant roles before session start.

---

## 8. Realtime Subscriptions

Realtime updates are enabled on `match_requests` and `sessions` via the `supabase_realtime` publication (`ALTER PUBLICATION supabase_realtime ADD TABLE public.match_requests;`).
Frontend hooks subscribe using channels scoped to the authenticated user ID:

```typescript
const channel = supabase
  .channel(`match-requests-${userId}`)
  .on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'match_requests', filter: `requester_id=eq.${userId}` },
    (payload) => handleOutgoingUpdate(payload),
  )
  .subscribe();
```

---

## 9. Verification & Automated Test Suite

### Running Regression & Smoke Tests

The matching foundation is verified by a 29-check automated test suite (`matching-smoke-test.mjs`) that exercises local Edge Functions, RPC boundary constraints, RLS policies, concurrency guarantees (`FOR UPDATE SKIP LOCKED`), and Realtime publications.

```bash
# Run the Step 5 matching test suite against local Supabase
pnpm run test:matching

# Run the complete multi-layer regression test suite
pnpm run test:db-security
pnpm run test:auth
pnpm run test:onboarding
pnpm run test:storage
pnpm run test:matching
pnpm run typecheck
pnpm run lint
```

---

## 10. Out-of-Scope Boundary Statement

To preserve architectural clarity and lean foundation principles, Step 5 is strictly limited to availability, partner discovery, invitation negotiations, and `waiting` session creation.

**Strictly Out of Scope for Step 5:**

- **LiveKit / WebRTC / Audio Calls:** No real-time voice connections, room tokens, or media streams are implemented in this phase.
- **Push Notifications:** No APNs or FCM push notifications are dispatched for match invitations.
- **Analytics & Gamification:** No practice streaks, XP, leaderboards, or session ratings are tracked.
- **AI Matching / Scoring:** No machine learning interest ranking, trust scoring, or complex weighted algorithms are used; peer selection is strictly random among compatible same-level available peers.
