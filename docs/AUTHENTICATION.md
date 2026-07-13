# SpeakFlow Authentication Architecture (Phase 3)

This document outlines the production-quality authentication foundation for **SpeakFlow**, built using **Supabase Auth** (Email OTP / Magic-Link flow), **Expo Router**, **React Hook Form**, **Zod**, and **TanStack Query**.

---

## 1. Authentication Architecture & Provider Composition

Our authentication architecture decouples global authentication session management from server-state data caching:

```text
RootLayout (app/_layout.tsx)
 └── AppProviders (src/core/providers)
      ├── QueryProvider (TanStack Query client with retry & staleTime configuration)
      └── AuthProvider (Single Supabase auth state listener & profile query)
           └── RootNavigationGuard (Route redirection logic based on auth status)
                └── Stack (app/index.tsx, app/health.tsx, app/(auth)/*, app/(app)/*)
```

### Key Principles Enforced:

1. **Single Supabase Client (`getSupabaseClient()` / `supabase`)**: The application uses exactly one Supabase client instance initialized in `src/services/supabase/client.ts`. No secondary clients are ever instantiated.
2. **Single Auth Subscription**: `AuthProvider` registers a single `supabase.auth.onAuthStateChange` listener on mount and strictly calls `subscription.unsubscribe()` upon unmount.
3. **Clean Cache Invalidation**: When `signOut()` is invoked, `AuthProvider` immediately calls `queryClient.removeQueries({ queryKey: ['profile'] })` to clear cached profile information from memory.
4. **No Global Mutable Singleton State**: All consumers read session state safely via React Context (`useAuth()` / `useAuthContext()`).

---

## 2. Email OTP Flow & UX

To avoid mobile deep-linking complexity during early app development, SpeakFlow uses **Supabase Email OTP verification**:

1. **Sign-In Screen (`app/(auth)/sign-in.tsx`)**:
   - Accepts user email, trims whitespace, converts to lowercase, and validates formatting via Zod (`sendOtpSchema`).
   - Dispatches `authService.sendEmailOtp(email)` using the `useSendOtp` mutation hook.
   - Does not reveal whether an account already exists (Supabase Auth security best practice).
   - Upon success, pushes navigation to `/(auth)/verify-otp` with `email` in route parameters.

2. **OTP Verification Screen (`app/(auth)/verify-otp.tsx`)**:
   - Retrieves `email` from route parameters.
   - Accepts a 6-digit numeric verification code (`otp-field.tsx`).
   - Dispatches `authService.verifyEmailOtp(email, token)` using `useVerifyOtp`.
   - Includes a client-side **Resend Cooldown Timer (60s)** (`useSendOtp`). Note: Client cooldowns improve user experience and prevent accidental double-clicks; authoritative rate limits remain enforced by the Supabase backend (`HTTP 429`).
   - Includes a **Change Email** action to easily return to sign-in (`router.replace('/(auth)/sign-in')`).

---

## 3. Route Guard & Redirection Logic (`RootNavigationGuard`)

Our navigation guard (`RootNavigationGuard` inside `app/_layout.tsx`) prevents redirect loops and navigation flicker during initial application startup:

1. **Initialization Phase (`status === 'initializing'`)**:
   - When the app starts, `AuthProvider` queries `authService.getCurrentSession()`.
   - While `status === 'initializing'`, `RootNavigationGuard` performs zero redirects. The root `index.tsx` screen mounts cleanly without route thrashing.
2. **Unauthenticated Status (`status === 'unauthenticated'`)**:
   - If the active route is not in `(auth)` and not `/health`, the user is redirected cleanly (`router.replace('/(auth)/sign-in')`).
3. **Authenticated Status (`status === 'authenticated'`)**:
   - If the active route is in `(auth)` or at the root index (`/index`), the user is redirected (`router.replace('/(app)')`).
4. **Health Route Isolation (`/health`)**:
   - The `/health` diagnostic modal (`app/health.tsx`) is explicitly whitelisted. Users can open the health diagnostic screen at any time regardless of authentication status.

---

## 4. Profile Bootstrap & Account Status

When a user registers for the first time via Email OTP, Supabase executes our secure database trigger (`on_auth_user_created`) to automatically insert a corresponding default row into `public.profiles`.

### Client-Side Bootstrap Verification:

- **No Client Mutations**: The mobile client never attempts to insert or update `public.profiles` during sign-in.
- **TanStack Query Retry Model**: Inside `AuthProvider` and `AuthenticatedStatusScreen`, querying `getMyProfile(user.id)` is configured with exponential retry backoff (`retry: 3, retryDelay: 500ms * 2^attempt`). This ensures that if the database trigger takes a few milliseconds to settle, the mobile app recovers automatically without erroring out.
- **Step 4 Onboarding Boundary**: Since profile fields (`display_name`, `native_language`, `target_level`) are not yet gathered in Step 3, the authenticated landing screen (`app/(app)/index.tsx`) renders `AuthenticatedStatusScreen` to display the bootstrap status (`onboarding_completed: false`) and provide a clean sign-out action.

---

## 5. Session Persistence (`authStorage`)

Session tokens (`access_token`, `refresh_token`) are persisted locally via `src/services/supabase/auth-storage.ts`:

- **Expo SecureStore**: Used on native iOS and Android builds (`expo-secure-store`) for encrypted, hardware-backed keychain storage.
- **AsyncStorage Fallback**: Used safely when running in web or development environments where SecureStore is unavailable.
- **Automatic Token Refresh**: `supabaseInstance.auth.autoRefreshToken = true` is active, and `AppState` listeners automatically start/stop background refresh loops when the app enters the foreground or background.

