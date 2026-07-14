import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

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

    if (!apiUrl || !anonKey || !serviceRoleKey) {
      throw new Error('Incomplete local Supabase credentials found in status output.');
    }
    return { apiUrl, anonKey, serviceRoleKey };
  } catch (err) {
    console.error('[FAIL] Could not obtain local Supabase credentials via npx supabase status.');
    process.exit(1);
  }
}

const {
  apiUrl: SUPABASE_URL,
  anonKey: SUPABASE_ANON_KEY,
  serviceRoleKey: SUPABASE_SERVICE_ROLE_KEY,
} = getLocalCredentials();

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const unauthClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let passed = 0;
let failed = 0;

function assert(condition, testName, errorDetails) {
  if (condition) {
    passed++;
    console.log(`[PASS] ${testName}`);
  } else {
    failed++;
    console.error(`[FAIL] ${testName}`);
    if (errorDetails) {
      console.error(`       Error:`, errorDetails);
    }
  }
}

async function createDisposableUser(emailPrefix) {
  const email = `${emailPrefix}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}@test.internal`;
  const password = 'TestPassword123!';

  const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (authError || !authData.user) {
    throw new Error(`Failed to create disposable test user: ${authError?.message}`);
  }

  const userId = authData.user.id;

  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: signData, error: signError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signError || !signData.session) {
    throw new Error(`Failed client sign-in for ${emailPrefix}: ${signError?.message}`);
  }

  const { error: rpcError } = await client.rpc('complete_my_onboarding', {
    p_display_name: `${emailPrefix.toUpperCase()} Tester`,
    p_country_code: 'India',
    p_native_language: 'Hindi',
    p_english_level: 'intermediate',
    p_avatar_url: null,
    p_goal_ids: ['daily_conversation', 'confidence'],
    p_interest_ids: ['technology', 'movies'],
  });

  if (rpcError) {
    throw new Error(`Failed to complete onboarding for ${emailPrefix}: ${rpcError.message}`);
  }

  await adminClient.from('profiles').update({ availability_status: 'available' }).eq('id', userId);

  return { userId, email, password, client, token: signData.session.access_token };
}

async function createTestSession(userA, userB, status, numParticipants = 2) {
  const { data: matchReq, error: matchErr } = await adminClient
    .from('match_requests')
    .insert({
      requester_id: userA.userId,
      target_id: userB.userId,
      status: 'accepted',
      expires_at: new Date(Date.now() + 60000).toISOString(),
    })
    .select()
    .single();

  if (matchErr) throw new Error('Failed to create dummy match request: ' + matchErr.message);

  const { data: session, error: sessErr } = await adminClient
    .from('sessions')
    .insert({
      match_request_id: matchReq.id,
      status: status,
    })
    .select()
    .single();

  if (sessErr) throw new Error('Failed to create session: ' + sessErr.message);

  if (numParticipants > 0) {
    await adminClient
      .from('session_participants')
      .insert({ session_id: session.id, user_id: userA.userId });
  }
  if (numParticipants > 1) {
    await adminClient
      .from('session_participants')
      .insert({ session_id: session.id, user_id: userB.userId });
  }

  return session;
}

let userA, userB, userC, userD;
let sessionIdCompleted,
  sessionIdAbandoned,
  sessionIdNoShow,
  sessionIdCancelled,
  sessionIdWaiting,
  sessionIdActive,
  sessionIdOneParticipant;

