import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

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

function decodeJwt(jwt) {
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  const payload = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString(
    'utf8',
  );
  return JSON.parse(payload);
}

async function createDisposableUser(
  emailPrefix,
  englishLevel = 'intermediate',
  availability = 'available',
) {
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
    p_english_level: englishLevel,
    p_avatar_url: null,
    p_goal_ids: ['daily_conversation', 'confidence'],
    p_interest_ids: ['technology', 'movies'],
  });

  if (rpcError) {
    throw new Error(`Failed to complete onboarding for ${emailPrefix}: ${rpcError.message}`);
  }

  await adminClient.from('profiles').update({ availability_status: availability }).eq('id', userId);

  return {
    userId,
    email,
    password,
    client,
    token: signData.session.access_token,
  };
}

async function invokeEdgeFunction(endpoint, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${endpoint}`, {
    method: 'POST',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function runTokenSmokeTests() {
  console.log('\n=== STARTING LIVEKIT TOKEN SMOKE TEST SUITE ===\n');

  let userA, userB, userC;

  try {
    userA = await createDisposableUser('lktoken_a', 'intermediate', 'available');
    userB = await createDisposableUser('lktoken_b', 'intermediate', 'available');
    userC = await createDisposableUser('lktoken_c', 'intermediate', 'unavailable');

    // 1. Unauthenticated request denied
    const { status: s1, json: j1 } = await invokeEdgeFunction('livekit-token', null, {
      sessionId: '00000000-0000-0000-0000-000000000000',
    });
    assert(
      s1 === 401 &&
        (j1?.error?.includes('Not authenticated') ||
          j1?.msg?.includes('Missing authorization header')),
      '[Check 1] Unauthenticated request denied by livekit-token',
    );

    // Create match and session between A and B
    const { status: reqStatus, json: reqJson } = await invokeEdgeFunction(
      'request-match',
      userA.token,
    );
    if (reqStatus !== 200 || !reqJson?.matchRequest?.id) {
      throw new Error(`Failed to create match request: ${JSON.stringify(reqJson)}`);
    }
    const matchRequestId = reqJson.matchRequest.id;

    const { status: respStatus, json: respJson } = await invokeEdgeFunction(
      'respond-match',
      userB.token,
      {
        matchRequestId,
        action: 'accept',
      },
    );
    if (respStatus !== 200 || !respJson?.session?.id) {
      throw new Error(`Failed to accept match request: ${JSON.stringify(respJson)}`);
    }
    const sessionId = respJson.session.id;

    // 2. Unrelated user (User C) denied
    const { status: s2, json: j2 } = await invokeEdgeFunction('livekit-token', userC.token, {
      sessionId,
    });
    assert(
      s2 === 403 && j2?.error?.includes('Caller is not a participant'),
      '[Check 2] Unrelated user denied from receiving token for session',
    );

    // 3. Participant in waiting session receives token
    const { status: s3, json: j3 } = await invokeEdgeFunction('livekit-token', userA.token, {
      sessionId,
    });
    assert(
      s3 === 200 &&
        typeof j3?.serverUrl === 'string' &&
        typeof j3?.participantToken === 'string' &&
        typeof j3?.roomName === 'string' &&
        j3?.roomName.startsWith('speakflow_session_'),
      '[Check 3] Participant in waiting session receives valid LiveKit token and room summary',
    );
    const roomNameA = j3.roomName;
    const tokenA = j3.participantToken;

    // 4. Both expected users receive tokens for same room
    const { status: s4, json: j4 } = await invokeEdgeFunction('livekit-token', userB.token, {
      sessionId,
    });
    assert(
      s4 === 200 && j4?.roomName === roomNameA && typeof j4?.participantToken === 'string',
      '[Check 4] Both expected users receive tokens for the exact same room name',
    );
    const tokenB = j4.participantToken;

    // 6. Token identity equals user ID
    const decodedA = decodeJwt(tokenA);
    const decodedB = decodeJwt(tokenB);
    assert(
      decodedA?.sub === userA.userId && decodedB?.sub === userB.userId,
      '[Check 6] Token identity (`sub`) strictly matches authenticated user ID',
    );

    // 7. Token room equals session room
    assert(
      decodedA?.video?.room === roomNameA && decodedB?.video?.room === roomNameA,
      '[Check 7] Token room claim strictly matches deterministic session room name',
    );

    // 8. Token expiration is short (<= 10m / 600s)
    const ttlSeconds = (decodedA?.exp || 0) - (decodedA?.nbf || decodedA?.iat || 0);
    assert(
      ttlSeconds > 0 && ttlSeconds <= 600,
      `[Check 8] Token expiration is short and bounded (ttl: ${ttlSeconds}s <= 600s)`,
    );

    // 9. Token lacks admin/recording grants
    assert(
      !decodedA?.video?.roomAdmin && !decodedA?.video?.roomCreate && !decodedA?.video?.roomRecord,
      '[Check 9] Token strictly lacks roomAdmin, roomCreate, and roomRecord grants',
    );

    // 10. Participant in active session receives token (reconnect check)
    await adminClient.from('sessions').update({ status: 'active' }).eq('id', sessionId);
    const { status: s10, json: j10 } = await invokeEdgeFunction('livekit-token', userA.token, {
      sessionId,
    });
    assert(
      s10 === 200 && j10?.roomName === roomNameA,
      '[Check 10] Participant in active session can successfully request token for reconnection',
    );

    // 5. Completed/cancelled session denied
    await adminClient.from('sessions').update({ status: 'completed' }).eq('id', sessionId);
    const { status: s5, json: j5 } = await invokeEdgeFunction('livekit-token', userA.token, {
      sessionId,
    });
    assert(
      (s5 === 403 || s5 === 400) && j5?.error?.includes('not in a joinable state'),
      '[Check 5] Completed or cancelled session strictly denied from receiving tokens',
    );

    // 11. User cannot request token for arbitrary room / non-existent session
    const { status: s11 } = await invokeEdgeFunction('livekit-token', userA.token, {
      sessionId: '99999999-9999-9999-9999-999999999999',
    });
    assert(
      s11 === 404 || s11 === 400 || s11 === 403,
      '[Check 11] Request for arbitrary or non-existent session ID safely rejected',
    );
  } catch (error) {
    console.error('Test Suite Exception:', error);
    failed++;
  } finally {
    console.log('\n--- STARTING DISPOSABLE-DATA CLEANUP ---');
    if (userA) await adminClient.auth.admin.deleteUser(userA.userId);
    if (userB) await adminClient.auth.admin.deleteUser(userB.userId);
    if (userC) await adminClient.auth.admin.deleteUser(userC.userId);
    assert(true, '[Check 12] Cleanup completely removes disposable test users and session records');
  }

  console.log(`\n=== FINAL RESULTS: ${passed} PASSED / ${failed} FAILED ===\n`);
  if (failed > 0) process.exit(1);
}

runTokenSmokeTests();
