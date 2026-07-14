# SpeakFlow Staging Safety Rules & Operational Protocol

## 1. Environment Isolation & Production Separation

- **Strict Separation**: The staging environment (`Supabase Staging Project`, `LiveKit Staging Instance`, and `Staging SMTP/Email Provider`) must exist as completely separate cloud projects/tenants from any production or local development instances.
- **Zero Cross-Contamination**: Under no circumstances may production database credentials, production LiveKit API secrets, or production SMTP credentials be entered into or referenced by staging configuration files (`.env.staging`), Edge Functions, or CI/CD pipelines.
- **No Customer Data**: The staging database may contain **only synthetic test data** created during QA and automated validation (`e2e_staging_*`). Production customer data must **never** be dumped, copied, migrated, or imported into the staging database.

> [!WARNING]
> **Never rely on the currently linked project. Before each remote command, verify the exact expected staging project reference (`<STAGING_PROJECT_REF>`).**

---

## 2. Secret Handling & Credential Security

- **Client Credential Exclusion**: The Supabase `service_role` key, `LIVEKIT_API_SECRET`, and any backend server key must **never** be exposed to the React Native/Expo client application, embedded in `EXPO_PUBLIC_*` variables, or committed to Git (`.env*`).
- **Edge Function Secrets**: Server-side secrets must be loaded strictly into remote Supabase Edge Function environments via secure CLI secret injection (`supabase secrets set ... --project-ref <STAGING_PROJECT_REF>`) or encrypted Supabase Vault.
- **Local Key Prohibition**: Local Supabase service-role keys and local edge secrets must never be used against remote staging endpoints or embedded in staging environment files.
- **Git Ignore Verification**: All environment files (`.env`, `.env.local`, `.env.staging`, `.env.production`) must be explicitly verified as ignored by Git (`git check-ignore`) prior to creating or modifying any configuration.

---

## 3. Remote-Operation Restrictions

Before executing any remote command against a cloud Supabase or LiveKit instance, the operator must verify the following invariants:

- **No Remote Database Resets**: Running `supabase db reset --linked` or `supabase db reset --project-ref ...` against a remote staging or production project is strictly **FORBIDDEN** unless explicitly authorized by a separate, formal review ticket.
- **No Historical Migration Edits**: Committed SQL migrations (`supabase/migrations/*.sql`) are immutable. Never edit historical migration files to resolve remote staging application failures. If a schema change or correction is required, create a new forward-only migration locally (`supabase migration new ...`).
- **No Destructive SQL**: Migrations pushed to staging must never contain `DROP DATABASE`, `DROP SCHEMA`, `TRUNCATE TABLE`, or un-scoped mass `DELETE` statements.
- **No Direct Schema Patching**: Never execute ad-hoc DDL queries or schema patches directly via the remote Supabase SQL Editor. Every schema mutation must flow through version-controlled migration files applied via `supabase db push`.

---

## 4. Synthetic Test-Data Policy

- **Synthetic Identifiers Only**: All automated and manual staging verification tests (`supabase/tests/staging-security-smoke-test.mjs`) must use uniquely identifiable synthetic accounts (`e2e_staging_${Date.now()}@test.local`).
- **Guaranteed Cleanup**: Staging validation scripts must wrap execution in `try { ... } finally { ... }` blocks to guarantee the deletion (`auth.admin.deleteUser`) of synthetic test accounts created during the test run using explicit user ID tracking (`createdUserIds`).
- **Selective Cleanup**: Cleanup operations must delete **only** those synthetic rows matching the unique test run prefix. Broad `DELETE FROM profiles;` or table truncations are prohibited.

---

## 5. Rollback Policy & Credential Rotation Procedure

- **Forward-Only Schema Rollbacks**: If a migration pushed to staging introduces a critical defect (`supabase db push`), do **not** attempt to run destructive rollback commands or edit the applied migration file. Instead:
  1. Create a corrective forward migration locally (`supabase migration new revert_broken_feature`).
  2. Test the reversal cleanly against local Docker services (`pnpm run db:reset && pnpm run db:types`).
  3. Push the corrective migration to staging (`supabase db push --dry-run && supabase db push`).
- **Edge Function Reversion**: If a deployed Edge Function (`livekit-token` or `livekit-webhook`) exhibits runtime errors on staging, immediately deploy the last known stable Git commit for that specific function (`supabase functions deploy <FUNCTION_NAME> --project-ref <STAGING_PROJECT_REF>`).
- **Emergency Credential Rotation**: If a staging or production secret (`service_role` key or `LIVEKIT_API_SECRET`) is ever suspected of exposure:
  1. Immediately revoke and regenerate the compromised secret in the respective cloud dashboard (Supabase Dashboard -> API -> Regenerate / LiveKit Cloud Settings -> Keys).
  2. Run `supabase secrets set <SECRET_NAME>="<NEW_VALUE>" --project-ref <STAGING_PROJECT_REF>` to update all running Edge Functions instantly.
  3. Restart any affected Edge Function runtime or client application instances.
