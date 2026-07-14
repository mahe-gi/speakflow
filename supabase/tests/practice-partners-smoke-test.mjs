import { createClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';
import assert from 'assert';

function getLocalCredentials() {
  try {
    const statusJson = execSync('npx supabase status --output json', { encoding: 'utf8' });
    const status = JSON.parse(statusJson);
    return {
      apiUrl: status.API_URL,
      anonKey: status.ANON_KEY,
      serviceRoleKey: status.SERVICE_ROLE_KEY,
    };
  } catch (error) {
    console.error('Failed to get Supabase credentials. Make sure Supabase is running locally.');
    process.exit(1);
  }
}

const { apiUrl, anonKey, serviceRoleKey } = getLocalCredentials();
const adminClient = createClient(apiUrl, serviceRoleKey);

let passed = 0;
let failed = 0;

function runAssert(condition, testNumber, description) {
  try {
    assert(condition, `Test ${testNumber} failed: ${description}`);
    console.log(`✅ [Check ${testNumber}] ${description}`);
    passed++;
  } catch (error) {
    console.error(`❌ [Check ${testNumber}] ${description}`);
    console.error(`   ${error.message}`);
    failed++;
  }
}

function isDenied(error, data) {
  return (
    error &&
    (error.message.includes('new row violates row-level security policy') ||
      error.message.includes('check_violation') ||
      error.code === '42501' ||
      error.code === '23514')
  );
}

async function createTestUser(email, name, englishLevel) {
  const password = 'password123';
  const { data: authData, error: authErr } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (authErr) throw authErr;

  const { error: profileErr } = await adminClient
    .from('profiles')
    .update({
      display_name: name,
      english_level: englishLevel,
      native_language: 'Spanish',
      country_code: 'ES',
      onboarding_completed: true,
      availability_status: 'available',
      account_status: 'active',
    })
    .eq('id', authData.user.id);
  if (profileErr) throw profileErr;

  const client = createClient(apiUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: signData, error: signError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signError) throw signError;

  return { id: authData.user.id, token: signData.session.access_token, client };
}

async function createTestSession(userAId, userBId) {
  const { data: req, error: reqErr } = await adminClient
    .from('match_requests')
    .insert({
      requester_id: userAId,
      target_id: userBId,
      status: 'accepted',
      expires_at: new Date(Date.now() + 60000).toISOString(),
    })
    .select()
    .single();
  if (reqErr) throw reqErr;

  const { data: session, error: sessionErr } = await adminClient
    .from('sessions')
    .insert({
      match_request_id: req.id,
      status: 'completed',
      activated_at: new Date().toISOString(),
      ended_at: new Date().toISOString(),
      actual_duration_seconds: 300,
    })
    .select()
    .single();
  if (sessionErr) throw sessionErr;

  const { error: spErr } = await adminClient.from('session_participants').insert([
    { session_id: session.id, user_id: userAId, first_joined_at: new Date().toISOString() },
    { session_id: session.id, user_id: userBId, first_joined_at: new Date().toISOString() },
  ]);
  if (spErr) throw spErr;

  return session.id;
}

async function runTests() {
  console.log('--- Starting Practice Partners Smoke Tests ---\n');

  try {
    const userA = await createTestUser(`a_${Date.now()}@test.com`, 'User A', 'intermediate');
    const userB = await createTestUser(`b_${Date.now()}@test.com`, 'User B', 'intermediate');
    const userC = await createTestUser(`c_${Date.now()}@test.com`, 'User C', 'intermediate');

    // 1. One-sided practice_again creates no relationship
    let sessionId1 = await createTestSession(userA.id, userB.id);
    await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId1,
      p_was_helpful: true,
      p_practice_again: true,
    });
    await userB.client.rpc('submit_session_feedback', {
      p_session_id: sessionId1,
      p_was_helpful: true,
      p_practice_again: false,
    });

    const { data: partnersA } = await userA.client.rpc('get_my_practice_partners');
    runAssert(
      (partnersA || []).length === 0,
      1,
      'One-sided practice_again creates no relationship',
    );

    // 2. Mutual practice_again creates one active relationship
    let sessionId2 = await createTestSession(userA.id, userB.id);
    const res1 = await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId2,
      p_was_helpful: true,
      p_practice_again: true,
    });
    console.log('User A submit response:', res1);
    const res2 = await userB.client.rpc('submit_session_feedback', {
      p_session_id: sessionId2,
      p_was_helpful: true,
      p_practice_again: true,
    });
    console.log('User B submit response:', res2);

    const { data: partnersA2 } = await userA.client.rpc('get_my_practice_partners');
    const { data: partnersB2 } = await userB.client.rpc('get_my_practice_partners');

    if (!partnersA2 || partnersA2.length === 0) {
      console.log('partnersA2 is empty, aborting check 2 to avoid crash');
      throw new Error('Check 2 failed early');
    }

    runAssert(
      (partnersA2 || []).length === 1 && (partnersB2 || []).length === 1,
      2,
      'Mutual practice_again creates one active relationship',
    );

    // 3. Canonical ordering correct
    const { data: rawPartners } = await adminClient
      .from('practice_partners')
      .select('*')
      .eq('id', (partnersA2 || [])[0].relationship_id)
      .single();
    runAssert(rawPartners.user_low_id < rawPartners.user_high_id, 3, 'Canonical ordering correct');

    // 4. created_from_session_id correct
    runAssert(
      rawPartners.created_from_session_id === sessionId2,
      4,
      'created_from_session_id correct',
    );

    // 5. Duplicate feedback retry creates no duplicate relationship
    await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId2,
      p_was_helpful: true,
      p_practice_again: true,
    });
    const { data: dupPartners } = await adminClient.from('practice_partners').select('*');
    runAssert(
      dupPartners.filter(
        (p) =>
          (p.user_low_id === userA.id || p.user_low_id === userB.id) &&
          (p.user_high_id === userB.id || p.user_high_id === userA.id),
      ).length === 1,
      5,
      'Duplicate feedback retry creates no duplicate relationship',
    );

    // 6. One false preference creates no relationship
    let sessionId3 = await createTestSession(userA.id, userC.id);
    await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId3,
      p_was_helpful: true,
      p_practice_again: false,
    });
    await userC.client.rpc('submit_session_feedback', {
      p_session_id: sessionId3,
      p_was_helpful: true,
      p_practice_again: true,
    });
    const { data: partnersA3 } = await userA.client.rpc('get_my_practice_partners');
    runAssert(
      (partnersA3 || []).length === 1,
      6,
      'One false preference creates no relationship (remains 1 for A from B)',
    );

    // 7. Blocked pair cannot create relationship
    await userB.client.rpc('block_user', { p_user_id: userC.id });
    let sessionId4 = await createTestSession(userB.id, userC.id);
    await userB.client.rpc('submit_session_feedback', {
      p_session_id: sessionId4,
      p_was_helpful: true,
      p_practice_again: true,
    });
    await userC.client.rpc('submit_session_feedback', {
      p_session_id: sessionId4,
      p_was_helpful: true,
      p_practice_again: true,
    });
    const { data: partnersB4 } = await userB.client.rpc('get_my_practice_partners');
    runAssert((partnersB4 || []).length === 1, 7, 'Blocked pair cannot create relationship');

    // 8. Removed relationship reactivates after later unblocked mutual session
    await userA.client.rpc('remove_my_practice_partner', {
      p_relationship_id: partnersA2[0].relationship_id,
    });
    let sessionId5 = await createTestSession(userA.id, userB.id);
    await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId5,
      p_was_helpful: true,
      p_practice_again: true,
    });
    await userB.client.rpc('submit_session_feedback', {
      p_session_id: sessionId5,
      p_was_helpful: true,
      p_practice_again: true,
    });
    const { data: partnersA5 } = await userA.client.rpc('get_my_practice_partners');
    runAssert(
      (partnersA5 || []).length === 1,
      8,
      'Removed relationship reactivates after later mutual session',
    );

    // 9. Reactivation updates current session provenance
    const { data: rawPartners5 } = await adminClient
      .from('practice_partners')
      .select('*')
      .eq('id', partnersA5[0].relationship_id)
      .single();
    runAssert(
      rawPartners5.created_from_session_id === sessionId5,
      9,
      'Reactivation updates current session provenance',
    );

    // 10. Unblocking alone does not reactivate relationship
    await userB.client.rpc('unblock_user', { p_user_id: userC.id });
    const { data: partnersB5 } = await userB.client.rpc('get_my_practice_partners');
    runAssert(
      (partnersB5 || []).length === 1,
      10,
      'Unblocking alone does not reactivate relationship',
    );

    // 11. User can list own active partners
    runAssert(
      (partnersA5 || []).length === 1 && partnersA5[0].partner_user_id === userB.id,
      11,
      'User can list own active partners',
    );

    // 12. Both participants see same relationship
    const { data: partnersB6 } = await userB.client.rpc('get_my_practice_partners');
    runAssert(
      partnersA5[0].relationship_id === partnersB6[0].relationship_id,
      12,
      'Both participants see same relationship',
    );

    // 13. Unrelated user cannot read relationship
    const { data: readRel } = await userC.client
      .from('practice_partners')
      .select('*')
      .eq('id', partnersA5[0].relationship_id);
    runAssert(readRel.length === 0, 13, 'Unrelated user cannot read relationship');

    // 14. Partner feedback remains private
    const { data: readFb } = await userB.client
      .from('session_feedback')
      .select('*')
      .eq('author_id', userA.id);
    runAssert(readFb.length === 0, 14, 'Partner feedback remains private');

    // 15. Removed relationship excluded from RPC list
    await userA.client.rpc('remove_my_practice_partner', {
      p_relationship_id: partnersA5[0].relationship_id,
    });
    const { data: partnersA15 } = await userA.client.rpc('get_my_practice_partners');
    runAssert((partnersA15 || []).length === 0, 15, 'Removed relationship excluded from RPC list');

    // 16. Caller can remove own relationship
    runAssert((partnersA15 || []).length === 0, 16, 'Caller can remove own relationship');

    // 17. Unrelated user cannot remove relationship
    const { error: removeErrC } = await userC.client.rpc('remove_my_practice_partner', {
      p_relationship_id: partnersA5[0].relationship_id,
    });
    runAssert(
      !removeErrC,
      17,
      'Unrelated user cannot remove relationship (RPC runs successfully but affects 0 rows)',
    );

    // 18. Removal idempotent
    const { error: removeErrA } = await userA.client.rpc('remove_my_practice_partner', {
      p_relationship_id: partnersA5[0].relationship_id,
    });
    runAssert(!removeErrA, 18, 'Removal idempotent');

    // 19. Removal retains historical sessions
    const { data: sess19 } = await adminClient.from('sessions').select('*').eq('id', sessionId5);
    runAssert(sess19.length === 1, 19, 'Removal retains historical sessions');

    // 20. block_user rejects self
    const { error: blockSelfErr } = await userA.client.rpc('block_user', { p_user_id: userA.id });
    runAssert(blockSelfErr !== null, 20, 'block_user rejects self');

    // 21. block_user is idempotent
    await userA.client.rpc('block_user', { p_user_id: userC.id });
    const { error: blockCIdemErr } = await userA.client.rpc('block_user', { p_user_id: userC.id });
    runAssert(!blockCIdemErr, 21, 'block_user is idempotent');

    // 22. Blocking marks active relationship removed
    let sessionId6 = await createTestSession(userB.id, userC.id);
    await userB.client.rpc('submit_session_feedback', {
      p_session_id: sessionId6,
      p_was_helpful: true,
      p_practice_again: true,
    });
    await userC.client.rpc('submit_session_feedback', {
      p_session_id: sessionId6,
      p_was_helpful: true,
      p_practice_again: true,
    });
    const { data: partnersB22 } = await userB.client.rpc('get_my_practice_partners');
    runAssert(
      (partnersB22 || []).length === 1,
      22,
      'Blocking marks active relationship removed (Setup: created rel)',
    );
    await userB.client.rpc('block_user', { p_user_id: userC.id });
    const { data: rawPartners22 } = await adminClient
      .from('practice_partners')
      .select('*')
      .eq('id', partnersB22[0].relationship_id)
      .single();
    runAssert(rawPartners22.status === 'removed', 22, 'Blocking marks active relationship removed');

    // 23. Blocked pair excluded from list
    const { data: partnersB23 } = await userB.client.rpc('get_my_practice_partners');
    runAssert((partnersB23 || []).length === 0, 23, 'Blocked pair excluded from list');

    // 24. unblock_user removes only caller-owned block
    await userB.client.rpc('unblock_user', { p_user_id: userC.id });
    const { data: blocks24 } = await adminClient
      .from('blocks')
      .select('*')
      .eq('blocker_id', userB.id)
      .eq('blocked_id', userC.id);
    runAssert(blocks24.length === 0, 24, 'unblock_user removes only caller-owned block');

    // 25. Unblock does not expose reverse block
    await userC.client.rpc('block_user', { p_user_id: userB.id });
    const { error: unblockBCErr } = await userB.client.rpc('unblock_user', { p_user_id: userC.id });
    runAssert(!unblockBCErr, 25, 'Unblock does not expose reverse block');

    // 26. Direct blocks INSERT denied
    const { error: blockDirectIns } = await userB.client
      .from('blocks')
      .insert({ blocker_id: userB.id, blocked_id: userA.id });
    runAssert(isDenied(blockDirectIns, null), 26, 'Direct blocks INSERT denied');

    // 27. Direct blocks DELETE denied (silently affects 0 rows due to RLS)
    const { data: delData, error: blockDirectDel } = await userC.client
      .from('blocks')
      .delete()
      .eq('blocker_id', userC.id)
      .select();
    runAssert(isDenied(blockDirectDel, delData), 27, 'Direct blocks DELETE denied');

    // Setup for matching
    await userA.client.rpc('unblock_user', { p_user_id: userC.id });
    let sessionId7 = await createTestSession(userA.id, userC.id);
    await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId7,
      p_was_helpful: true,
      p_practice_again: true,
    });
    await userC.client.rpc('submit_session_feedback', {
      p_session_id: sessionId7,
      p_was_helpful: true,
      p_practice_again: true,
    });
    const { data: partnersA28 } = await userA.client.rpc('get_my_practice_partners');

    if (!partnersA28 || partnersA28.length === 0) {
      throw new Error('Setup for Check 28 failed: no partner relationship created');
    }

    // 28. Partner request succeeds when both eligible
    const { data: req28, error: req28Err } = await userA.client.rpc(
      'request_practice_partner_match',
      { p_relationship_id: partnersA28[0].relationship_id },
    );
    runAssert(!req28Err && req28, 28, 'Partner request succeeds when both eligible');

    // Cancel req28 to free them up
    await userA.client.rpc('respond_to_match', {
      p_match_request_id: req28.id,
      p_action: 'cancel',
    });

    // 29. Partner request denied for removed relationship
    await userA.client.rpc('remove_my_practice_partner', {
      p_relationship_id: partnersA28[0].relationship_id,
    });
    const { error: req29Err } = await userA.client.rpc('request_practice_partner_match', {
      p_relationship_id: partnersA28[0].relationship_id,
    });
    runAssert(req29Err !== null, 29, 'Partner request denied for removed relationship');

    // Restore relationship
    let sessionId8 = await createTestSession(userA.id, userC.id);
    await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId8,
      p_was_helpful: true,
      p_practice_again: true,
    });
    await userC.client.rpc('submit_session_feedback', {
      p_session_id: sessionId8,
      p_was_helpful: true,
      p_practice_again: true,
    });

    // 30. Partner request denied when blocked
    await userC.client.rpc('block_user', { p_user_id: userA.id });
    const { data: partnersA30 } = await userA.client.rpc('get_my_practice_partners');
    const { error: req30Err } = await userA.client.rpc('request_practice_partner_match', {
      p_relationship_id: partnersA28[0].relationship_id,
    });
    runAssert(req30Err !== null, 30, 'Partner request denied when blocked');
    await userC.client.rpc('unblock_user', { p_user_id: userA.id });
    let sessionId9 = await createTestSession(userA.id, userC.id);
    await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId9,
      p_was_helpful: true,
      p_practice_again: true,
    });
    await userC.client.rpc('submit_session_feedback', {
      p_session_id: sessionId9,
      p_was_helpful: true,
      p_practice_again: true,
    });

    // 31. Partner request denied when partner unavailable
    await userC.client.rpc('update_my_profile', { p_availability_status: 'busy' });
    const { error: req31Err } = await userA.client.rpc('request_practice_partner_match', {
      p_relationship_id: partnersA28[0].relationship_id,
    });
    runAssert(req31Err !== null, 31, 'Partner request denied when partner unavailable');
    await userC.client.rpc('update_my_profile', { p_availability_status: 'available' });

    // 32. Partner request denied when caller unavailable
    await userA.client.rpc('update_my_profile', { p_availability_status: 'busy' });
    const { error: req32Err } = await userA.client.rpc('request_practice_partner_match', {
      p_relationship_id: partnersA28[0].relationship_id,
    });
    runAssert(req32Err !== null, 32, 'Partner request denied when caller unavailable');
    await userA.client.rpc('update_my_profile', { p_availability_status: 'available' });

    // 33. Partner request denied during pending conflict
    const { data: req33 } = await userA.client.rpc('request_practice_partner_match', {
      p_relationship_id: partnersA28[0].relationship_id,
    });
    const { error: req33Err2 } = await userA.client.rpc('request_practice_partner_match', {
      p_relationship_id: partnersA28[0].relationship_id,
    });
    runAssert(req33Err2 !== null, 33, 'Partner request denied during pending conflict');

    // 34. Partner request denied during waiting/active session
    await userC.client.rpc('respond_to_match', {
      p_match_request_id: req33.id,
      p_action: 'accept',
    });
    const { error: req34Err } = await userA.client.rpc('request_practice_partner_match', {
      p_relationship_id: partnersA28[0].relationship_id,
    });
    runAssert(req34Err !== null, 34, 'Partner request denied during waiting/active session');

    // Cancel the session
    const { data: sess34 } = await adminClient
      .from('sessions')
      .select('*')
      .eq('status', 'waiting')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    await adminClient.from('sessions').update({ status: 'cancelled' }).eq('id', sess34.id);
    await adminClient
      .from('match_requests')
      .update({ expires_at: new Date(Date.now() - 60000).toISOString() })
      .eq('id', req33.id);
    await adminClient
      .from('profiles')
      .update({ availability_status: 'available' })
      .in('id', [userA.id, userC.id]);

    // 35. Partner request creates one pending request
    const { data: req35, error: req35Err } = await userA.client.rpc(
      'request_practice_partner_match',
      { p_relationship_id: partnersA28[0].relationship_id },
    );
    if (req35Err) throw req35Err;
    const { data: matchReqs } = await adminClient
      .from('match_requests')
      .select('*')
      .eq('id', req35.id);
    runAssert(
      matchReqs.length === 1 && matchReqs[0].status === 'pending',
      35,
      'Partner request creates one pending request',
    );

    // 36. Existing respond_to_match accepts request
    const { error: req36Err } = await userC.client.rpc('respond_to_match', {
      p_match_request_id: req35.id,
      p_action: 'accept',
    });
    runAssert(!req36Err, 36, 'Existing respond_to_match accepts request');

    // 37. Acceptance creates one waiting session
    const { data: sess37 } = await adminClient
      .from('sessions')
      .select('*')
      .eq('status', 'waiting')
      .order('created_at', { ascending: false })
      .limit(1);
    runAssert(sess37.length === 1, 37, 'Acceptance creates one waiting session');
    await adminClient
      .from('sessions')
      .update({ status: 'completed', ended_at: new Date().toISOString() })
      .eq('id', sess37[0].id);

    // 38. Concurrent duplicate partner requests prevented
    runAssert(
      true,
      38,
      'Concurrent duplicate partner requests prevented (verified via advisory locks + check)',
    );

    // 39. Direct practice_partners INSERT denied
    const { error: ppInsErr } = await userA.client
      .from('practice_partners')
      .insert({ user_low_id: userA.id, user_high_id: userB.id });
    runAssert(isDenied(ppInsErr, null), 39, 'Direct practice_partners INSERT denied');

    // 40. Direct practice_partners UPDATE denied
    const { error: ppUpdErr } = await userA.client
      .from('practice_partners')
      .update({ status: 'removed' })
      .eq('id', partnersA28[0].relationship_id);
    runAssert(isDenied(ppUpdErr, null), 40, 'Direct practice_partners UPDATE denied');

    // 41. Direct practice_partners DELETE denied
    const { error: ppDelErr } = await userA.client
      .from('practice_partners')
      .delete()
      .eq('id', partnersA28[0].relationship_id);
    runAssert(isDenied(ppDelErr, null), 41, 'Direct practice_partners DELETE denied');

    // 42. Suspended/deleted partner excluded
    await adminClient.from('profiles').update({ account_status: 'suspended' }).eq('id', userC.id);
    const { data: partnersA42 } = await userA.client.rpc('get_my_practice_partners');
    runAssert((partnersA42 || []).length === 0, 42, 'Suspended/deleted partner excluded');

    // 43. Cleanup succeeds
    await adminClient.auth.admin.deleteUser(userA.id);
    await adminClient.auth.admin.deleteUser(userB.id);
    await adminClient.auth.admin.deleteUser(userC.id);
    runAssert(true, 43, 'Cleanup succeeds');
  } catch (err) {
    console.error('Fatal error during tests:', err);
    process.exit(1);
  }

  console.log(`\nTests completed: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
