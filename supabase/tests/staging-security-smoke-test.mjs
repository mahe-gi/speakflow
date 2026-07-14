/**
 * SpeakFlow Remote Staging Security Smoke Test Suite
 *
 * Enforces strict identity guards and staging test safety:
 * - Requires explicit STAGING_TESTS_ENABLED=true
 * - Requires explicit EXPECTED_STAGING_PROJECT_REF
 * - Requires explicit STAGING_SUPABASE_URL, STAGING_SUPABASE_ANON_KEY, STAGING_SUPABASE_SERVICE_ROLE_KEY
 * - Requires explicit STAGING_DATA_IS_SYNTHETIC=true acknowledgement
 * - Refuses localhost / loopback / malformed / production URLs
 * - Derives project reference from URL and verifies exact match against EXPECTED_STAGING_PROJECT_REF
 * - Creates uniquely prefixed synthetic users (`e2e_staging_*@test.local`) and tracks every created user ID
 * - Deletes solely the users created during the invocation inside `try/finally` without truncation or broad DELETEs
 * - Exits non-zero if cleanup fails or any RLS verification check fails
 */

import { createClient } from '@supabase/supabase-js';

const STAGING_ENABLED = process.env.STAGING_TESTS_ENABLED === 'true';
const SYNTHETIC_ACK = process.env.STAGING_DATA_IS_SYNTHETIC === 'true';
const EXPECTED_REF = (process.env.EXPECTED_STAGING_PROJECT_REF || '').trim();
const TARGET_URL = (process.env.STAGING_SUPABASE_URL || '').trim();
const ANON_KEY = (process.env.STAGING_SUPABASE_ANON_KEY || '').trim();
const SERVICE_ROLE_KEY = (process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY || '').trim();

let passed = 0;
let failed = 0;

function assert(condition, testName, errorDetails = null) {
  if (condition) {
    passed++;
    console.log(`✅ [Check ${passed + failed}] ${testName}`);
  } else {
    failed++;
    console.error(`❌ [Check ${passed + failed}] ${testName}`);
    if (errorDetails) {
      console.error(
        '   Details:',
        typeof errorDetails === 'object' ? JSON.stringify(errorDetails) : errorDetails,
      );
    }
  }
}

