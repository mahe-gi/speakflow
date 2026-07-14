# App Polish, Reliability, Accessibility, and UX Consistency

## UX Consistency Rules

- All user-facing text uses proper sentence case.
- Standard primitives from `src/ui` (Button, TextInput, InlineMessage, Screen, LoadingIndicator) must be used.
- Spacing follows `theme.spacing` metrics uniformly (e.g., margins, gaps).
- Touch targets on interactive elements are at least 44x44 points.
- No placeholder content is displayed to actual users.

## Error Handling

- Raw backend exceptions (e.g., PostgreSQL constraints, Supabase errors) are securely swallowed and mapped via `mapError` into domain-level issues (e.g., `network_unavailable`, `request_conflict`).
- Users always see clear, actionable inline or modal error messages that explain what they can do next.

## Retry Behavior

- Query hooks (`useQuery`) are configured with limited automatic retries (e.g. `retry: 1`) to allow fast recovery on transient network drops without endless polling loops on hard failures (e.g. 403 Forbidden).
- Mutations (`useMutation`) default to `retry: false` to prevent accidental destructive re-submissions on poor networks.

## Offline Limitations

- The app requires an active network connection for core matchmaking and realtime voice functionality.
- Network loss is detected natively; if a mutation fails due to offline state, data is preserved in local forms so the user can hit 'retry' once they are online.
- No offline sync queues are utilized for sensitive data (e.g., blocking, reporting).

## Navigation Guards

- Unauthenticated users are hard-redirected to the Auth root.
- Incompletely onboarded users are hard-redirected to the Onboarding root.
- Users marked as `suspended` in `profiles.account_status` are isolated inside the `(restricted)` layout router, preventing access to matching, sessions, or notifications.

## Accessibility Decisions

- Buttons and TextInputs implement standard React Native `accessibilityRole` and `accessibilityLabel` bindings.
- Form fields include distinct error boundaries linked to their inputs via screen-reader compatible structures.

## Realtime Subscription Rules

- All `supabase.channel()` calls strictly unmount cleanly via `useEffect` cleanup functions.
- Realtime events rely on the presence of `user.id` or `session_id` and filters are scoped down to the current active user.

## Voice UI Limitations

- Real WebRTC traffic relies on LiveKit Cloud which is not deployed in local development mode.
- Local voice session screens correctly step through connection states natively, terminating at a clear 'waiting/connecting' layout without hard-crashing.
- Microphone permissions gracefully handle denial paths safely.

## Deferred Real-Device Testing

- Deep offline testing and iOS/Android physical hardware gesture accessibility is deferred to final physical deployments once EAS build architecture is activated.