---

## 6. Local Mailpit Email Testing

When testing against the local Supabase container (`pnpm run db:start`), outgoing emails are captured locally by **Mailpit** without needing external SMTP servers or API keys.

### Step-by-Step Verification Guide:

1. Start local Supabase:
   ```bash
   pnpm run db:start
   ```
2. Launch the application in a web browser or local simulator:
   ```bash
   pnpm exec expo start --web
   ```
3. Navigate to the Sign-In screen (`/(auth)/sign-in`) and enter a test email (e.g., `learner@example.com`).
4. Open the local Mailpit web interface in your browser:
   - **URL**: `http://127.0.0.1:54324`
5. Inspect the newly arrived verification email and copy the **6-digit numeric OTP code**.
6. Enter the 6-digit code into the Verify OTP screen (`/(auth)/verify-otp`).
7. Confirm that the application transitions immediately to `AuthenticatedStatusScreen` with `Profile Bootstrap: Verified & Initialized`.

---

## 7. Physical-Device Localhost Limitation

> [!WARNING]
> **`127.0.0.1` on a physical Android device points to the mobile handset itself, NOT your macOS host computer.**

If testing authentication on a physical Android phone against a local Docker Supabase instance (`pnpm run db:start`):

- **Option A (Recommended for Step 3 Development)**: Run and test the authentication flow via local web (`pnpm exec expo start --web`) on your macOS host where `127.0.0.1` reaches the local Supabase containers.
- **Option B (LAN IP Configuration)**: Ensure your Mac local firewall permits incoming traffic on ports `54321`-`54324`, find your Mac's local Wi-Fi IP (e.g., `192.168.1.50`), and update `.env` (`EXPO_PUBLIC_SUPABASE_URL=http://192.168.1.50:54321`) and `supabase/config.toml` (`additional_redirect_urls`) before building or launching on a physical handset.
- **Option C (Remote Project)**: Use a cloud-hosted Supabase development project with its remote HTTPS `EXPO_PUBLIC_SUPABASE_URL`.

---

## 8. Security Review & Boundaries

Our Step 3 implementation rigorously enforces all required security rules:

- **No Service-Role Key**: Only `EXPO_PUBLIC_SUPABASE_ANON_KEY` is present in `src/config/env.ts`.
- **Zero Secret Tracking**: `.env` is ignored (`git check-ignore .env`), and `git status` verifies no private keys or tokens are tracked.
- **No Sensitive Logging**: `authService.ts` catches and normalizes errors (`normalizeAuthError`) without logging raw JWTs, OTP tokens, or database connection strings.
- **No Parameter Leakage**: OTP codes are entered exclusively via secure uncontrolled inputs and submitted over POST payloads. They are never placed in URL query parameters or navigation state.
- **Strict RLS Enforcement**: Authentication alone does not grant blanket read/write permissions. `20260713000009_harden_grants_and_functions.sql` ensures all table access remains bound by least-privilege `authenticated` role grants and RLS ownership policies.

---

## 9. Future Google Sign-In Step

Google native authentication (OAuth / ID tokens) is deliberately **deferred to a separate reviewed step**.

- **Reasoning**: Native Google Sign-In (`@react-native-google-signin/google-signin` or `expo-auth-session`) requires registering external Google Cloud OAuth credentials, configuring SHA-1/SHA-256 Android certificate fingerprints, modifying native `app.json` / `eas.json` schemes, and building customized native EAS Development Builds (`apk` / `aab`).
- **Status**: Will be implemented once the Email OTP foundation and onboarding fields are fully settled.

---

## 10. Troubleshooting

- **`network_error` / `FetchError: request to http://127.0.0.1:54321/... failed`**:
  - Verify that local Supabase is running (`pnpm exec supabase status`).
  - If on a physical device or emulator, ensure you are not pointing to `127.0.0.1` unless port forwarding is explicitly configured (`adb reverse tcp:54321 tcp:54321`).
- **`invalid_otp` / verification failed**:
  - Confirm you entered the most recent OTP received in Mailpit (`http://127.0.0.1:54324`), as requesting a new code invalidates any previous unexpired tokens.

---

## 11. Automated End-to-End Authentication Verification Suite

In addition to manual Mailpit and browser/device testing, Step 3 includes a fully reproducible, automated integration test suite located at `supabase/tests/auth-smoke-test.mjs`.

### Running the Auth Verification Suite:

```bash
pnpm run test:auth
```

### Automated Verification Coverage:

1. **Request Email OTP**: Programmatically calls `signInWithOtp({ email })` via the public Supabase client (`ANON_KEY`) for a unique disposable email.
2. **Retrieve OTP from Mailpit**: Polling verification that extracts the 6-digit `{{ .Token }}` from the local Mailpit REST API (`http://127.0.0.1:54324/api/v1/messages`).
3. **Token Verification (`verifyOtp`)**: Validates the 6-digit code against Supabase Auth (`type: 'email'`) and verifies session establishment (`data.session.user.id`).
4. **Profile Trigger Bootstrap**: Queries `public.profiles` with retry resilience (`maybeSingle()`) to confirm that the `on_auth_user_created` database trigger initialized a default profile (`onboarding_completed: false`) cleanly.
5. **Session Restoration**: Confirms that active session queries (`getSession()`) return the authenticated state without requiring manual token insertion.
6. **Sign-Out & Cleanup**: Verifies that `signOut()` clears the active session completely, followed by automated cleanup of the disposable test user via the service-role admin client (`admin.deleteUser`).
