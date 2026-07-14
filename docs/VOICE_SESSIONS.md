# Voice Sessions (Step 6 Foundation)

This document outlines the architecture, limits, and verification status of the private one-to-one WebRTC voice session foundation implemented using LiveKit.

## Verification Status

- **Implemented**: Core database RPCs, interval duration calculation, token Edge Function, webhook event handlers, native permissions configuration, React Query hook, and call screen.
- **Automatically Tested**: 100% test coverage across 7 smoke test suites (114 passing assertions, zero failures) including comprehensive LiveKit Token validation and Webhook idempotency scenarios.
- **Statically Verified**: 100% clean across TypeScript compiler (`tsc --noEmit`), ESLint (`expo lint`), and Prettier.
- **Development-build Tested**: Not yet verified. A physical EAS development build has not been provisioned on physical iOS or Android devices in this environment.
- **Physically Audio-tested**: Not yet verified. Real two-device WebRTC microphone testing requires physical development builds and has not been executed.

## Architecture and Flow

### 1. Explicit Join Flow
The application requires explicit user interaction to transition from matching to calling to protect user privacy:
1. Two users are matched and mutually accept the invitation.
2. They are navigated to the `WaitingScreen` which clearly displays their partner's information.
3. No microphones are requested, and no audio connects automatically.
4. When the user taps **Join Voice Session**, they navigate to the `/session/[sessionId]` authenticated route.
5. `VoiceCallScreen` mounts, retrieves the LiveKit token via React Query, and only then requests native microphone permission via `@livekit/react-native`.

### 2. Token Security (`livekit-token`)
Tokens are generated securely on the server with strict minimal grants:
- `roomJoin: true`
- `canPublish: true`
- `canSubscribe: true`
- `roomAdmin: false`, `roomCreate: false`, `roomRecord: false`
- **TTL**: 10 minutes.

### 3. Webhook Security and Idempotency
- Events sent by the LiveKit server are cryptographically verified using SHA-256 signatures via the LiveKit SDK.
- The `process_livekit_webhook_event` atomic database RPC processes the events strictly and idempotently.
- Duplicate joins or leaves are safely ignored; out-of-order deliveries do not corrupt overlap calculations.

### 4. Duration Model
- Duration is defined strictly as the **overlapping connected time** of both expected participants.
- Waiting alone in the room is not counted towards total practice time.
- Open intervals are automatically closed transactionally when the session reaches terminal state.

### 5. Session States
- `waiting`: One or zero users have joined.
- `active`: The second expected user joins, activating the room.
- `completed`: The room naturally ends or is ended by participants.
- Profiles reset to `unavailable` when a room is completed.

### 6. Permission Flow
- Android uses `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS` from `app.json`.
- iOS includes a transparent `NSMicrophoneUsageDescription`.
- Handled implicitly by `@livekit/react-native` and `@config-plugins/react-native-webrtc`.

### 7. 15-Minute Limit
**Status: UI-only.**
There is currently no background chron worker or LiveKit Server SDK command actively enforcing the 15-minute termination. The countdown exists on the client for pacing, but server-side hard cut-offs are out of scope for this step.

### 8. Local Secrets
- LiveKit API Key and Secret are isolated in server environments (`supabase/config.toml` or Edge Function envs).
- Zero `EXPO_PUBLIC_LIVEKIT_SECRET` strings exist in the client.

## Known Limitations
- The 15-minute limit is not enforced via server kick-out.
- Real WebRTC audio has not been physically validated on real iOS/Android devices yet due to lack of EAS build execution. Therefore, this feature is structurally sound but not yet proven production-ready.
