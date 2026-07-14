# SpeakFlow Staging Deployment Manual & Prerequisites

## 1. Overview & Preparation Protocol

This document outlines the exact manual step-by-step prerequisites required to provision, configure, and link the remote cloud staging environment for SpeakFlow (`Step 13`). All tasks listed here are **strictly manual operator prerequisites** that must be completed in the external cloud provider dashboards (`Supabase Cloud`, `LiveKit Cloud`, `Staging SMTP Provider`) prior to executing automated CLI linking (`supabase link`) or CI/CD deployments.

> [!WARNING]
> **Never rely on the currently linked project. Before each remote command, verify the exact expected staging project reference (`<STAGING_PROJECT_REF>`).**

> [!IMPORTANT]
> **Pending Operator Status**: None of these external staging cloud accounts or projects have been automatically created or provisioned by the AI coding assistant. Every account listed below is currently marked **PENDING USER CONFIGURATION** and requires explicit manual operator action.

---

## 2. Supabase Staging Project Provisioning (`Pending Manual Action`)

To establish the remote database and Edge Function backend for staging:

1. **Create Staging Project**: Log into the Supabase Cloud Dashboard and create a brand new project named `SpeakFlow - Staging`.
2. **Confirm Region & Isolation**: Select a cloud region geographically appropriate for testing. Confirm that this project is 100% separate from any production tenant and contains **zero production customer data**.
3. **Record Project Reference**: Record the unique 20-character Reference ID (`<STAGING_PROJECT_REF>`).
4. **Record Project API URL**: Record the Project URL (`<STAGING_SUPABASE_URL>`).
5. **Record Anonymous Client Key**: Record the `anon` / `public` JWT (`EXPO_PUBLIC_SUPABASE_ANON_KEY`).
6. **Store Service-Role Key Securely**: Record the `service_role` / `secret` JWT (`SUPABASE_SERVICE_ROLE_KEY`) and store it securely in your local terminal environment or vault. **Never** commit this key or embed it in the Expo mobile bundle.

---

## 3. LiveKit Staging Instance Provisioning (`Pending Manual Action`)

To establish real-time WebRTC voice infrastructure for staging calls:

1. **Create Staging Project**: Log into the LiveKit Cloud Dashboard and create a separate project named `SpeakFlow Staging Voice`.
2. **Record Secure WebSocket URL**: Record the WebSocket connection URL (`<STAGING_LIVEKIT_URL>`).
3. **Record API Key**: Record the generated LiveKit API Key (`LIVEKIT_API_KEY`).
4. **Store API Secret Securely**: Securely record the LiveKit API Secret (`LIVEKIT_API_SECRET`).
5. **Configure Webhook Endpoint**: After the Supabase Edge Functions are deployed to staging (`Step 13 Part B`), register the endpoint URL (`<STAGING_SUPABASE_URL>/functions/v1/livekit-webhook`) inside LiveKit Cloud Settings -> Webhooks. Note: `WebhookReceiver` inside `livekit-webhook` strictly consumes `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` to verify cryptographic HMAC signatures.

### LiveKit Architecture & Credential Consumption Protocol

- **Credentials Consumed by `/functions/v1/livekit-token`**: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`.
- **Credentials Consumed by `/functions/v1/livekit-webhook` (`WebhookReceiver`)**: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`.
- **Processed Webhook Event Names**: `participant_joined` (transitions `waiting` -> `active`), `room_finished` (transitions `active` -> `completed`).
- **Room Naming Convention**: Deterministic room name assigned via database RPC (`sf_voice_<session_id>`).
- **Participant Identity Convention**: Authenticated user ID (`auth.uid()`).
- **Idempotency Mechanism**: Server-side table insertion into `processed_livekit_webhooks` unique index inside `process_livekit_webhook_event` RPC.
- **Public vs. Private Exposure**: Only `<STAGING_LIVEKIT_URL>` (`ws://` or `wss://`) may be publicly exposed to the client if required. `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` must remain strictly private on the backend.

---

## 4. Email OTP & SMTP Staging Configuration (`Pending Manual Action`)

SpeakFlow strictly utilizes email-based One-Time Password (`OTP`) and magic link authentication (`email_confirm`). SMS and Twilio are explicitly out of scope. To configure remote delivery on staging without affecting production:

1. **Provision Staging SMTP Provider**: Establish an account with a verified transactional email provider (`Resend`, `AWS SES`, or `SendGrid`).
2. **Configure Supabase Auth SMTP**: Navigate to Supabase Dashboard (`SpeakFlow - Staging`) -> Authentication -> Providers -> Email -> SMTP Settings. Enter the host, port, username, password, sender email (`staging-auth@staging.speakflow.app`), and sender name.
3. **Important Configuration Note**: SMTP credentials are **NOT** required or consumed via application environment variables or Expo client code (`EXPO_PUBLIC_*`). They belong solely inside the Supabase Cloud Dashboard or local `supabase/config.toml`.
4. **Configure Rate Limits**: In Authentication -> Rate Limits, set test-friendly thresholds (`e.g., 30 emails per hour per IP`) appropriate for QA runs without triggering anti-spam lockouts.
5. **Configure Allowed Redirect URLs**: In Authentication -> URL Configuration -> Redirect URLs, add exact staging deep-link schemes (`speakflow://*`, `speakflow-staging://*`) and reject any wildcard or production URLs.

---

## 5. Application Staging Environment Preparation (`Pending Manual Action`)

To configure the React Native/Expo mobile bundle locally for staging deployment testing:

1. **Create Local Staging Environment File**: Copy `.env.staging.example` to `.env.staging` in your project root (`cp .env.staging.example .env.staging`).
2. **Verify Git Exclusivity**: Confirm via `git check-ignore .env.staging` that `.env.staging` is ignored and will never be committed.
3. **Populate Public Variables**: Fill `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` inside `.env.staging` with the values recorded from your Supabase Staging Project (`<STAGING_PROJECT_REF>`).
4. **Confirm Staging App Identifier**: Where separate staging binaries are built (`app.config.ts`), verify that the bundle identifier reflects staging (`com.speakflow.app.staging`) so it installs side-by-side with local or production builds.

---

## 6. Observability Status & Prohibited Logging Baseline

- **Edge Function Source Log Audit**: **Static inspection — reviewed** (Verified `console.log` statements inside `livekit-token` and `livekit-webhook` output strictly non-PII operational metadata such as `eventId` and `roomName`).
- **Supabase Auth Logs**: **Not performed** (Remote deployment pending).
- **Remote Edge Function Logs**: **Not performed** (Remote deployment pending).
- **Remote Database Logs**: **Not performed** (Remote deployment pending).
- **LiveKit Webhook Logs**: **Not performed** (Remote deployment pending).

### Prohibited Logging Baseline

Across all local, staging, and production environments, system and application logs must strictly exclude:

- Access tokens and bearer authentication headers (`Authorization`).
- Supabase `service_role` keys and database master passwords.
- Email OTP verification codes and magic link tokens.
- LiveKit API secrets (`LIVEKIT_API_SECRET`).
- Private safety report details, reasons, and reporter identities (`submit_user_report`).
- Full un-hashed user email addresses where avoidable.
