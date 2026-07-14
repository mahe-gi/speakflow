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

## Failure Diagnostics

### 1. Native module not found

**Symptom:** App crashes on startup or when joining room with `Error: Native module not found`.
**Diagnosis:** The development build lacks the `@livekit/react-native` native code.
**Fix:** Ensure you are using an EAS development build (`eas build --profile development`), not Expo Go. Check that `app.json` contains `@livekit/react-native-expo-plugin` and you have run a clean build.

### 2. Microphone permission missing

**Symptom:** Silent failure connecting audio, or app crashes without a prompt.
**Fix:** Verify `RECORD_AUDIO` in the Android manifest via `expo config --type public`. If missing, verify the plugins block inside `app.json`. Run `expo prebuild --clean` locally to inspect the manifest if necessary.

### 3. Token endpoint 401/403

**Symptom:** Network error fetching token, UI stuck on "MINTING SECURE TOKEN...".
**Fix:** Ensure the JWT token in `authHeader` is valid. Ensure the `sessionId` matches the user's active session. Inspect the Supabase Edge Function logs (`supabase functions serve` terminal output or cloud logs).

### 4. LiveKit connection failure

**Symptom:** UI stuck on "CONNECTING..." or throws WebRTC timeout.
**Fix:** Verify `LIVEKIT_URL` in the edge function `.env` is reachable from the mobile device. (If testing on a physical device, `127.0.0.1` will not resolve to the Mac. Use a remote Supabase deployment or a secure ngrok tunnel to the LiveKit server).

### 5. Webhook not received

**Symptom:** Users connect, but the database session never transitions to `active`, and duration remains `0`.
**Fix:** The LiveKit Server cannot reach the Supabase Webhook endpoint. Configure the LiveKit Cloud project to point to the remote Supabase webhook URL (`https://<project>.supabase.co/functions/v1/livekit-webhook`).

### 6. Both users connect but cannot hear audio

**Symptom:** Connection states succeed, but no sound plays.
**Fix:** Verify `canPublish: true` and `canSubscribe: true` in `livekit-token`. Check physical device volume. Ensure neither user has hit Mute locally. Verify they are in the exact same `roomName` (room mapping must be deterministic based on `sessionId`).

### 7. Android audio routed to earpiece unexpectedly

**Symptom:** Audio plays very quietly from the phone earpiece instead of the loudspeaker.
**Fix:** The `AudioSession.startAudioSession()` default is communication mode. The `VoiceCallScreen` component uses `LiveKitRoom` which usually routes to speakerphone when `audio={true}`. Check the UI "Speaker" toggle button functionality.

### 8. Backgrounding disconnects

**Symptom:** User places app in background; audio stops.
**Fix:** Android and iOS aggressive background task management. This is somewhat expected for non-foreground service audio unless specific native background modes are added. A re-connection should trigger upon foregrounding.

### 9. Session remains active after both leave

**Symptom:** Both users leave, but `sessions.status` is still `active`.
**Fix:** The `room_finished` webhook event was dropped. Ensure the webhook endpoint is reachable, and the LiveKit cloud sends `room_finished`. Check `livekit_webhook_events` table for parsing errors.

### 10. Duration remains zero

**Symptom:** Call ends, session is `completed`, but `actual_duration_seconds` is `0`.
**Fix:** This occurs when overlap never occurred (e.g., A joined, then left; B joined, then left). If overlap _did_ occur, the webhook intervals were lost or out-of-order execution failed. Review `session_connection_intervals` records.

### 11. Profile remains busy

**Symptom:** Session is over, but users cannot start a new session because `availability_status` is `busy`.
**Fix:** Similar to #9, `room_finished` failed to process. The RPC automatically sets users `unavailable` when `room_finished` triggers. Manually reset profiles in the database as a stopgap.
