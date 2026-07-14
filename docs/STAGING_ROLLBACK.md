# SpeakFlow Staging Rollback Procedure & Emergency Response

## 1. Overview & Core Philosophy

When operating against a remote cloud staging environment (`SpeakFlow - Staging`), rapid incident response must never compromise database integrity, historical migration traceability, or production isolation. This document specifies the authoritative procedures for rolling back broken staging deployments, rotating compromised credentials, and isolating defective Edge Functions.

---

## 2. Immediate Incident Mitigation Steps

If a staging deployment exhibits critical runtime failures, authentication loops, or memory leaks during QA:

1. **Stop Client Testing**: Notify the QA team to halt active mobile client testing (`Expo Staging Build` / TestFlight / Android Internal Distribution).
2. **Isolate or Revert Defective Edge Functions**: If `/functions/v1/livekit-token` or `/functions/v1/livekit-webhook` fails on staging:
   - Run `supabase functions deploy <FUNCTION_NAME> --project-ref <STAGING_PROJECT_REF>` targeting the last known verified Git commit.
   - Alternatively, temporarily delete or disable the staging webhook endpoint inside the LiveKit Cloud Dashboard -> Settings -> Webhooks to stop failing event loops.

---

## 3. Database Schema Reversion & Why Resets Are Forbidden

- **Why Remote Database Reset Is Forbidden**: Running `supabase db reset --linked` against cloud projects drops entire PostgreSQL schemas (`public`, `auth`, `storage`) and recreates them from scratch. While acceptable on ephemeral local Docker instances, running `--reset` on remote cloud projects destroys audit histories, breaks cloud replication/WAL pipelines, and risks catastrophic muscle-memory errors against production projects.
- **Why Historical Migrations Must Not Be Edited**: Historical migration files (`supabase/migrations/*.sql`) represent an immutable blockchain of schema transitions. Modifying previously committed SQL files breaks `supabase db push` checksum verification (`schema_migrations` table parity) across team workstations and cloud environments.
- **Authoritative Rollback Procedure (`Forward-Only Reversion`)**:
  1. Generate a new corrective migration locally: `supabase migration new revert_defective_staging_feature`
  2. Write explicit `DROP TABLE / DROP FUNCTION / ALTER TABLE` DDL inside the new migration file to reverse the problematic schema transition cleanly.
  3. Verify the reversal locally first: `pnpm run db:reset && pnpm run db:types && pnpm run test:e2e`
  4. Push the corrective migration to staging: `supabase db push --dry-run && supabase db push`

---

## 4. Emergency Secret Rotation Protocol

If a staging secret (`service_role` key, `LIVEKIT_API_SECRET`, or `LIVEKIT_WEBHOOK_SECRET`) is leaked or compromised:

1. **Revoke Cloud Credentials**:
   - For Supabase: Dashboard -> `SpeakFlow - Staging` -> Project Settings -> API -> `service_role` -> Regenerate.
   - For LiveKit: Dashboard -> `SpeakFlow Staging Voice` -> Settings -> Keys -> Delete compromised key & Generate new API Key/Secret.
2. **Update Staging Edge Function Secrets**:
   Run immediately inside your terminal:
   ```bash
   supabase secrets set \
     --project-ref <STAGING_PROJECT_REF> \
     LIVEKIT_API_KEY="<NEW_KEY>" \
     LIVEKIT_API_SECRET="<NEW_SECRET>" \
     LIVEKIT_WEBHOOK_SECRET="<NEW_WEBHOOK_SECRET>"
   ```
3. **Update Local Staging File (`.env.staging`)**: Update `EXPO_PUBLIC_SUPABASE_ANON_KEY` or backend secrets if the anonymous key or URLs changed. Never commit this file.

---

## 5. Synthetic Test User Cleanup

If a staging security or smoke test run is aborted prematurely before its `finally` block executes, clean up synthetic users without affecting unrelated data:

- **Exact Script Execution**: Run `pnpm run test:staging-security` with `STAGING_TESTS_ENABLED=true` to let the automated cleanup routine purge matching test users (`e2e_staging_*@test.local`).
- **Manual Programmatic Cleanup**: If necessary, run a safe Node.js script querying `auth.users` where `email LIKE 'e2e_staging_%'` and call `auth.admin.deleteUser(u.id)` one by one.
- **Prohibited Cleanup Commands**: Never execute `TRUNCATE TABLE profiles CASCADE;` or `DELETE FROM auth.users;` on staging.

---

## 6. Production Escalation Criteria

Under no circumstances may a staging build or configuration transition to production deployment (`Step 14 / EAS Production Build`) if any of the following criteria exist:

- **Unresolved Staging RLS Violation**: Any check failing in `staging-security-smoke-test.mjs`.
- **LiveKit Webhook HMAC Rejection**: Any failure in verifying cryptographic webhook signatures (`process_livekit_webhook_event`).
- **Unmanaged Secrets**: Any service-role or LiveKit secret detected in client bundles (`EXPO_PUBLIC_*`).
- **Pending Migrations**: Any discrepancy between `supabase migration list` local history and remote staging history.
