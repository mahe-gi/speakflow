import { createClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';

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

const adminClient = createClient(apiUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

function createAnonClient() {
  return createClient(apiUrl, anonKey, {
    auth: { persistSession: false },
  });
}

let passCount = 0;
let failCount = 0;

function assert(condition, testNumber, testName, errorDetails = '') {
  if (condition) {
    passCount++;
    console.log(`[PASS] [Check ${testNumber}] ${testName}`);
  } else {
    failCount++;
    console.error(`[FAIL] [Check ${testNumber}] ${testName}`);
    if (errorDetails) {
      console.error(`       Details: ${errorDetails}`);
    }
  }
}

async function runOnboardingSmokeTest() {
  console.log('=== STARTING ONBOARDING & TAXONOMY SMOKE TEST SUITE ===\n');

  let testUserA = null;
  let testUserB = null;

  try {
    // Setup disposable User A
    const emailA = `onboard_test_A_${Date.now()}@speakflow.dev`;
    const passwordA = 'TestPass!12345';
    const createResA = await adminClient.auth.admin.createUser({
      email: emailA,
      password: passwordA,
      email_confirm: true,
    });
    if (createResA.error || !createResA.data?.user) {
      throw new Error(`Failed to create disposable User A: ${createResA.error?.message}`);
    }
    testUserA = createResA.data.user;

    const clientA = createAnonClient();
    const signResA = await clientA.auth.signInWithPassword({
      email: emailA,
      password: passwordA,
    });
    if (signResA.error) {
      throw new Error(`User A sign in failed: ${signResA.error.message}`);
    }

    // Check 1: Bootstrap profile is incomplete
    const { data: initialProfile, error: profileErr } = await clientA
      .from('profiles')
      .select('*')
      .eq('id', testUserA.id)
      .single();

    assert(
      !profileErr && initialProfile && initialProfile.onboarding_completed === false,
      1,
      'Bootstrap profile is incomplete (onboarding_completed === false)',
      profileErr?.message,
    );

    // Execute complete_my_onboarding RPC using correct valid inputs
    const { error: rpcErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_avatar_url: 'https://example.com/avatar.jpg',
      p_goal_ids: ['daily_conversation', 'confidence'],
      p_interest_ids: ['technology', 'movies', 'travel'],
    });

    const { data: onboardedProfile } = await clientA
      .from('profiles')
      .select('*')
      .eq('id', testUserA.id)
      .single();

    // Check 2: Valid onboarding succeeds
    assert(!rpcErr && Boolean(onboardedProfile), 2, 'Valid onboarding succeeds', rpcErr?.message);

    // Check 3: Profile values persist
    assert(
      onboardedProfile &&
        onboardedProfile.display_name === 'Alex Rivera' &&
        onboardedProfile.country_code === 'India' &&
        onboardedProfile.native_language === 'Hindi' &&
        onboardedProfile.english_level === 'intermediate' &&
        onboardedProfile.avatar_url === 'https://example.com/avatar.jpg',
      3,
      'Profile values persist',
    );

    // Check 4: onboarding_completed becomes true
    assert(
      onboardedProfile && onboardedProfile.onboarding_completed === true,
      4,
      'onboarding_completed becomes true',
    );

    // Check 5: Correct goals are persisted
    const { data: userGoals } = await clientA
      .from('user_goals')
      .select('goal_id')
      .eq('user_id', testUserA.id);
    const goalIds = (userGoals || []).map((g) => g.goal_id).sort();

    assert(
      goalIds.length === 2 && goalIds[0] === 'confidence' && goalIds[1] === 'daily_conversation',
      5,
      'Correct goals are persisted',
    );

    // Check 6: Correct interests are persisted
    const { data: userInterests } = await clientA
      .from('user_interests')
      .select('interest_id')
      .eq('user_id', testUserA.id);
    const interestIds = (userInterests || []).map((i) => i.interest_id).sort();

    assert(
      interestIds.length === 3 &&
        interestIds[0] === 'movies' &&
        interestIds[1] === 'technology' &&
        interestIds[2] === 'travel',
      6,
      'Correct interests are persisted',
    );

    // Check 7: Invalid display name rejected
    const { error: shortNameErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'A',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['daily_conversation'],
      p_interest_ids: ['technology', 'movies'],
    });
    assert(
      Boolean(shortNameErr && shortNameErr.message.includes('between 2 and 40 characters')),
      7,
      'Invalid display name rejected',
    );

    // Check 8: Invalid English level rejected
    const { error: badLevelErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'super_fluent',
      p_goal_ids: ['daily_conversation'],
      p_interest_ids: ['technology', 'movies'],
    });
    assert(
      Boolean(badLevelErr && badLevelErr.message.includes('English level must be')),
      8,
      'Invalid English level rejected',
    );

    // Check 9: Zero goals rejected
    const { error: emptyGoalsErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: [],
      p_interest_ids: ['technology', 'movies'],
    });
    assert(
      Boolean(emptyGoalsErr && emptyGoalsErr.message.includes('between 1 and 3 learning goals')),
      9,
      'Zero goals rejected',
    );

    // Check 10: More than three goals rejected
    const { error: manyGoalsErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['daily_conversation', 'confidence', 'pronunciation', 'vocabulary'],
      p_interest_ids: ['technology', 'movies'],
    });
    assert(
      Boolean(manyGoalsErr && manyGoalsErr.message.includes('between 1 and 3 learning goals')),
      10,
      'More than three goals rejected',
    );

    // Check 11: Fewer than two interests rejected
    const { error: fewInterestsErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['daily_conversation'],
      p_interest_ids: ['technology'],
    });
    assert(
      Boolean(
        fewInterestsErr && fewInterestsErr.message.includes('between 2 and 5 topics of interest'),
      ),
      11,
      'Fewer than two interests rejected',
    );

    // Check 12: More than five interests rejected
    const { error: manyInterestsErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['daily_conversation'],
      p_interest_ids: ['technology', 'movies', 'travel', 'books', 'music', 'food'],
    });
    assert(
      Boolean(
        manyInterestsErr && manyInterestsErr.message.includes('between 2 and 5 topics of interest'),
      ),
      12,
      'More than five interests rejected',
    );

    // Check 13: Unknown goal rejected
    const { error: badGoalErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['nonexistent_goal_id'],
      p_interest_ids: ['technology', 'movies'],
    });
    assert(
      Boolean(badGoalErr && badGoalErr.message.includes('Invalid or inactive learning goal IDs')),
      13,
      'Unknown goal rejected',
    );

    // Check 14: Unknown interest rejected
    const { error: badInterestErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['daily_conversation'],
      p_interest_ids: ['nonexistent_interest_id', 'movies'],
    });
    assert(
      Boolean(
        badInterestErr && badInterestErr.message.includes('Invalid or inactive interest IDs'),
      ),
      14,
      'Unknown interest rejected',
    );

    // Check 15: Inactive goal rejected
    await adminClient.from('learning_goals').upsert({
      id: 'test_inactive_goal',
      label: 'Inactive Goal',
      sort_order: 99,
      is_active: false,
    });

    const { error: inactiveGoalErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['test_inactive_goal'],
      p_interest_ids: ['technology', 'movies'],
    });
    assert(
      Boolean(
        inactiveGoalErr &&
        inactiveGoalErr.message.includes('Invalid or inactive learning goal IDs'),
      ),
      15,
      'Inactive goal rejected',
    );
    await adminClient.from('learning_goals').delete().eq('id', 'test_inactive_goal');

    // Check 16: Inactive interest rejected
    await adminClient.from('interests').upsert({
      id: 'test_inactive_interest',
      label: 'Inactive Interest',
      sort_order: 99,
      is_active: false,
    });

    const { error: inactiveInterestErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['daily_conversation'],
      p_interest_ids: ['test_inactive_interest', 'movies'],
    });
    assert(
      Boolean(
        inactiveInterestErr &&
        inactiveInterestErr.message.includes('Invalid or inactive interest IDs'),
      ),
      16,
      'Inactive interest rejected',
    );
    await adminClient.from('interests').delete().eq('id', 'test_inactive_interest');

    // Check 17: Unauthenticated call rejected
    const unauthClient = createAnonClient();
    const { error: unauthErr } = await unauthClient.rpc('complete_my_onboarding', {
      p_display_name: 'Hacker',
      p_country_code: 'US',
      p_native_language: 'English',
      p_english_level: 'advanced',
      p_goal_ids: ['daily_conversation'],
      p_interest_ids: ['technology', 'movies'],
    });
    assert(
      Boolean(unauthErr && (unauthErr.code || unauthErr.message)),
      17,
      'Unauthenticated call rejected',
    );

    // Check 18: One user cannot onboard another user
    // Setup disposable User B
    const emailB = `onboard_test_B_${Date.now()}@speakflow.dev`;
    const passwordB = 'TestPass!12345';
    const createResB = await adminClient.auth.admin.createUser({
      email: emailB,
      password: passwordB,
      email_confirm: true,
    });
    testUserB = createResB.data?.user;

    const { error: rlsInsertErr } = await clientA.from('user_goals').insert({
      user_id: testUserB.id,
      goal_id: 'daily_conversation',
    });
    assert(
      Boolean(rlsInsertErr),
      18,
      'One user cannot onboard another user or modify their records',
    );

    // Check 19: Transaction rollback verified
    const preRollbackName = onboardedProfile.display_name;
    const { error: rollbackErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Broken Name Should Rollback',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'invalid_level_causes_abort',
      p_goal_ids: ['daily_conversation'],
      p_interest_ids: ['technology', 'movies'],
    });

    const { data: profileAfterRollback } = await clientA
      .from('profiles')
      .select('display_name')
      .eq('id', testUserA.id)
      .single();

    assert(
      Boolean(rollbackErr) && profileAfterRollback?.display_name === preRollbackName,
      19,
      'Transaction rollback verified (aborted RPC rolls back all changes atomically)',
    );

    // Check 20: Repeated valid onboarding is safe
    const { error: resubmitErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera Updated',
      p_country_code: 'United States',
      p_native_language: 'Spanish',
      p_english_level: 'advanced',
      p_avatar_url: 'https://example.com/avatar_new.jpg',
      p_goal_ids: ['job_interview'],
      p_interest_ids: ['sports', 'music'],
    });

    const { data: updatedGoals } = await clientA
      .from('user_goals')
      .select('goal_id')
      .eq('user_id', testUserA.id);
    const { data: updatedInterests } = await clientA
      .from('user_interests')
      .select('interest_id')
      .eq('user_id', testUserA.id);

    assert(
      !resubmitErr &&
        updatedGoals?.length === 1 &&
        updatedGoals[0].goal_id === 'job_interview' &&
        updatedInterests?.length === 2,
      20,
      'Repeated valid onboarding is safe',
    );

    // Check 21: Duplicate array IDs cannot bypass limits
    const { error: dupGoalsErr } = await clientA.rpc('complete_my_onboarding', {
      p_display_name: 'Alex Rivera',
      p_country_code: 'India',
      p_native_language: 'Hindi',
      p_english_level: 'intermediate',
      p_goal_ids: ['daily_conversation', 'daily_conversation'],
      p_interest_ids: ['technology', 'movies'],
    });
    assert(
      Boolean(dupGoalsErr && dupGoalsErr.message.includes('Invalid or inactive learning goal IDs')),
      21,
      'Duplicate array IDs cannot bypass limits or uniqueness constraints',
    );
  } catch (err) {
    console.error('\n[UNEXPECTED ERROR DURING TEST EXECUTION]:', err);
    failCount++;
  } finally {
    console.log('\n--- STARTING DISPOSABLE-DATA CLEANUP ---');
    if (testUserA?.id) {
      await adminClient.auth.admin.deleteUser(testUserA.id);
    }
    if (testUserB?.id) {
      await adminClient.auth.admin.deleteUser(testUserB.id);
    }

    // Check 22: Cleanup removes test users and data
    let cascadeSuccess = true;
    if (testUserA?.id) {
      const { data: pData } = await adminClient
        .from('profiles')
        .select('id')
        .eq('id', testUserA.id);
      const { data: gData } = await adminClient
        .from('user_goals')
        .select('goal_id')
        .eq('user_id', testUserA.id);
      const { data: iData } = await adminClient
        .from('user_interests')
        .select('interest_id')
        .eq('user_id', testUserA.id);

      if (
        (pData && pData.length > 0) ||
        (gData && gData.length > 0) ||
        (iData && iData.length > 0)
      ) {
        cascadeSuccess = false;
      }
    }

    assert(cascadeSuccess, 22, 'Cleanup removes test users and data');

    console.log(`\n=== FINAL RESULTS: ${passCount} PASSED / ${failCount} FAILED ===\n`);
    if (failCount > 0) {
      process.exit(1);
    }
  }
}

runOnboardingSmokeTest();
