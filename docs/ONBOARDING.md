# SpeakFlow Onboarding Architecture (Step 4)

This document details the production-grade multi-step profile onboarding foundation for **SpeakFlow**, built using **Supabase Auth & Database**, **Expo Router**, **React Hook Form**, **Zod**, and **TanStack Query**.

---

## 1. Onboarding Architecture & Route Composition

When users complete authentication via Email OTP (`Step 3`), they must complete their speaking profile (`Step 4`) before they are granted access to the core application features (`(app)` navigation).

```text
RootLayout (app/_layout.tsx)
 └── RootNavigationGuard
      ├── (auth)/*       -> Accessible only when unauthenticated
      ├── (onboarding)/* -> Accessible when authenticated AND onboarding_completed === false (or when explicitly editing profile)
      └── (app)/*        -> Accessible only when authenticated AND onboarding_completed === true
```

### Multi-Screen Step Flow

The onboarding process is structured into 7 focused screens hosted inside `app/(onboarding)/_layout.tsx` with shared navigation headers and progress indicators:

1. **Profile Setup (`/profile`)**: Captures `displayName` (2–40 chars) and `countryCode` (default `'India'`).
2. **Native Language (`/language`)**: Selects the user's primary native language (`nativeLanguage`).
3. **English Level (`/level`)**: Assesses current speaking proficiency (`englishLevel: 'beginner' | 'intermediate' | 'advanced'`).
4. **Learning Goals (`/goals`)**: Selects between 1 and 3 active goals from the `learning_goals` taxonomy (`goalIds`).
5. **Interests & Topics (`/interests`)**: Selects between 2 and 5 active topics from the `interests` taxonomy (`interestIds`).
6. **Profile Photo (`/photo`)**: Optional avatar upload (`avatarUri`), storing images securely in Supabase Storage (`avatars` bucket).
7. **Review & Confirm (`/review`)**: Presents a complete summary of selections, allows quick editing of any step, and submits atomically to the database.

---

## 2. Shared State Management (`OnboardingFormProvider`)

To preserve form progress cleanly across multiple screens without unnecessary database writes on every step transition, we use a shared React Context wrapper: `OnboardingFormProvider`.

- **React Hook Form + Zod (`onboardingSchema`)**: Validates data continuously and on step transitions.
- **Hydration from Database**: When `OnboardingFormProvider` mounts for an authenticated user (`user.id`), it calls `onboardingService.getMyExistingOnboardingData(user.id)` to load existing profile selections (from partial bootstrap or previous submissions) and pre-fills the form.
- **Hook Interface (`useOnboardingForm()`)**: Provides type-safe access to `form`, `currentStep`, `nextStep()`, `prevStep()`, `goToStep(step)`, `canProceed`, and step-specific validation triggers (`validateCurrentStep()`).

---

## 3. Atomic Database Submission (`complete_my_onboarding` RPC)

To guarantee that profile metadata, learning goals, and topic selections are saved with **strict atomicity**, all mutations are executed inside a PostgreSQL transaction via the `complete_my_onboarding` RPC function (`migration: 20260713000010_create_onboarding_and_storage.sql`).

### RPC Function Signature & Execution:

```sql
complete_my_onboarding(
  p_display_name text,
  p_country_code text,
  p_native_language text,
  p_english_level text,
  p_goal_ids text[] DEFAULT '{}'::text[],
  p_interest_ids text[] DEFAULT '{}'::text[],
  p_avatar_url text DEFAULT NULL
)
```

### Transactional Workflow inside the RPC:

1. **Authentication Verification**: Verifies `auth.uid() IS NOT NULL`, raising an exception (`42501`) if called anonymously.
2. **Input Domain & Boundary Validation**:
   - `p_display_name` length must be between 2 and 40 characters (`22023`).
   - `p_english_level` must strictly match `'beginner'`, `'intermediate'`, or `'advanced'`.
   - `p_goal_ids` array length must be between 1 and 3 items (`22023`).
   - `p_interest_ids` array length must be between 2 and 5 items (`22023`).
3. **Taxonomy Existence Verification**:
   - Verifies all supplied IDs in `p_goal_ids` exist in `public.learning_goals` where `is_active = true`.
   - Verifies all supplied IDs in `p_interest_ids` exist in `public.interests` where `is_active = true`.
4. **Idempotent Junction Table Updates**:
   - Deletes existing rows in `public.user_goals` where `user_id = auth.uid()`, then bulk inserts new selections.
   - Deletes existing rows in `public.user_interests` where `user_id = auth.uid()`, then bulk inserts new selections.
