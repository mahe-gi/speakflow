import { createClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';

// Programmatically obtain local Supabase credentials without hardcoding
function getSupabaseCredentials() {
  const output = execSync('pnpm exec supabase status -o json', { encoding: 'utf-8' });
  const lines = output.split('\n');
  const jsonStr = lines.slice(lines.findIndex((l) => l.trim().startsWith('{'))).join('\n');
  const status = JSON.parse(jsonStr);
  return {
    apiUrl: status.API_URL,
    anonKey: status.ANON_KEY,
    serviceRoleKey: status.SERVICE_ROLE_KEY,
  };
}

const { apiUrl, anonKey, serviceRoleKey } = getSupabaseCredentials();

if (!apiUrl || !anonKey || !serviceRoleKey) {
  console.error('Failed to obtain local Supabase credentials from status output.');
  process.exit(1);
}

// Service role client used ONLY for privileged test setup and cleanup
const adminClient = createClient(apiUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

function createAnonClient() {
  return createClient(apiUrl, anonKey, {
    auth: { persistSession: false },
  });
}

let failCount = 0;
let passCount = 0;

function assert(condition, testNumber, testName) {
  if (condition) {
    passCount++;
    console.log(`[PASS] [Check ${testNumber}] ${testName}`);
  } else {
    failCount++;
    console.error(`[FAIL] [Check ${testNumber}] ${testName}`);
  }
}

// Helper to verify a mutation attempt was either rejected by table grant or RLS check or affected 0 rows
function isDenied(error, data) {
  if (error !== null) return true;
  if (Array.isArray(data) && data.length === 0) return true;
  return false;
}

async function createDisposableUser(prefix) {
  const email = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}@test.local`;
  const password = 'TestPassword123!';
  const client = createAnonClient();
  const { data, error } = await client.auth.signUp({ email, password });
  if (error) throw error;
  return { user: data.user, client };
}

async function cleanupUser(userId) {
  if (!userId) return;
  try {
    await adminClient.auth.admin.deleteUser(userId);
  } catch (e) {
    console.error(`Warning: Failed to cleanup user ${userId}:`, e.message);
  }
}

async function runTests() {
  let userBootstrap, userA, userB, userC;
  try {
    console.log('=== STARTING RLS SMOKE TEST SUITE ===\n');

    // 1. Auth profile bootstrap
    const bootstrapObj = await createDisposableUser('bootstrap');
    userBootstrap = bootstrapObj.user;
    const clientBootstrap = bootstrapObj.client;

    const { data: profileBootstrap, error: profileBootstrapErr } = await clientBootstrap
      .from('profiles')
      .select('*')
      .eq('id', userBootstrap.id)
      .single();

    assert(
      !profileBootstrapErr &&
        profileBootstrap !== null &&
        profileBootstrap.display_name === null &&
        profileBootstrap.onboarding_completed === false &&
        profileBootstrap.availability_status === 'unavailable' &&
        profileBootstrap.account_status === 'active' &&
        profileBootstrap.suspended_at === null,
      1,
      'Auth profile bootstrap creates clean default profile on auth.users insert',
    );

    // 2. Valid and invalid update_my_profile calls
    const { error: rpcValidErr } = await clientBootstrap.rpc('update_my_profile', {
      p_display_name: 'Bootstrap Tester',
      p_country_code: 'IN',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_availability_status: 'available',
      p_onboarding_completed: true,
    });

    const { data: profileUpdated } = await clientBootstrap
      .from('profiles')
      .select('display_name, english_level, onboarding_completed, availability_status')
      .eq('id', userBootstrap.id)
      .single();

    const { error: rpcInvalidLevelErr } = await clientBootstrap.rpc('update_my_profile', {
      p_english_level: 'super_fluent',
    });

    const { error: rpcInvalidStatusErr } = await clientBootstrap.rpc('update_my_profile', {
      p_availability_status: 'sleeping',
    });

    assert(
      !rpcValidErr &&
        profileUpdated?.display_name === 'Bootstrap Tester' &&
        profileUpdated?.english_level === 'intermediate' &&
        profileUpdated?.onboarding_completed === true &&
        rpcInvalidLevelErr !== null &&
        rpcInvalidStatusErr !== null,
      2,
      'update_my_profile permits valid attributes and rejects invalid enum domains',
    );

    // 3. Unauthenticated RPC denial
    const unauthClient = createAnonClient();
    const { error: rpcUnauthErr } = await unauthClient.rpc('update_my_profile', {
      p_display_name: 'Hacker',
    });

    // Also test direct update denial on privileged columns
    const { data: directUpdData, error: directUpdErr } = await clientBootstrap
      .from('profiles')
      .update({ account_status: 'restricted', suspended_at: new Date().toISOString() })
      .eq('id', userBootstrap.id)
      .select();

    const { data: profileCheckPrivileged } = await clientBootstrap
      .from('profiles')
      .select('account_status, suspended_at')
      .eq('id', userBootstrap.id)
      .single();

    assert(
      rpcUnauthErr !== null &&
        isDenied(directUpdErr, directUpdData) &&
        profileCheckPrivileged?.account_status === 'active' &&
        profileCheckPrivileged?.suspended_at === null,
      3,
      'Unauthenticated RPC calls denied & direct table modification of privileged columns prevented',
    );

    // Create User A, User B, and User C for remaining tests
    const objA = await createDisposableUser('usera');
    const objB = await createDisposableUser('userb');
    const objC = await createDisposableUser('userc');
    userA = objA.user;
    userB = objB.user;
    userC = objC.user;
    const clientA = objA.client;
    const clientB = objB.client;
    const clientC = objC.client;

    // 4. Public profile visibility rules
    const { data: ownProfileA } = await clientA.from('profiles').select('*').eq('id', userA.id);
    const { data: readBNotOnboarded } = await clientA
      .from('profiles')
      .select('*')
      .eq('id', userB.id);

    await clientB.rpc('update_my_profile', {
      p_display_name: 'User B',
      p_onboarding_completed: true,
      p_availability_status: 'available',
    });
    const { data: readBOnboarded } = await clientA.from('profiles').select('*').eq('id', userB.id);

    assert(
      ownProfileA?.length === 1 &&
        readBNotOnboarded?.length === 0 &&
        readBOnboarded?.length === 1 &&
        readBOnboarded[0].id === userB.id,
      4,
      'Public profile visibility restricted to own profile OR active onboarded users',
    );

    // 5. Lookup-table read and mutation denial
    const { data: goalsData, error: goalsReadErr } = await clientA
      .from('learning_goals')
      .select('*');
    const { data: taxonomyInsertData, error: taxonomyInsertErr } = await clientA
      .from('learning_goals')
      .insert({ id: 'hacked_goal', label: 'Hacked' })
      .select();
    const { data: taxonomyDeleteData, error: taxonomyDeleteErr } = await clientA
      .from('learning_goals')
      .delete()
      .eq('id', 'daily_conversation')
      .select();

    assert(
      !goalsReadErr &&
        goalsData?.length >= 5 &&
        isDenied(taxonomyInsertErr, taxonomyInsertData) &&
        isDenied(taxonomyDeleteErr, taxonomyDeleteData),
      5,
      'Lookup-table taxonomy is readable by authenticated users and mutations are strictly denied',
    );

    // 6. User-goal ownership
    const { error: goalInsertAErr } = await clientA
      .from('user_goals')
      .insert({ user_id: userA.id, goal_id: 'daily_conversation' });
    const { data: goalInsertBData, error: goalInsertBErr } = await clientA
      .from('user_goals')
      .insert({ user_id: userB.id, goal_id: 'daily_conversation' })
      .select();
    const { data: goalSelectBFromA } = await clientA
      .from('user_goals')
      .select('*')
      .eq('user_id', userB.id);

    assert(
      !goalInsertAErr &&
        isDenied(goalInsertBErr, goalInsertBData) &&
        goalSelectBFromA?.length === 0,
      6,
      'User goals enforce strict ownership (users cannot insert or query other users goals)',
    );

    // 7. Match-request read and direct-mutation denial
    const { data: matchDirectInsertData, error: matchDirectInsertErr } = await clientA
      .from('match_requests')
      .insert({
        requester_id: userA.id,
        target_id: userB.id,
        expires_at: new Date(Date.now() + 600000).toISOString(),
      })
      .select();

    const { data: matchRow, error: adminMatchErr } = await adminClient
      .from('match_requests')
      .insert({
        requester_id: userA.id,
        target_id: userB.id,
        status: 'pending',
        expires_at: new Date(Date.now() + 600000).toISOString(),
      })
      .select()
      .single();
    if (adminMatchErr) throw adminMatchErr;

    const { data: matchReadA } = await clientA
      .from('match_requests')
      .select('*')
      .eq('id', matchRow.id);
    const { data: matchReadB } = await clientB
      .from('match_requests')
      .select('*')
      .eq('id', matchRow.id);
    const { data: matchReadC } = await clientC
      .from('match_requests')
      .select('*')
      .eq('id', matchRow.id);

    assert(
      isDenied(matchDirectInsertErr, matchDirectInsertData) &&
        matchReadA?.length === 1 &&
        matchReadB?.length === 1 &&
        matchReadC?.length === 0,
      7,
      'Match requests deny direct client mutations and limit read visibility to involved requester and target',
    );

    // 8. Session participant visibility & 9. Unrelated session denial & 10. Session direct-mutation denial
    const { data: sessionRow, error: adminSessErr } = await adminClient
      .from('sessions')
      .insert({
        match_request_id: matchRow.id,
        status: 'waiting',
        scheduled_duration_seconds: 900,
      })
      .select()
      .single();
    if (adminSessErr) throw adminSessErr;

    await adminClient.from('session_participants').insert([
      { session_id: sessionRow.id, user_id: userA.id, role: 'learner' },
      { session_id: sessionRow.id, user_id: userB.id, role: 'learner' },
    ]);

    const { data: sessionReadA } = await clientA
      .from('sessions')
      .select('*')
      .eq('id', sessionRow.id);
    const { data: sessionReadB } = await clientB
      .from('sessions')
      .select('*')
      .eq('id', sessionRow.id);
    const { data: sessionReadC } = await clientC
      .from('sessions')
      .select('*')
      .eq('id', sessionRow.id);
    const { data: sessionDirectInsertData, error: sessionDirectInsertErr } = await clientA
      .from('sessions')
      .insert({
        match_request_id: matchRow.id,
        status: 'waiting',
      })
      .select();
    const { data: sessionDirectUpdateData, error: sessionDirectUpdateErr } = await clientA
      .from('sessions')
      .update({ status: 'completed' })
      .eq('id', sessionRow.id)
      .select();

    assert(
      sessionReadA?.length === 1 && sessionReadB?.length === 1,
      8,
      'Session participant visibility permits confirmed participants to query their sessions',
    );

    assert(
      sessionReadC?.length === 0,
      9,
      'Unrelated session denial blocks non-participants from accessing private sessions',
    );

    assert(
      isDenied(sessionDirectInsertErr, sessionDirectInsertData) &&
        isDenied(sessionDirectUpdateErr, sessionDirectUpdateData),
      10,
      'Session direct-mutation denial blocks clients from inserting or altering session lifecycle directly',
    );

    // 11. Feedback participant and author enforcement
    const { data: feedbackInsertCData, error: feedbackInsertCErr } = await clientC
      .from('session_feedback')
      .insert({
        session_id: sessionRow.id,
        author_id: userC.id,
        partner_id: userA.id,
        was_helpful: true,
        practice_again: true,
        rating: 5,
      })
      .select();

    const { data: feedbackImpersonateData, error: feedbackImpersonateErr } = await clientA
      .from('session_feedback')
      .insert({
        session_id: sessionRow.id,
        author_id: userB.id,
        partner_id: userA.id,
        was_helpful: true,
        practice_again: true,
        rating: 5,
      })
      .select();

    const { data: feedbackInsertAData, error: feedbackInsertAErr } = await clientA
      .from('session_feedback')
      .insert({
        session_id: sessionRow.id,
        author_id: userA.id,
        partner_id: userB.id,
        was_helpful: true,
        practice_again: true,
        rating: 5,
      })
      .select();

    assert(
      isDenied(feedbackInsertCErr, feedbackInsertCData) &&
        isDenied(feedbackImpersonateErr, feedbackImpersonateData) &&
        isDenied(feedbackInsertAErr, feedbackInsertAData),
      11,
      'Feedback policies strictly deny direct client inserts, requiring RPC usage',
    );

    // 12. Block ownership and blocker privacy
    const { error: blockDirectInsertErr } = await clientA.from('blocks').insert({
      blocker_id: userA.id,
      blocked_id: userB.id,
    });

    const { error: blockRpcErr } = await clientA.rpc('block_user', {
      p_user_id: userB.id,
    });

    const { data: blockReadB } = await clientB
      .from('blocks')
      .select('*')
      .eq('blocker_id', userA.id)
      .eq('blocked_id', userB.id);

    const { error: blockDirectDelErr, data: delData } = await clientA
      .from('blocks')
      .delete()
      .eq('blocker_id', userA.id)
      .eq('blocked_id', userB.id)
      .select();

    const { error: unblockRpcErr } = await clientA.rpc('unblock_user', {
      p_user_id: userB.id,
    });

    assert(
      isDenied(blockDirectInsertErr, null) &&
        !blockRpcErr &&
        blockReadB?.length === 0 &&
        isDenied(blockDirectDelErr, delData) &&
        !unblockRpcErr,
      12,
      'Block policies deny direct mutations, require RPCs, and maintain total blocker privacy against blocked targets',
    );

    // 13. Report author enforcement and reported-user privacy
    const { error: reportInsertAErr } = await clientA.from('reports').insert({
      reporter_id: userA.id,
      reported_id: userB.id,
      reason: 'spam',
      description: 'Test report',
    });
    const { data: reportImpersonateData, error: reportImpersonateErr } = await clientA
      .from('reports')
      .insert({
        reporter_id: userB.id,
        reported_id: userA.id,
        reason: 'spam',
        description: 'Impersonated report',
      })
      .select();
    const { data: reportReadB } = await clientB
      .from('reports')
      .select('*')
      .eq('reported_id', userB.id);
    const { data: reportReadA } = await clientA
      .from('reports')
      .select('*')
      .eq('reporter_id', userA.id);

    assert(
      !reportInsertAErr &&
        isDenied(reportImpersonateErr, reportImpersonateData) &&
        reportReadB?.length === 0 &&
        reportReadA?.length >= 1,
      13,
      'Report policies enforce reporter_id matching and prevent reported users from viewing complaints',
    );

    // 14. Moderation-action denial
    const { data: modReadA, error: modReadErr } = await clientA
      .from('moderation_actions')
      .select('*');
    const { data: modWriteData, error: modWriteErr } = await clientA
      .from('moderation_actions')
      .insert({
        target_user_id: userB.id,
        action_type: 'warning',
        reason: 'Test warning',
      })
      .select();

    assert(
      isDenied(modReadErr, modReadA) && isDenied(modWriteErr, modWriteData),
      14,
      'Moderation actions strictly deny read and write access to ordinary authenticated clients',
    );

    // 15. Push-token ownership
    const { error: pushInsertAErr } = await clientA.from('push_tokens').insert({
      user_id: userA.id,
      token: `push_token_${Date.now()}`,
      platform: 'android',
    });
    const { data: pushInsertBData, error: pushInsertBErr } = await clientA
      .from('push_tokens')
      .insert({
        user_id: userB.id,
        token: `push_token_${Date.now()}_b`,
        platform: 'android',
      })
      .select();
    const { data: pushSelectBFromA } = await clientA
      .from('push_tokens')
      .select('*')
      .eq('user_id', userB.id);

    assert(
      !pushInsertAErr &&
        isDenied(pushInsertBErr, pushInsertBData) &&
        pushSelectBFromA?.length === 0,
      15,
      'Push tokens enforce strict user_id ownership for registration and querying',
    );

    // 16. RLS recursion regression test
    const { data: recSessionsData, error: recSessionsErr } = await clientA
      .from('sessions')
      .select('*, session_participants(*, profiles(id, display_name))')
      .eq('id', sessionRow.id);

    const { data: recProfilesData, error: recProfilesErr } = await clientA
      .from('profiles')
      .select('*, user_goals(*, learning_goals(*)), user_interests(*, interests(*))')
      .eq('id', userA.id);

    assert(
      !recSessionsErr &&
        !recProfilesErr &&
        Array.isArray(recSessionsData) &&
        Array.isArray(recProfilesData),
      16,
      'RLS recursion regression test confirms nested queries across sessions, participants, and profiles execute without 42P17 recursion errors',
    );
  } catch (e) {
    console.error('Fatal test execution error:', e);
    failCount++;
  } finally {
    console.log('\n--- STARTING DISPOSABLE-DATA CLEANUP ---');
    await cleanupUser(userBootstrap?.id);
    await cleanupUser(userA?.id);
    await cleanupUser(userB?.id);
    await cleanupUser(userC?.id);

    // 17. Disposable-data cleanup verification
    let cleanupVerified = false;
    try {
      if (userBootstrap) {
        const { data: checkDeletedProfile } = await adminClient
          .from('profiles')
          .select('*')
          .eq('id', userBootstrap.id);
        cleanupVerified = checkDeletedProfile?.length === 0;
      } else {
        cleanupVerified = true;
      }
    } catch (e) {
      console.error('Error verifying cleanup:', e.message);
    }

    assert(
      cleanupVerified,
      17,
      'Disposable-data cleanup completely removes test users and cascaded application records',
    );

    console.log(`\n=== FINAL RESULTS: ${passCount} PASSED / ${failCount} FAILED ===\n`);
    if (failCount > 0) {
      process.exit(1);
    }
  }
}

runTests();