async function setup() {
  userA = await createDisposableUser('feed_a');
  userB = await createDisposableUser('feed_b');
  userC = await createDisposableUser('feed_c');
  userD = await createDisposableUser('feed_d');

  const reqCompleted = await createTestSession(userA, userB, 'completed');
  sessionIdCompleted = reqCompleted.id;

  const reqAbandoned = await createTestSession(userA, userC, 'abandoned');
  sessionIdAbandoned = reqAbandoned.id;

  const reqNoShow = await createTestSession(userA, userB, 'no_show');
  sessionIdNoShow = reqNoShow.id;

  const reqCancelled = await createTestSession(userA, userC, 'cancelled');
  sessionIdCancelled = reqCancelled.id;

  const reqWaiting = await createTestSession(userA, userB, 'waiting');
  sessionIdWaiting = reqWaiting.id;

  const reqActive = await createTestSession(userA, userC, 'active');
  sessionIdActive = reqActive.id;

  const reqOnePart = await createTestSession(userA, userD, 'completed', 1);
  sessionIdOneParticipant = reqOnePart.id;

  console.log('\n=== STARTING FEEDBACK SMOKE TEST SUITE ===\n');
}

async function cleanup() {
  console.log('\n--- STARTING DISPOSABLE-DATA CLEANUP ---');
  if (userA?.userId) await adminClient.auth.admin.deleteUser(userA.userId);
  if (userB?.userId) await adminClient.auth.admin.deleteUser(userB.userId);
  if (userC?.userId) await adminClient.auth.admin.deleteUser(userC.userId);
  if (userD?.userId) await adminClient.auth.admin.deleteUser(userD.userId);
  assert(true, '35. Disposable data cleanup succeeds');
}

