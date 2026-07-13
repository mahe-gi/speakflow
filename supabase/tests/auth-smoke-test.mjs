import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

// Helper for programmatic local Supabase credential extraction without printing secrets
function getLocalCredentials() {
  try {
    const rawOutput = execSync('npx supabase status --output json', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const status = JSON.parse(rawOutput);
    const apiUrl = status.API_URL || 'http://127.0.0.1:54321';
    const anonKey = status.ANON_KEY || status.PUBLISHABLE_KEY;
    const serviceRoleKey = status.SERVICE_ROLE_KEY;
    const mailpitUrl = status.MAILPIT_URL || status.INBUCKET_URL || 'http://127.0.0.1:54324';

    if (!apiUrl || !anonKey || !serviceRoleKey) {
      throw new Error('Incomplete local Supabase credentials found in status output.');
    }

    return { apiUrl, anonKey, serviceRoleKey, mailpitUrl };
  } catch (err) {
    console.error('[FAIL] Could not obtain local Supabase credentials via npx supabase status.');
    process.exit(1);
  }
}

// Helper to poll Mailpit API for the latest verification code sent to our test email
async function retrieveOtpFromMailpit(mailpitUrl, targetEmail, maxAttempts = 10) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${mailpitUrl}/api/v1/messages`);
      if (res.ok) {
        const data = await res.json();
        const messages = data.messages || [];
        const matchingMsg = messages.find(
          (m) =>
            m.To &&
            m.To.some(
              (recipient) => recipient.Address?.toLowerCase() === targetEmail.toLowerCase(),
            ),
        );

        if (matchingMsg) {
          const detailRes = await fetch(`${mailpitUrl}/api/v1/message/${matchingMsg.ID}`);
          if (detailRes.ok) {
            const detail = await detailRes.json();
            const body = detail.Text || detail.HTML || '';
            const match = body.match(/\b(\d{6})\b/);
            if (match) {
              return match[1];
            }
          }
        }
      }
    } catch {
      // Retry on network/timing delay
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return null;
}

async function runAuthSmokeTest() {
  console.log('=== STARTING AUTHENTICATION & OTP SMOKE TEST SUITE ===\n');

  const { apiUrl, anonKey, serviceRoleKey, mailpitUrl } = getLocalCredentials();
  const publicSupabase = createClient(apiUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminSupabase = createClient(apiUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const testEmail = `auth.smoke.${Date.now()}@speakflow.local`;
  let testUserId = null;
  let passedCount = 0;
  let failedCount = 0;

  function reportCheck(checkNum, name, passed, details = '') {
    if (passed) {
      console.log(`[PASS] [Check ${checkNum}] ${name}`);
      passedCount++;
    } else {
      console.error(`[FAIL] [Check ${checkNum}] ${name} - ${details}`);
      failedCount++;
    }
  }

  try {
    // Check 1: Request Email OTP (`sendEmailOtp`)
    const { error: sendError } = await publicSupabase.auth.signInWithOtp({
      email: testEmail,
      options: { shouldCreateUser: true },
    });
    reportCheck(
      1,
      'Request Email OTP for disposable test user via public Supabase client',
      !sendError,
      sendError ? sendError.message : '',
    );
    if (sendError) throw new Error('Cannot proceed without sending OTP');

    // Check 2: Retrieve 6-digit OTP from local Mailpit (`retrieveOtpFromMailpit`)
    const otpToken = await retrieveOtpFromMailpit(mailpitUrl, testEmail);
    reportCheck(
      2,
      'Retrieve 6-digit numeric verification code safely from Mailpit API',
      Boolean(otpToken && /^\d{6}$/.test(otpToken)),
      otpToken ? '' : 'No 6-digit token found in Mailpit messages after polling',
    );
    if (!otpToken) throw new Error('Cannot proceed without valid OTP token');

    // Check 3: Verify OTP (`verifyEmailOtp`)
    const { data: verifyData, error: verifyError } = await publicSupabase.auth.verifyOtp({
      email: testEmail,
      token: otpToken,
      type: 'email',
    });
    const session = verifyData?.session;
    const user = verifyData?.user || session?.user;
    if (user?.id) testUserId = user.id;

    reportCheck(
      3,
      'Verify OTP token and establish active authenticated Supabase session',
      Boolean(!verifyError && session && user?.id),
      verifyError ? verifyError.message : !session ? 'Session missing' : '',
    );
    if (!user?.id) throw new Error('Cannot proceed without active user ID');

    // Check 4: Confirm profile bootstrap row exists (`on_auth_user_created` trigger verification)
    let profileRow = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { data, error } = await publicSupabase
        .from('profiles')
        .select('*')
        .eq('id', testUserId)
        .maybeSingle();
      if (!error && data) {
        profileRow = data;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    reportCheck(
      4,
      'Confirm database trigger automatically initialized public.profiles row on auth insert',
      Boolean(
        profileRow && profileRow.id === testUserId && profileRow.onboarding_completed === false,
      ),
      !profileRow ? 'Profile row not found after retries' : '',
    );

    // Check 5: Confirm session restoration (`getCurrentSession`)
    const { data: getSessionData, error: getSessionError } = await publicSupabase.auth.getSession();
    reportCheck(
      5,
      'Confirm active session retrieval works directly via client state',
      Boolean(!getSessionError && getSessionData?.session?.user?.id === testUserId),
      getSessionError ? getSessionError.message : '',
    );

    // Check 6: Sign out and confirm session is cleared (`signOut`)
    const { error: signOutError } = await publicSupabase.auth.signOut();
    const { data: postSignOutData } = await publicSupabase.auth.getSession();
    reportCheck(
      6,
      'Sign out completes cleanly and clears current session state',
      Boolean(!signOutError && (!postSignOutData?.session || postSignOutData.session === null)),
      signOutError ? signOutError.message : '',
    );
  } catch (err) {
    console.error(`\n[FATAL] Test flow interrupted: ${err.message}`);
  } finally {
    // Cleanup: Remove disposable user with service-role client
    console.log('\n--- STARTING DISPOSABLE-DATA CLEANUP ---');
    if (testUserId) {
      const { error: deleteError } = await adminSupabase.auth.admin.deleteUser(testUserId);
      if (!deleteError) {
        console.log(
          `[PASS] Disposable test user (${testUserId}) deleted via service-role admin client.`,
        );
      } else {
        console.error(`[WARN] Failed to delete disposable test user: ${deleteError.message}`);
      }
    } else {
      console.log('[INFO] No test user was created; nothing to clean up.');
    }

    console.log(`\n=== FINAL RESULTS: ${passedCount} PASSED / ${failedCount} FAILED ===\n`);
    if (failedCount > 0) {
      process.exit(1);
    }
  }
}

runAuthSmokeTest();
