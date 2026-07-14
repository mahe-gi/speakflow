# Session Feedback Architecture (Step 7)

This document describes the design and implementation of the post-session feedback system in SpeakFlow.

## Design Philosophy

The feedback phase is mandatory logic for a language exchange app, but completing the form is **optional** for the user. We must collect it securely without relying on client-side logic to determine `partner_id` or session validity.

## RPCs

To protect data integrity, all reads and writes are routed through `SECURITY DEFINER` RPCs. Direct `INSERT` access on `public.session_feedback` is disabled.

### `get_my_session_summary(p_session_id UUID)`

- Requires the caller to be an authenticated participant of the given session.
- Returns only **terminal** sessions (`completed`, `abandoned`, `cancelled`, `no_show`). If the session is `active` or `waiting`, it throws an error ("Session is not finalized").
- Returns the exact `actual_duration_seconds` for accurate formatting.
- Safely retrieves the partner's display name, level, and avatar without exposing sensitive data (e.g. emails or moderation data).

### `submit_session_feedback(...)`

- Submits the `was_helpful`, `practice_again`, `rating`, `technical_issue`, and `comment` fields.
- Resolves the `partner_id` securely on the server via `session_participants`.
- Fails if the session is not terminal or if there aren't exactly 2 expected learners.
- Performs an UPSERT-like check: if feedback exists for this author and session, it returns `already_submitted` without modifying the first response. **Feedback is immutable after the first successful submission.**

## Validation & Rules

- **Comments**: Maximum 500 characters, trimmed. Empty/whitespace strings are stored as `NULL`.
- **Ratings**: Optional, must be integer 1-5.
- **Required**: `was_helpful` and `practice_again` booleans.
- **Terminal Status**: Users cannot submit feedback for an ongoing `active` session.

## `practice_again` Preference

In Step 7, the `practice_again` preference is stored purely as a feedback metric.

> **Note:** The actual creation of mutual `practice_partners` relationship rows is strictly deferred to **Step 8**. This step records only the single user's preference.

## Terminal Navigation Flow

1. While in the `VoiceCallScreen`, the client subscribes to/polls `useSessionStatus`.
2. When the server (via webhook) marks the session as `completed` or `abandoned`, the client UI stops the call controls and cleans up LiveKit.
3. The user is presented with a "View Session Summary" button to safely transition to the summary screen without racing the navigation stack.

## Local-Only Development Workflow

All validation for this feature was run strictly locally:

- `pnpm run db:reset`
- `pnpm run test:feedback`
- No cloud deployments or LiveKit configurations were modified.