5. **Profile Finalization**:
   - Updates `public.profiles` for `auth.uid()`: sets `display_name`, `country_code`, `native_language`, `english_level`, `avatar_url`, sets `onboarding_completed = true`, and sets `availability_status = 'unavailable'`.

If any check or check constraint fails during execution, the entire PostgreSQL transaction rolls back instantly (`25P02`), preventing partial or orphaned records.

---

## 4. Supabase Storage & Avatar Security

Profile photos are uploaded to the `avatars` storage bucket (`supabase.storage.from('avatars').upload(path, blob)`).

### Security Boundaries Enforced by RLS:

- **Bucket Creation**: `avatars` bucket is configured with `public = true` and `file_size_limit = 5242880` (5MB).
- **Upload Ownership (`INSERT` / `UPDATE`)**: Users can only upload and overwrite files inside their own user ID directory (`(storage.foldername(name))[1] = auth.uid()::text`).
- **Deletions (`DELETE`)**: Users can only delete files within their own folder.
- **Public Visibility (`SELECT`)**: Avatar files are readable by anyone so partner cards can render images cleanly.

---

## 5. Row Level Security & Taxonomy Access

All onboarding tables are fully hardened with Row Level Security (`ENABLE ROW LEVEL SECURITY`):

| Table            | Operation                      | Policy Rule                                                                                              |
| :--------------- | :----------------------------- | :------------------------------------------------------------------------------------------------------- |
| `learning_goals` | `SELECT`                       | `auth.role() = 'authenticated' AND is_active = true`                                                     |
| `learning_goals` | `INSERT` / `UPDATE` / `DELETE` | Blocked for all authenticated/anon clients                                                               |
| `interests`      | `SELECT`                       | `auth.role() = 'authenticated' AND is_active = true`                                                     |
| `interests`      | `INSERT` / `UPDATE` / `DELETE` | Blocked for all authenticated/anon clients                                                               |
| `user_goals`     | `SELECT`                       | `auth.uid() = user_id` (Users see only their own goals)                                                  |
| `user_goals`     | `INSERT` / `UPDATE` / `DELETE` | `auth.uid() = user_id` (Controlled safely by RPC or client)                                              |
| `user_interests` | `SELECT`                       | `auth.uid() = user_id` (Users see only their own interests)                                              |
| `user_interests` | `INSERT` / `UPDATE` / `DELETE` | `auth.uid() = user_id` (Controlled safely by RPC or client)                                              |
| `profiles`       | direct `UPDATE`                | Direct client updates to `onboarding_completed` or `account_status` are blocked by RLS triggers/policies |

---

## 6. Automated Verification (`pnpm test:onboarding`)

We maintain an automated smoke test suite in `supabase/tests/onboarding-smoke-test.mjs`, executed via `pnpm test:onboarding`.

### Exactly 14 Checks Verified:

1. **[Check 1]**: Disposable user creation via admin harness, verifying initial profile has `onboarding_completed === false`.
2. **[Check 2]**: Execution of `complete_my_onboarding` RPC with valid selections sets `display_name`, `country_code`, `native_language`, `english_level`, `avatar_url`, `onboarding_completed = true`, and `availability_status = 'unavailable'`.
3. **[Check 3]**: Verification that `user_goals` table matches exact goal IDs selected.
4. **[Check 4]**: Verification that `user_interests` table matches exact interest IDs selected.
5. **[Check 5]**: Rejection of display names shorter than 2 or longer than 40 characters (`VALIDATION_ERROR`).
6. **[Check 6]**: Rejection of invalid domain values for `english_level`.
7. **[Check 7]**: Rejection of selecting `< 1` or `> 3` learning goals.
8. **[Check 8]**: Rejection of selecting `< 2` or `> 5` topics of interest.
9. **[Check 9]**: Rejection of nonexistent or inactive taxonomy IDs (`learning_goals` / `interests`).
10. **[Check 10]**: Security verification that unauthenticated clients cannot call `complete_my_onboarding`.
11. **[Check 11]**: Security verification that User A cannot directly insert or modify another user's goals or interests.
12. **[Check 12]**: Security verification that direct client `UPDATE` against `profiles.onboarding_completed` or `account_status` is blocked.
13. **[Check 13]**: Idempotency check verifying that re-submitting `complete_my_onboarding` cleanly replaces previous goals and interests without duplicate key constraint errors.
14. **[Check 14]**: Full cascade deletion test verifying that deleting a test user removes records across `profiles`, `user_goals`, and `user_interests`.

Run all checks:

```bash
pnpm test:onboarding
```

All 14 checks pass cleanly (`14 PASSED / 0 FAILED`).
