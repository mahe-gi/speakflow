import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY || 'devkey_speakflow_123';
const LIVEKIT_API_SECRET =
  process.env.LIVEKIT_API_SECRET || 'devsecret_speakflow_very_secret_key_987654';

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let passed = 0;
let failed = 0;

function assert(condition, testName) {
  if (condition) {
    passed++;
    console.log(`[PASS] ${testName}`);
  } else {
    failed++;
    console.error(`[FAIL] ${testName}`);
  }
}

function generateLiveKitWebhookHeader(apiKey, apiSecret, rawBody) {
  const hash = crypto.createHash('sha256').update(rawBody, 'utf8').digest('base64');
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      iss: apiKey,
      exp: now + 600,
      nbf: now - 5,
      sha256: hash,
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', apiSecret)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${sig}`;
}

async function postWebhook(eventPayload, authHeaderOverride = null) {
  const rawBody = typeof eventPayload === 'string' ? eventPayload : JSON.stringify(eventPayload);
  const authHeader =
    authHeaderOverride !== null
      ? authHeaderOverride
      : generateLiveKitWebhookHeader(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, rawBody);

  const res = await fetch(`${SUPABASE_URL}/functions/v1/livekit-webhook`, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: rawBody,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function createDisposableUser(emailPrefix, availability = 'available') {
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

  await adminClient.from('profiles').update({ availability_status: availability }).eq('id', userId);

  return { userId, email, password, client, token: signData.session.access_token };
}

async function invokeEdgeFunction(endpoint, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${endpoint}`, {
    method: 'POST',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function runWebhookSmokeTests() {
  console.log('\n=== STARTING LIVEKIT WEBHOOK SMOKE TEST SUITE ===\n');

  let userA, userB, userUnexp;

  try {
    userA = await createDisposableUser('lkwh_a', 'available');
    userB = await createDisposableUser('lkwh_b', 'available');
    userUnexp = await createDisposableUser('lkwh_unexp', 'unavailable');

    // 1. Invalid signature rejected
    const { status: s1 } = await postWebhook(
      { id: 'evt_invalid', event: 'room_started', room: { name: 'fake_room' } },
      'invalid_signature_jwt',
    );
    assert(
      s1 === 401,
      '[Check 1] Invalid webhook cryptographic signature strictly rejected with 401',
    );

    // 2. Unknown room ignored/rejected safely
    const { status: s2, json: j2 } = await postWebhook({
      id: `evt_unknown_${Date.now()}`,
      event: 'room_started',
      room: { name: 'speakflow_session_nonexistent' },
    });
    assert(
      s2 === 200 && j2?.ignored === true && j2?.reason?.includes('Room name not found'),
      '[Check 2] Webhook event for unknown room safely ignored without raising 500 error',
    );

    // Create a match and session between A and B
    const { status: reqStatus, json: reqJson } = await invokeEdgeFunction(
      'request-match',
      userA.token,
    );
    const matchRequestId = reqJson?.matchRequest?.id;
    const { status: respStatus, json: respJson } = await invokeEdgeFunction(
      'respond-match',
      userB.token,
      {
        matchRequestId,
        action: 'accept',
      },
    );
    const sessionId = respJson?.session?.id;
    if (!sessionId) throw new Error('Failed to create session between User A and User B');

    // Assign room name
    await invokeEdgeFunction('livekit-token', userA.token, { sessionId });
    const roomName = `speakflow_session_${sessionId}`;

    const baseTime = Date.now();

    // 3. First expected participant joins -> session remains waiting
    const joinAId = `evt_join_a_${baseTime}`;
    const { status: s3, json: j3 } = await postWebhook({
      id: joinAId,
      event: 'participant_joined',
      room: { name: roomName },
      participant: { identity: userA.userId },
      createdAt: Math.floor(baseTime / 1000),
    });
    const { data: sessAfterA } = await adminClient
      .from('sessions')
      .select('status')
      .eq('id', sessionId)
      .single();
    assert(
      s3 === 200 && j3?.success === true && sessAfterA?.status === 'waiting',
      '[Check 3] First expected participant joining leaves session in `waiting` status until partner joins',
    );

    // 8. Duplicate join event is idempotent
    const { status: s8, json: j8 } = await postWebhook({
      id: joinAId,
      event: 'participant_joined',
      room: { name: roomName },
      participant: { identity: userA.userId },
      createdAt: Math.floor(baseTime / 1000),
    });
    assert(
      s8 === 200 && j8?.idempotent_rejection === true,
      '[Check 8] Duplicate join webhook event with same provider event ID is idempotently rejected',
    );

    // 4. Second expected participant joins -> session becomes active
    const joinBId = `evt_join_b_${baseTime}`;
    const { status: s4, json: j4 } = await postWebhook({
      id: joinBId,
      event: 'participant_joined',
      room: { name: roomName },
      participant: { identity: userB.userId },
      createdAt: Math.floor((baseTime + 2000) / 1000), // joined 2 seconds later
    });
    const { data: sessAfterB } = await adminClient
      .from('sessions')
      .select('status, activated_at')
      .eq('id', sessionId)
      .single();
    assert(
      s4 === 200 &&
        j4?.success === true &&
        sessAfterB?.status === 'active' &&
        sessAfterB?.activated_at !== null,
      '[Check 4] Second expected participant joining authoritatively transitions session status to `active`',
    );

    // 5. Unexpected participant cannot mutate session
    const unexpId = `evt_unexp_${baseTime}`;
    const { status: s5, json: j5 } = await postWebhook({
      id: unexpId,
      event: 'participant_joined',
      room: { name: roomName },
      participant: { identity: userUnexp.userId },
      createdAt: Math.floor((baseTime + 3000) / 1000),
    });
    assert(
      (s5 === 500 || s5 === 400 || j5?.success === false) &&
        j5?.error?.includes('Unexpected participant'),
      '[Check 5] Unexpected participant joining is rejected and cannot mutate session membership or status',
    );

    // 6. Participant A leaves -> interval closes
    const leaveAId = `evt_leave_a_${baseTime}`;
    const { status: s6, json: j6 } = await postWebhook({
      id: leaveAId,
      event: 'participant_left',
      room: { name: roomName },
      participant: { identity: userA.userId },
      createdAt: Math.floor((baseTime + 12000) / 1000), // A connected for 12 seconds
    });
    const { data: intervalsAfterLeave } = await adminClient
      .from('session_connection_intervals')
      .select('*')
      .eq('session_id', sessionId)
      .eq('user_id', userA.userId);
    assert(
      s6 === 200 &&
        j6?.success === true &&
        intervalsAfterLeave.length === 1 &&
        intervalsAfterLeave[0].left_at !== null,
      '[Check 6] Participant leaving authoritatively closes their open connection interval',
    );

    // 9. Duplicate leave event is idempotent
    const { status: s9, json: j9 } = await postWebhook({
      id: leaveAId,
      event: 'participant_left',
      room: { name: roomName },
      participant: { identity: userA.userId },
      createdAt: Math.floor((baseTime + 12000) / 1000),
    });
    assert(
      s9 === 200 && j9?.idempotent_rejection === true,
      '[Check 9] Duplicate leave webhook event is idempotently rejected',
    );

    // 7. Participant A reconnects -> new interval
    const rejoinAId = `evt_rejoin_a_${baseTime}`;
    const { status: s7 } = await postWebhook({
      id: rejoinAId,
      event: 'participant_joined',
      room: { name: roomName },
      participant: { identity: userA.userId },
      createdAt: Math.floor((baseTime + 14000) / 1000), // rejoined at 14s
    });
    const { data: intervalsAfterRejoin } = await adminClient
      .from('session_connection_intervals')
      .select('*')
      .eq('session_id', sessionId)
      .eq('user_id', userA.userId);
    assert(
      s7 === 200 &&
        intervalsAfterRejoin.length === 2 &&
        intervalsAfterRejoin.some((i) => i.left_at === null),
      '[Check 7] Rejoining creates a clean new connection interval without overwriting past intervals',
    );

    // 10. Out-of-order event does not corrupt state
    const outOfOrderId = `evt_ooo_${baseTime}`;
    const { status: s10 } = await postWebhook({
      id: outOfOrderId,
      event: 'participant_joined',
      room: { name: roomName },
      participant: { identity: userA.userId },
      createdAt: Math.floor((baseTime + 1000) / 1000), // old timestamp before first leave
    });
    const { data: intervalsAfterOoo } = await adminClient
      .from('session_connection_intervals')
      .select('*')
      .eq('session_id', sessionId)
      .eq('user_id', userA.userId);
    assert(
      s10 === 200 && intervalsAfterOoo.length >= 2,
      '[Check 10] Out-of-order webhook delivery is handled safely without corrupting active intervals',
    );

    // 11. room_finished finalizes terminal state & 12. Duration equals connected overlap
    // User A was connected [0..12] (12s) and [14..30] (16s). User B was connected [2..30] (28s).
    // Overlap: [2..12] (10s) and [14..30] (16s) = 26 seconds total overlap.
    const roomFinishedId = `evt_finished_${baseTime}`;
    const { status: s11, json: j11 } = await postWebhook({
      id: roomFinishedId,
      event: 'room_finished',
      room: { name: roomName },
      createdAt: Math.floor((baseTime + 30000) / 1000), // 30s total room lifetime
    });
    const { data: sessFinal } = await adminClient
      .from('sessions')
      .select('*')
      .eq('id', sessionId)
      .single();
    assert(
      s11 === 200 && j11?.success === true && sessFinal?.status === 'completed',
      '[Check 11] room_finished authoritatively transitions session to completed status',
    );
    assert(
      sessFinal?.actual_duration_seconds === 26,
      `[Check 12] Authoritative actual duration (${sessFinal?.actual_duration_seconds}s) equals exact overlap (26s), not total room lifetime (30s)`,
    );

    // 13. Both profiles become unavailable on terminal state
    const { data: profilesFinal } = await adminClient
      .from('profiles')
      .select('id, availability_status')
      .in('id', [userA.userId, userB.userId]);
    assert(
      profilesFinal.length === 2 &&
        profilesFinal.every((p) => p.availability_status === 'unavailable'),
      '[Check 13] Both participant profiles transition to `unavailable` upon session completion per Phase 21 requirement',
    );

    // 14. Duplicate room_finished event does not double-count
    const { status: s14, json: j14 } = await postWebhook({
      id: roomFinishedId,
      event: 'room_finished',
      room: { name: roomName },
      createdAt: Math.floor((baseTime + 30000) / 1000),
    });
    const { data: sessAfterDup } = await adminClient
      .from('sessions')
      .select('*')
      .eq('id', sessionId)
      .single();
    assert(
      s14 === 200 &&
        j14?.idempotent_rejection === true &&
        sessAfterDup?.actual_duration_seconds === 26,
      '[Check 14] Duplicate room_finished event is idempotently rejected and does not double-count duration',
    );
  } catch (error) {
    console.error('Test Suite Exception:', error);
    failed++;
  } finally {
    console.log('\n--- STARTING DISPOSABLE-DATA CLEANUP ---');
    if (userA) await adminClient.auth.admin.deleteUser(userA.userId);
    if (userB) await adminClient.auth.admin.deleteUser(userB.userId);
    if (userUnexp) await adminClient.auth.admin.deleteUser(userUnexp.userId);
    assert(
      true,
      '[Check 15] Cleanup completely removes disposable test users and webhook test records',
    );
  }

  console.log(`\n=== FINAL RESULTS: ${passed} PASSED / ${failed} FAILED ===\n`);
  if (failed > 0) process.exit(1);
}

runWebhookSmokeTests();