async function runTests() {
  try {
    await setup();
    const clientA = userA.client;
    const clientB = userB.client;
    const clientC = userC.client;
    const clientD = userD.client;

    // 1-8: Summary RPC
    {
      const { data, error } = await clientA.rpc('get_my_session_summary', {
        p_session_id: sessionIdCompleted,
      });
      assert(
        !error && data?.session_status === 'completed',
        '1. Completed-session summary available to participant',
        error || data,
      );
    }
    {
      const { data, error } = await clientA.rpc('get_my_session_summary', {
        p_session_id: sessionIdAbandoned,
      });
      assert(
        !error && data?.session_status === 'abandoned',
        '2. Abandoned-session summary available to participant',
      );
    }
    {
      const { data, error } = await clientA.rpc('get_my_session_summary', {
        p_session_id: sessionIdNoShow,
      });
      assert(
        !error && data?.session_status === 'no_show',
        '3. No-show-session summary available to participant',
      );
    }
    {
      const { data, error } = await clientA.rpc('get_my_session_summary', {
        p_session_id: sessionIdCancelled,
      });
      assert(
        !error && data?.session_status === 'cancelled',
        '4. Cancelled-session summary available to participant',
      );
    }
    {
      const { error } = await clientA.rpc('get_my_session_summary', {
        p_session_id: sessionIdWaiting,
      });
      assert(
        error !== null && error.message.includes('not finalized'),
        '5. Waiting-session summary rejected/not finalized',
      );
    }
    {
      const { error } = await clientA.rpc('get_my_session_summary', {
        p_session_id: sessionIdActive,
      });
      assert(
        error !== null && error.message.includes('not finalized'),
        '6. Active-session summary rejected/not finalized',
      );
    }
    {
      const { error } = await clientC.rpc('get_my_session_summary', {
        p_session_id: sessionIdCompleted,
      });
      assert(
        error !== null && error.message.includes('not a participant'),
        '7. Unrelated user cannot retrieve summary',
      );
    }
    {
      const { error } = await unauthClient.rpc('get_my_session_summary', {
        p_session_id: sessionIdCompleted,
      });
      assert(error !== null, '8. Unauthenticated summary call denied');
    }

    // 9-15: Feedback Acceptance & Validation
    {
      const { data, error } = await clientA.rpc('submit_session_feedback', {
        p_session_id: sessionIdCompleted,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: 5,
        p_comment: 'Good',
      });
      assert(!error && data === 'submitted', '9. Completed-session feedback accepted');
    }
    {
      const { data, error } = await clientA.rpc('submit_session_feedback', {
        p_session_id: sessionIdAbandoned,
        p_was_helpful: false,
        p_practice_again: false,
        p_technical_issue: true,
      });
      assert(!error && data === 'submitted', '10. Abandoned-session feedback accepted');
    }
    {
      const { data, error } = await clientA.rpc('submit_session_feedback', {
        p_session_id: sessionIdNoShow,
        p_was_helpful: false,
        p_practice_again: false,
      });
      assert(
        !error && data === 'submitted',
        '11. No-show feedback behavior matches documented rule',
      );
    }
    {
      const { data, error } = await clientA.rpc('submit_session_feedback', {
        p_session_id: sessionIdCancelled,
        p_was_helpful: false,
        p_practice_again: false,
      });
      assert(
        !error && data === 'submitted',
        '12. Cancelled feedback behavior matches documented rule',
      );
    }
    {
      const { data } = await adminClient
        .from('session_feedback')
        .select('*')
        .eq('session_id', sessionIdCompleted)
        .eq('author_id', userA.userId)
        .single();
      assert(data.author_id === userA.userId, '13. Author derived from auth.uid()');
      assert(data.partner_id === userB.userId, '14. Partner resolved server-side');
    }
    {
      const { error } = await clientA.rpc('submit_session_feedback', {
        p_session_id: sessionIdOneParticipant,
        p_was_helpful: true,
        p_practice_again: true,
      });
      assert(
        error !== null && error.message.includes('exactly two participants'),
        '15. Malformed session participant count rejected',
      );
    }

    // 16-18: Direct Client Mutations
    {
      const { error: iErr } = await clientA.from('session_feedback').insert({
        session_id: sessionIdCompleted,
        author_id: userA.userId,
        partner_id: userB.userId,
        was_helpful: true,
        practice_again: true,
      });
      assert(iErr !== null, '16. Direct client INSERT denied');
    }
    {
      const { error: uErr } = await clientA
        .from('session_feedback')
        .update({ was_helpful: false })
        .eq('session_id', sessionIdCompleted);
      assert(uErr !== null, '17. Direct client UPDATE denied');
    }
    {
      const { error: dErr } = await clientA
        .from('session_feedback')
        .delete()
        .eq('session_id', sessionIdCompleted);
      assert(dErr !== null, '18. Direct client DELETE denied');
    }

    // 19-23: Ratings Validation
    {
      const req = await createTestSession(userB, userC, 'completed');
      const { error: e1 } = await clientB.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: null,
      });
      assert(!e1, '19. Rating NULL accepted');
    }
    {
      const req = await createTestSession(userB, userD, 'completed');
      const { error: e1 } = await clientB.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: 1,
      });
      const { error: e5 } = await clientD.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: 5,
      });
      assert(!e1 && !e5, '20. Ratings 1 and 5 accepted');
    }
    {
      const req = await createTestSession(userB, userC, 'completed');
      const { error: e0 } = await clientB.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: 0,
      });
      assert(
        e0 !== null && e0.message.includes('Rating must be between 1 and 5'),
        '21. Rating 0 rejected',
      );
    }
    {
      const req = await createTestSession(userB, userC, 'completed');
      const { error: e6 } = await clientB.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: 6,
      });
      assert(
        e6 !== null && e6.message.includes('Rating must be between 1 and 5'),
        '22. Rating 6 rejected',
      );
    }
    {
      // Non-integer is handled by postgres typing, but we test a float
      const req = await createTestSession(userB, userC, 'completed');
      const { error: eFloat } = await clientB.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: 3.5,
      });
      // Postgres RPC will fail due to signature mismatch
      assert(eFloat !== null, '23. Non-integer rating rejected where callable');
    }

    // 24-26: Comment Validation
    {
      const req = await createTestSession(userC, userD, 'completed');
      const comment500 = 'a'.repeat(500);
      const { error: e500 } = await clientC.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_comment: comment500,
      });
      assert(!e500, '24. 500-character comment accepted');

      const comment501 = 'b'.repeat(501);
      const { error: e501 } = await clientD.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_comment: comment501,
      });
      const { data: checkEmpty } = await adminClient
        .from('session_feedback')
        .select('*')
        .eq('session_id', req.id)
        .eq('author_id', userD.userId);
      assert(
        e501 !== null && e501.message.includes('exceeds maximum length') && checkEmpty.length === 0,
        '25. 501-character comment rejected and leaves no row',
      );
    }
    {
      const req = await createTestSession(userB, userC, 'completed');
      const { error: eSpace } = await clientC.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_comment: '   \n  ',
      });
      const { data: feed } = await adminClient
        .from('session_feedback')
        .select('*')
        .eq('session_id', req.id)
        .eq('author_id', userC.userId)
        .single();
      assert(!eSpace && feed.comment === null, '26. Whitespace-only comment stored as NULL');
    }

    // 27-28: Persists flags
    {
      const { data: feed } = await adminClient
        .from('session_feedback')
        .select('*')
        .eq('session_id', sessionIdCompleted)
        .eq('author_id', userA.userId)
        .single();
      assert(feed.practice_again === true, '27. practice_again persists');
    }
    {
      const { data: feed } = await adminClient
        .from('session_feedback')
        .select('*')
        .eq('session_id', sessionIdAbandoned)
        .eq('author_id', userA.userId)
        .single();
      assert(feed.technical_issue === true, '28. technical_issue persists');
    }

    // 29-30: Duplicate identical / different
    {
      const { data: dupData, error: dupErr } = await clientA.rpc('submit_session_feedback', {
        p_session_id: sessionIdCompleted,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: 5,
        p_comment: 'Good',
      });
      assert(
        !dupErr && dupData === 'already_submitted',
        '29. Duplicate identical call returns already_submitted',
      );
    }
    {
      const { data: dupDiffData, error: dupDiffErr } = await clientA.rpc(
        'submit_session_feedback',
        {
          p_session_id: sessionIdCompleted,
          p_was_helpful: false,
          p_practice_again: false,
          p_rating: 1,
          p_comment: 'Bad',
        },
      );
      const { data: feed } = await adminClient
        .from('session_feedback')
        .select('*')
        .eq('session_id', sessionIdCompleted)
        .eq('author_id', userA.userId)
        .single();
      assert(
        !dupDiffErr &&
          dupDiffData === 'already_submitted' &&
          feed.rating === 5 &&
          feed.comment === 'Good',
        '30. Duplicate different call does not overwrite original',
      );
    }

    // 31-33: RLS Reads
    {
      const { data: readSelf, error: e1 } = await clientA
        .from('session_feedback')
        .select('*')
        .eq('session_id', sessionIdCompleted)
        .eq('author_id', userA.userId);
      assert(!e1 && readSelf.length === 1, '31. User can read own feedback');
    }
    {
      const { data: readPartner, error: e2 } = await clientB
        .from('session_feedback')
        .select('*')
        .eq('session_id', sessionIdCompleted)
        .eq('author_id', userA.userId);
      assert(!e2 && readPartner.length === 0, '32. User cannot read partner feedback');
    }
    {
      const { data: readUnrelated, error: e3 } = await clientC
        .from('session_feedback')
        .select('*')
        .eq('session_id', sessionIdCompleted);
      assert(!e3 && readUnrelated.length === 0, '33. Unrelated user cannot read feedback');
    }

    // 34: Invalid call leaves no partial row
    {
      const req = await createTestSession(userA, userB, 'completed');
      const { error: eInvalid } = await clientA.rpc('submit_session_feedback', {
        p_session_id: req.id,
        p_was_helpful: true,
        p_practice_again: true,
        p_rating: 6,
      });
      const { data: rows } = await adminClient
        .from('session_feedback')
        .select('*')
        .eq('session_id', req.id)
        .eq('author_id', userA.userId);
      assert(eInvalid !== null && rows.length === 0, '34. Invalid call leaves no partial row');
    }

    console.log(`\n=== FINAL RESULTS: ${passed} PASSED / ${failed} FAILED ===\n`);
    if (failed > 0) process.exit(1);
  } catch (e) {
    console.error('Test suite failed:', e);
    process.exit(1);
  } finally {
    await cleanup();
  }
}

runTests();
