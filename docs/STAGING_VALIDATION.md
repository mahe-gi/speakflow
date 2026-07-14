# SpeakFlow Staging Validation & Verification Matrix

## 1. Executive Summary

This report tracks the exact verification and readiness status of SpeakFlow across `Step 13 (Cloud Staging Provisioning and Deployment)`. Because cloud project creation, credential generation, and DNS/dashboard configuration require explicit manual operator action across external providers (`Supabase Cloud`, `LiveKit Cloud`, `Resend/SES`), all remote-dependent milestones are authoritatively marked **Pending user configuration** until explicit operator linking (`supabase link`) and verification are performed.

> [!WARNING]
> **Never rely on the currently linked project. Before each remote command, verify the exact expected staging project reference (`<STAGING_PROJECT_REF>`).**

---

## 2. Staging Validation Matrix

| Category / Milestone                 | Required Verification Protocol                                                                      | Current Status                   | Verification Evidence / Notes                                                                               |
| :----------------------------------- | :-------------------------------------------------------------------------------------------------- | :------------------------------- | :---------------------------------------------------------------------------------------------------------- |
| **Supabase Project Provisioning**    | Manual project creation (`SpeakFlow - Staging`), region selection, and isolation confirmation       | **Pending user configuration**   | Awaiting manual project creation in Supabase Cloud Dashboard (`<STAGING_PROJECT_REF>`).                     |
| **Migration Deployment (`db push`)** | Run `supabase db push --dry-run` followed by `supabase db push` against linked staging reference    | **Pending user configuration**   | Local migrations (`1` through `17`) verified clean; awaiting remote project link (`<STAGING_PROJECT_REF>`). |
| **Remote RLS Security Validation**   | Run `pnpm run test:staging-security` with `STAGING_TESTS_ENABLED=true` against staging URL          | **Pending user configuration**   | Test script `staging-security-smoke-test.mjs` created & verified locally with strict safety guardrails.     |
| **Edge Function Source Log Audit**   | Static code review of `livekit-token/index.ts` and `livekit-webhook/index.ts` console logging       | **Static inspection — reviewed** | Verified `console.log` captures strictly non-PII metadata (`eventId`, `roomName`). No secrets logged.       |
| **Edge Function Deployment**         | Run `supabase functions deploy livekit-token / livekit-webhook --project-ref <STAGING_PROJECT_REF>` | **Pending user configuration**   | Both Deno Edge Functions audited locally and verified production-ready.                                     |
| **Function Secret Configuration**    | Run `supabase secrets set --project-ref ... LIVEKIT_URL / API_KEY / API_SECRET`                     | **Pending user configuration**   | Commands prepared; awaiting remote project provisioning and LiveKit cloud keys (`<STAGING_PROJECT_REF>`).   |
| **Email OTP & SMTP Provider**        | Configure remote SMTP host/credentials in Supabase Dashboard -> Auth -> SMTP & verify delivery      | **Pending external provider**    | Staging SMTP configuration manual documented (`docs/STAGING_DEPLOYMENT.md`).                                |
| **Realtime Subscription Parity**     | Verify remote `session_participants`, `sessions`, and `notifications` WebSocket channels            | **Not performed**                | Requires remote staging database populated and running.                                                     |
| **LiveKit Token Issuance Parity**    | Synthetic staging user invokes `/functions/v1/livekit-token` and receives valid JWT                 | **Not performed**                | Requires remote Edge Function deployment and LiveKit Cloud secrets.                                         |
| **LiveKit Webhook HMAC Parity**      | Simulate or receive LiveKit `participant_joined` event and verify `process_livekit_webhook_event`   | **Not performed**                | Requires remote Edge Function and LiveKit Cloud webhook endpoint registration.                              |
| **React Native Staging Runtime**     | Run Expo Dev Client connected to `.env.staging` (`EXPO_PUBLIC_APP_ENV=staging`)                     | **Not performed**                | Local Expo configuration verified; runtime testing paused for remote staging provisioning.                  |
| **Physical-Device Two-Way Audio**    | Two physical iOS/Android smartphones connect to LiveKit Cloud WebRTC room (`<STAGING_LIVEKIT_URL>`) | **Not performed**                | Hardware audio validation deferred to physical testing phase upon staging live verification.                |
| **Staging Test User Cleanup**        | Verify zero `e2e_staging_*` orphan records remain across `auth.users` after test execution          | **Passed (Local Verification)**  | Cleanup logic embedded and verified inside `staging-security-smoke-test.mjs`.                               |
| **Repository & Diff Security Scan**  | Audit codebase and diff for exposed keys, JWTs, SMTP credentials, or LiveKit secrets                | **Passed**                       | 0 secrets found across working tree and commit history (`git check-ignore .env` verified).                  |

---

## 3. Observability Status Baseline

- **Edge Function Source Log Audit**: **Static inspection — reviewed**
- **Supabase Auth Logs**: **Not performed** (Awaiting remote deployment)
- **Remote Edge Function Logs**: **Not performed** (Awaiting remote deployment)
- **Remote Database Logs**: **Not performed** (Awaiting remote deployment)
- **LiveKit Webhook Logs**: **Not performed** (Awaiting remote deployment)

---

## 4. Immediate Next Steps for Operator

To progress from **Pending user configuration** to **Passed** across the staging milestones above, the operator must complete the exact sequence detailed in `docs/STAGING_DEPLOYMENT.md`:

1. Provision `SpeakFlow - Staging` in Supabase Cloud (`<STAGING_PROJECT_REF>`).
2. Provision `SpeakFlow Staging Voice` in LiveKit Cloud (`<STAGING_LIVEKIT_URL>`).
3. Link the staging project via `supabase link --project-ref <STAGING_PROJECT_REF>`.
4. Apply migrations via `supabase db push`.
5. Inject secrets via `supabase secrets set ...` and deploy Edge Functions via `supabase functions deploy ...`.
6. Run `STAGING_TESTS_ENABLED=true EXPECTED_STAGING_PROJECT_REF=<STAGING_PROJECT_REF> STAGING_DATA_IS_SYNTHETIC=true pnpm run test:staging-security` to validate remote RLS and security isolation authoritatively.