async function runStagingSecurityTests() {
  console.log('=== STARTING SPEAKFLOW REMOTE STAGING SECURITY SMOKE TEST ===');

  // 1. Enforce STAGING_TESTS_ENABLED=true & STAGING_DATA_IS_SYNTHETIC=true
  if (!STAGING_ENABLED) {
    console.error(
      '❌ Refusing to run: process.env.STAGING_TESTS_ENABLED must be explicitly set to "true".',
    );
    process.exit(1);
  }
  if (!SYNTHETIC_ACK) {
    console.error(
      '❌ Refusing to run: process.env.STAGING_DATA_IS_SYNTHETIC must be explicitly set to "true".',
    );
    process.exit(1);
  }

  // 2. Enforce explicit staging environment credentials and reference
  if (!EXPECTED_REF || !TARGET_URL || !ANON_KEY || !SERVICE_ROLE_KEY) {
    console.error(
      '❌ Refusing to run: EXPECTED_STAGING_PROJECT_REF, STAGING_SUPABASE_URL, STAGING_SUPABASE_ANON_KEY, and STAGING_SUPABASE_SERVICE_ROLE_KEY must all be provided.',
    );
    process.exit(1);
  }

  // 3. Parse URL and enforce strict hostname and identity checks
  let urlObj;
  try {
    urlObj = new URL(TARGET_URL);
  } catch {
    console.error(`❌ Refusing to run: Malformed STAGING_SUPABASE_URL (${TARGET_URL})`);
    process.exit(1);
  }

  const host = urlObj.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('192.168.') ||
    host.startsWith('10.') ||
    host === '0.0.0.0'
  ) {
    console.error(`❌ Refusing to run against local or loopback address: ${host}`);
    process.exit(1);
  }

  if (
    host === 'speakflow.app' ||
    host === 'api.speakflow.app' ||
    host.includes('production') ||
    host.includes('prod-')
  ) {
    console.error(
      `❌ Refusing to run: Target URL points to an explicit production domain (${host})`,
    );
    process.exit(1);
  }

  if (!host.endsWith('.supabase.co') && !host.includes('staging')) {
    console.error(
      `❌ Refusing to run: Target hostname does not match verified staging pattern (${host})`,
    );
    process.exit(1);
  }

  // 4. Derive project reference from URL and verify exact parity against EXPECTED_STAGING_PROJECT_REF
  const derivedRef = host.split('.')[0];
  if (!derivedRef || derivedRef !== EXPECTED_REF) {
    console.error(
      `❌ Refusing to run: Derived project reference from URL (${derivedRef}) does not exactly match EXPECTED_STAGING_PROJECT_REF (${EXPECTED_REF}).`,
    );
    process.exit(1);
  }

  console.log(`🔒 Confirmed safe remote staging project reference: ${EXPECTED_REF}`);

  const adminClient = createClient(TARGET_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const runId = Math.random().toString(36).substring(2, 8);
  const ts = Date.now();
  const userAEmail = `e2e_staging_user_a_${ts}_${runId}@test.local`;
  const userBEmail = `e2e_staging_user_b_${ts}_${runId}@test.local`;
  const password = `StagingTestPwd_${runId}_!234`;

  const createdUserIds = [];
  let userA = null;
  let userB = null;

  try {
    // Check 1: Auth creation of uniquely prefixed synthetic users
    const { data: authA, error: errA } = await adminClient.auth.admin.createUser({
      email: userAEmail,
      password,
      email_confirm: true,
      user_metadata: { display_name: `e2e_staging_UserA_${runId}` },
    });
    const { data: authB, error: errB } = await adminClient.auth.admin.createUser({
      email: userBEmail,
      password,
      email_confirm: true,
      user_metadata: { display_name: `e2e_staging_UserB_${runId}` },
    });

    if (authA?.user?.id) createdUserIds.push(authA.user.id);
    if (authB?.user?.id) createdUserIds.push(authB.user.id);

    assert(
      !errA && !errB && authA?.user?.id && authB?.user?.id,
      '1. Create uniquely prefixed synthetic staging users',
    );

    const clientA = createClient(TARGET_URL, ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const clientB = createClient(TARGET_URL, ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: loginA, error: lErrA } = await clientA.auth.signInWithPassword({
      email: userAEmail,
      password,
    });
    const { data: loginB, error: lErrB } = await clientB.auth.signInWithPassword({
      email: userBEmail,
      password,
    });
    assert(
      !lErrA && !lErrB && loginA?.session && loginB?.session,
      '2. Authenticate synthetic users strictly via public anon key',
    );

    userA = { id: authA.user.id, client: clientA };
    userB = { id: authB.user.id, client: clientB };

    // Check 3: Complete Onboarding via ordinary authenticated RPC calls
    const { error: onbErrA } = await userA.client.rpc('complete_my_onboarding', {
      p_native_language: 'es',
      p_target_language: 'en',
      p_level: 'intermediate',
      p_learning_goals: ['fluency'],
      p_topics_of_interest: ['tech'],
    });
    const { error: onbErrB } = await userB.client.rpc('complete_my_onboarding', {
      p_native_language: 'fr',
      p_target_language: 'en',
      p_level: 'intermediate',
      p_learning_goals: ['fluency'],
      p_topics_of_interest: ['tech'],
    });
    assert(!onbErrA && !onbErrB, '3. Complete synthetic onboarding via authenticated RPCs');

    await userA.client.rpc('set_my_availability', { p_status: 'available' });
    await userB.client.rpc('set_my_availability', { p_status: 'available' });

    // Check 4: RLS Profile Ownership Verification (Direct update to another user's profile denied)
    const { error: rlsUpdateErr } = await userA.client
      .from('profiles')
      .update({ bio: 'Hacked by User A' })
      .eq('id', userB.id);
    assert(
      rlsUpdateErr && rlsUpdateErr.code === '42501',
      '4. RLS prevents updating another user profile directly',
    );

    // Check 5: Matching Request Isolation
    const { data: matchReq, error: matchErr } = await userA.client.rpc('request_my_match', {
      p_target_language: 'en',
      p_preferred_level: 'intermediate',
      p_topic: 'tech',
    });
    assert(
      !matchErr && matchReq?.id,
      '5. Request match successfully targets compatible staging candidate',
    );

    // Check 6: Notifications RLS Ownership (User A cannot query User B notifications directly)
    const { data: notifsBForA, error: notifRlsErr } = await userA.client
      .from('notifications')
      .select('*')
      .eq('user_id', userB.id);
    assert(
      (!notifsBForA || notifsBForA.length === 0) && !notifRlsErr,
      '6. RLS prevents querying another user notifications directly',
    );

    // Check 7: Report Privacy (Submit report and verify User B cannot view it)
    const { error: repErr } = await userA.client.rpc('submit_user_report', {
      p_reported_user_id: userB.id,
      p_reason: 'inappropriate_behavior',
      p_details: 'Staging security test check',
    });
    assert(!repErr, '7. Submit user report successfully via RPC');

    const { data: reportsB, error: repQueryErr } = await userB.client.from('reports').select('*');
    assert(
      (!reportsB || reportsB.length === 0) && !repQueryErr,
      '8. RLS prevents reported user from reading private reports',
    );

    // Check 9: Block / Unblock Directionality
    const { error: blockErr } = await userA.client.rpc('block_user', {
      p_blocked_user_id: userB.id,
    });
    assert(!blockErr, '9. Block target user successfully via RPC');

    const { data: blockedList } = await userA.client.rpc('get_my_blocked_users');
    assert(
      blockedList?.some((b) => b.blocked_user_id === userB.id),
      '10. Blocked target appears in get_my_blocked_users list',
    );

    const { error: unblockErr } = await userA.client.rpc('unblock_user', {
      p_blocked_user_id: userB.id,
    });
    assert(!unblockErr, '11. Unblock target user successfully via RPC');
  } catch (error) {
    console.error('❌ Unhandled exception during staging security test:', error);
    assert(false, 'No unhandled exceptions during staging test execution');
  } finally {
    console.log('--- STARTING SYNTHETIC STAGING USER CLEANUP ---');
    let cleanupSuccess = true;
    for (const uid of createdUserIds) {
      if (uid) {
        const { error } = await adminClient.auth.admin.deleteUser(uid);
        if (error) {
          console.error(`❌ Failed to delete synthetic staging user ID ${uid}:`, error.message);
          cleanupSuccess = false;
        } else {
          console.log(`🧹 Cleanly deleted synthetic staging user ID ${uid}`);
        }
      }
    }
    assert(cleanupSuccess, '12. Synthetic staging user cleanup succeeds via tracked ID removal');

    // Safe orphan check (count remaining records with this run prefix without deleting broadly or truncating)
    const { data: orphanCheck } = await adminClient.auth.admin.listUsers();
    const remainingOrphans =
      orphanCheck?.users?.filter((u) => u.email && u.email.includes(`_${runId}@test.local`))
        .length || 0;
    assert(
      remainingOrphans === 0,
      `13. Verified 0 remaining orphan records for test run prefix (${runId})`,
    );

    console.log(`=== STAGING SECURITY TEST COMPLETED: ${passed} PASSED / ${failed} FAILED ===`);
    if (failed > 0 || !cleanupSuccess) {
      process.exit(1);
    }
  }
}

runStagingSecurityTests();
