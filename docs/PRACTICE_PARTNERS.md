# Practice Partners

SpeakFlow's Practice Partners feature (Step 8) allows users to establish mutual, long-term learning relationships based on positive session feedback. This document details the technical implementation, boundaries, and behaviors of the Practice Partners system.

## Mutual Consent

Practice partner relationships are created exclusively through mutual consent, mediated by the server.

1. The relationship is formed atomically if and only if both participants in a completed (or eligible) session submit `practice_again=true` feedback.
2. A single `practice_again=true` preference does not create a relationship and is never exposed to the other user, ensuring feedback privacy and preventing asymmetrical expectations.
3. The server handles relationship creation securely within the `submit_session_feedback` RPC. Direct client inserts into the `practice_partners` table are strictly denied via RLS policies.

## Canonical Pair Model

To avoid duplicate entries and simplify lookups, the `practice_partners` table enforces canonical ordering using a composite unique constraint.

- `user_low_id`: The lexicographically smaller UUID of the two users.
- `user_high_id`: The lexicographically larger UUID of the two users.
  This ensures that the relationship between User A and User B is represented by exactly one row, regardless of who initiated the first `practice_again=true` feedback.

## Feedback Privacy

Session feedback remains strictly private. RLS policies prevent users from querying `session_feedback` records authored by their partners. The mutual consent mechanism does not require either user to inspect the other's feedback data directly.

## Block and Unblock Behavior

The blocking system is implemented to supersede partner relationships while preserving blocker privacy.

- Blocking a user (via `block_user` RPC) automatically transitions any active practice partner relationship with that user to a `removed` state.
- Blocked users are immediately excluded from `get_my_practice_partners` queries.
- Reverse blocks are not exposed; `unblock_user` only removes the caller's block without revealing whether the target user has also blocked the caller.
- Direct mutations on the `blocks` table are strictly denied.

## Remove versus Block

Users can remove a practice partner (via `remove_my_practice_partner` RPC) without blocking them.

- **Remove**: Sets the relationship status to `removed`. The partner disappears from the caller's partner list, but they can still be matched in the future via random queue or mutual sessions.
- **Block**: Unilaterally prevents the blocked user from communicating with or matching with the blocker across the entire platform.

## Reactivation Rules

Removed relationships are not automatically reactivated by unblocking.
A removed relationship can only be reactivated if both users later participate in a new mutual session and _both_ submit `practice_again=true` feedback again. When this happens, the existing row is updated to `active`, and `created_from_session_id` and `updated_at` are updated to reflect the new session provenance.

## Existing Matching-Flow Reuse

Practice Partners leverage the existing Step 5 matching infrastructure via `request_practice_partner_match`.

- Partner matches use the same robust concurrency controls, advisory locks, and row locks as standard matching.
- Partner matches use the same expiry (approx. 60 seconds) and `match_requests` architecture.
- Both users receive the same notifications and UI flows via `respond_to_match`.
- Requesting a partner is restricted to eligible, active, unblocked, and available partners.

## Concurrency Behavior

The system is fortified against concurrent race conditions:

- Duplicate feedback retries are handled cleanly without creating duplicate relationships.
- The same `FOR UPDATE SKIP LOCKED` and advisory lock boundaries from standard matching are applied to `request_practice_partner_match` to prevent duplicate concurrent partner requests or double bookings.
- Removing a partner is idempotent and transactionally safe.

## RPC and RLS Boundaries

All critical mutations are routed through `SECURITY DEFINER` RPCs to bypass direct table exposure while enforcing complex business logic.

- `submit_session_feedback`
- `block_user`
- `unblock_user`
- `remove_my_practice_partner`
- `request_practice_partner_match`
- `get_my_practice_partners`

Direct authenticated mutations (`INSERT`, `UPDATE`, `DELETE`) on `practice_partners` and `blocks` are strictly denied via RLS.

## Test Command

The entire Practice Partners suite can be verified locally using the smoke test script:

```bash
pnpm run test:partners
```

## Local-Only Development

The Practice Partners feature is developed and verified purely in the local Supabase instance. Remote Edge Functions, LiveKit Cloud credentials, and Supabase cloud deployments are strictly prohibited during this phase.

## Chat and Push Deferred

Rich communication features like chat, messaging, and push notifications are explicitly deferred to future steps (e.g., Step 9/10). The current implementation focuses exclusively on relationship management and integration with the existing voice session matching flow.
