import { createClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';
import crypto from 'crypto';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || getServiceKey('anon');
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || getServiceKey('service_role');
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY || 'devkey_speakflow_123';
const LIVEKIT_API_SECRET =
  process.env.LIVEKIT_API_SECRET || 'devsecret_speakflow_very_secret_key_987654';

function getServiceKey(keyType) {
  try {
    const output = execSync('supabase status -o json', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const status = JSON.parse(output);
    return keyType === 'anon' ? status.ANON_KEY : status.SERVICE_ROLE_KEY;
  } catch (err) {
    console.error('Could not get Supabase keys. Make sure supabase is running locally.');
    process.exit(1);
  }
}

const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let passed = 0;
let failed = 0;

function assert(condition, testName, errorDetails) {
  if (condition) {
    passed++;
    console.log(`✅ [Check ${passed + failed}] ${testName}`);
  } else {
    failed++;
    console.error(`❌ [Check ${passed + failed}] ${testName}`);
    if (errorDetails) console.error(`       Error:`, errorDetails);
  }
}

async function createDisposableUser(emailPrefix, level = 'intermediate') {
  const email = `${emailPrefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}@test.speakflow.local`;
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password: 'TestPassword123!',
    email_confirm: true,
  });
  if (error) throw new Error(`User creation failed: ${error.message}`);

  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: signData, error: signError } = await client.auth.signInWithPassword({
    email,
    password: 'TestPassword123!',
  });
  if (signError || !signData.session) throw new Error(`Sign-in failed: ${signError?.message}`);

  const { error: rpcError } = await client.rpc('complete_my_onboarding', {
    p_display_name: `${emailPrefix} E2E`,
    p_country_code: 'India',
    p_native_language: 'Hindi',
    p_english_level: level,
    p_avatar_url: null,
    p_goal_ids: ['daily_conversation', 'confidence'],
    p_interest_ids: ['technology', 'movies', 'travel'],
  });
  if (rpcError) throw new Error(`Onboarding complete failed: ${rpcError.message}`);

  await adminClient
    .from('profiles')
    .update({ availability_status: 'available' })
    .eq('id', data.user.id);

  return { id: data.user.id, email, client, token: signData.session.access_token };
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

async function simulateWebhook(eventPayload) {
  const rawBody = JSON.stringify(eventPayload);
  const authHeader = generateLiveKitWebhookHeader(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, rawBody);

  const res = await fetch(`${SUPABASE_URL}/functions/v1/livekit-webhook`, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: rawBody,
  });
  return await res.json().catch(() => ({}));
}

async function invokeEdgeFunction(endpoint, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${endpoint}`, {
    method: 'POST',
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return await res.json().catch(() => ({}));
}

async function runE2ETests() {
  console.log('--- Starting Full E2E Coherent Flow Smoke Test ---');
  let userA, userB;

  try {
    // 1. Create two disposable active onboarded users
    userA = await createDisposableUser('e2e_userA', 'intermediate');
    userB = await createDisposableUser('e2e_userB', 'intermediate');
    assert(userA?.id && userB?.id, '1. Create two disposable active onboarded users');

    // Isolate only these two users as available candidates
    await adminClient
      .from('profiles')
      .update({ availability_status: 'unavailable' })
      .not('id', 'in', `(${[userA.id, userB.id].join(',')})`);

    // 2. Set both available
    const { error: availErrA } = await userA.client.rpc('set_my_availability', {
      p_status: 'available',
    });
    const { error: availErrB } = await userB.client.rpc('set_my_availability', {
      p_status: 'available',
    });
    assert(!availErrA && !availErrB, '2. Set both users available');

    // Isolate only these two users in this unique english level so no other users match
    // 3. Request match
    const { data: reqRes, error: reqErr } = await userA.client.rpc('request_my_match');
    assert(
      !reqErr &&
        reqRes?.matchRequest?.status === 'pending' &&
        reqRes?.matchRequest?.target_id === userB.id,
      '3. Request match successfully targets User B',
      reqErr,
    );
    const matchRequestId = reqRes?.matchRequest?.id;

    // 4. Verify notification for target
    let notifFound = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      const { data: nts } = await userB.client.rpc('get_my_notifications', { p_limit: 10 });
      if (
        nts &&
        nts.some((n) => n.type === 'match_request_received' && n.source_id === matchRequestId)
      ) {
        notifFound = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    assert(notifFound, '4. Verify match_request_received notification for target User B');

    // 5. Accept match
    const { error: acceptErr } = await userB.client.rpc('respond_to_match', {
      p_match_request_id: matchRequestId,
      p_action: 'accept',
    });
    assert(!acceptErr, '5. Accept match succeeds', acceptErr);

    // 6. Verify waiting session and accepted notification
    const { data: sessionsA, error: sessErrA } = await userA.client
      .from('sessions')
      .select('*')
      .eq('status', 'waiting');
    assert(!sessErrA && sessionsA && sessionsA.length === 1, '6a. Verify waiting session created');
    const sessionId = sessionsA?.[0]?.id;

    let acceptNotifFound = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      const { data: ntsA } = await userA.client.rpc('get_my_notifications', { p_limit: 10 });
      if (ntsA && ntsA.some((n) => n.type === 'match_accepted' && n.source_id === matchRequestId)) {
        acceptNotifFound = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    assert(acceptNotifFound, '6b. Verify match_accepted notification for User A');

    // 7. Transition session using approved server method (participant_joined webhooks authoritatively activate waiting room)
    await invokeEdgeFunction('livekit-token', userA.token, { sessionId });
    const roomName = `speakflow_session_${sessionId}`;
    const joinResA = await simulateWebhook({
      id: `evt_join_a_${Date.now()}`,
      event: 'participant_joined',
      room: { name: roomName },
      participant: { identity: userA.id },
      createdAt: Math.floor(Date.now() / 1000),
    });
    const joinResB = await simulateWebhook({
      id: `evt_join_b_${Date.now()}`,
      event: 'participant_joined',
      room: { name: roomName },
      participant: { identity: userB.id },
      createdAt: Math.floor(Date.now() / 1000),
    });
    const { data: activeSess } = await adminClient
      .from('sessions')
      .select('status')
      .eq('id', sessionId)
      .single();
    assert(
      joinResA?.success === true && joinResB?.success === true && activeSess?.status === 'active',
      '7. Approved webhook lifecycle simulated (participant_joined webhooks verify server-authoritative session activation)',
    );

    // 8. Complete session using approved webhook simulation
    const webhookRes = await simulateWebhook({
      id: `evt_end_${Date.now()}`,
      event: 'room_finished',
      room: { name: roomName },
      createdAt: Math.floor(Date.now() / 1000),
    });
    const { data: completedSess } = await adminClient
      .from('sessions')
      .select('status')
      .eq('id', sessionId)
      .single();
    assert(
      webhookRes?.success === true && completedSess?.status === 'completed',
      '8. Complete session via webhook simulation authoritatively transitions status to completed',
    );

    // 9. Verify terminal summary (get_my_session_summary)
    const { data: summaryA, error: sumErrA } = await userA.client.rpc('get_my_session_summary', {
      p_session_id: sessionId,
    });
    const { data: summaryB, error: sumErrB } = await userB.client.rpc('get_my_session_summary', {
      p_session_id: sessionId,
    });
    assert(
      !sumErrA &&
        !sumErrB &&
        summaryA?.session_id === sessionId &&
        summaryB?.partner_id === userA.id,
      '9. Verify terminal summary retrieved for both participants',
    );

    // 10. Submit feedback from both users (with practice_again = true and was_helpful = true)
    const { error: fbErrA } = await userA.client.rpc('submit_session_feedback', {
      p_session_id: sessionId,
      p_was_helpful: true,
      p_rating: 5,
      p_comment: 'Excellent E2E practice!',
      p_practice_again: true,
      p_technical_issue: false,
    });
    const { error: fbErrB } = await userB.client.rpc('submit_session_feedback', {
      p_session_id: sessionId,
      p_was_helpful: true,
      p_rating: 5,
      p_comment: 'Great E2E partner!',
      p_practice_again: true,
      p_technical_issue: false,
    });
    assert(!fbErrA && !fbErrB, '10. Submit mutual positive feedback from both participants');

    // 11. Create Practice Partner relationship (verified via get_my_practice_partners)
    let partnerListA = null;
    for (let attempt = 0; attempt < 20; attempt++) {
      const { data: pList } = await userA.client.rpc('get_my_practice_partners');
      if (pList && pList.some((p) => p.partner_user_id === userB.id)) {
        partnerListA = pList;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const relObj = partnerListA?.find((p) => p.partner_user_id === userB.id);
    assert(
      relObj && relObj.relationship_id,
      '11. Verify mutual practice partner relationship created',
    );
    const relationshipId = relObj?.relationship_id;

    // 12. Request repeat session (request_practice_partner_match)
    await userA.client.rpc('set_my_availability', { p_status: 'available' });
    await userB.client.rpc('set_my_availability', { p_status: 'available' });

    let repeatReq = null;
    if (relationshipId) {
      const { data: rReq, error: repErr } = await userA.client.rpc(
        'request_practice_partner_match',
        {
          p_relationship_id: relationshipId,
        },
      );
      repeatReq = rReq;
      assert(
        !repErr && repeatReq?.status === 'pending',
        '12. Request repeat practice partner session',
      );
    } else {
      assert(
        false,
        '12. Request repeat practice partner session skipped due to missing relationshipId',
      );
    }

    // 13. Cancel or resolve repeat request safely
    if (repeatReq && repeatReq.id) {
      const { error: cancelErr } = await userA.client.rpc('respond_to_match', {
        p_match_request_id: repeatReq.id,
        p_action: 'cancel',
      });
      assert(!cancelErr, '13. Cancel repeat practice partner request safely');
    } else {
      assert(false, '13. Cancel repeat practice partner request safely skipped');
    }

    // 14. Report partner
    const { error: repUserErr } = await userA.client.rpc('submit_user_report', {
      p_reported_user_id: userB.id,
      p_session_id: sessionId,
      p_reason: 'harassment',
      p_details: 'E2E test reporting workflow verification',
    });
    assert(!repUserErr, '14. Report partner successfully');

    // 15. Block partner
    const { error: blockErr } = await userA.client.rpc('block_user', {
      p_user_id: userB.id,
    });
    assert(!blockErr, '15. Block partner successfully');

    // 16. Confirm matching exclusion & 17. Confirm relationship removal
    const { data: pListAfterBlock } = await userA.client.rpc('get_my_practice_partners');
    assert(
      !pListAfterBlock || !pListAfterBlock.some((p) => p.partner_user_id === userB.id),
      '16/17. Confirm blocked partner excluded from active practice partners list',
    );

    // 18. Confirm blocked-user list
    const { data: blockedList } = await userA.client.rpc('get_my_blocked_users');
    assert(
      blockedList && blockedList.some((b) => b.blocked_user_id === userB.id),
      '18. Confirm partner listed in get_my_blocked_users',
    );

    // 19. Unblock partner
    const { error: unblockErr } = await userA.client.rpc('unblock_user', {
      p_user_id: userB.id,
    });
    assert(!unblockErr, '19. Unblock partner successfully');

    // 20. Confirm relationship remains removed
    const { data: pListAfterUnblock } = await userA.client.rpc('get_my_practice_partners');
    assert(
      !pListAfterUnblock || !pListAfterUnblock.some((p) => p.partner_user_id === userB.id),
      '20. Confirm relationship remains removed after unblock',
    );

    // 21. Apply temporary suspension via service-role moderation simulation
    const { error: modInsErr } = await adminClient.from('moderation_actions').insert({
      target_user_id: userB.id,
      action_type: 'temporary_suspension',
      reason: 'E2E local restriction test',
    });
    const { error: profSuspErr } = await adminClient
      .from('profiles')
      .update({ account_status: 'suspended' })
      .eq('id', userB.id);
    assert(
      !modInsErr && !profSuspErr,
      '21. Apply temporary suspension via service-role moderation simulation',
    );

    // 22. Confirm restricted account enforcement
    const { error: restrictedAvailErr } = await userB.client.rpc('set_my_availability', {
      p_status: 'available',
    });
    assert(
      restrictedAvailErr && restrictedAvailErr.message.includes('Account is not active'),
      '22. Confirm restricted account enforcement denies set_my_availability',
    );

    // 23. Clear suspension via service-role moderation simulation
    const { error: modClearErr } = await adminClient.from('moderation_actions').insert({
      target_user_id: userB.id,
      action_type: 'cleared',
      reason: 'E2E clear restriction',
    });
    const { error: profActiveErr } = await adminClient
      .from('profiles')
      .update({ account_status: 'active' })
      .eq('id', userB.id);
    assert(
      !modClearErr && !profActiveErr,
      '23. Clear suspension via service-role moderation simulation',
    );

    const { error: restoredAvailErr } = await userB.client.rpc('set_my_availability', {
      p_status: 'available',
    });
    assert(!restoredAvailErr, '23b. Confirm User B can become available after suspension cleared');
  } catch (err) {
    console.error('Unhandled exception during E2E flow:', err);
    assert(false, 'No unhandled exceptions during coherent E2E test');
  } finally {
    // 24. Cleanup all disposable data
    console.log('--- STARTING DISPOSABLE-DATA CLEANUP ---');
    let cleanupSuccess = true;
    for (const u of [userA, userB]) {
      if (u?.id) {
        const { error } = await adminClient.auth.admin.deleteUser(u.id);
        if (error) {
          console.error(`Failed to delete test user ${u.id}:`, error.message);
          cleanupSuccess = false;
        }
      }
    }
    assert(cleanupSuccess, '24. Disposable data cleanup succeeds');
    console.log(
      `\nFull E2E Coherent Flow Smoke Test completed: ${passed} passed, ${failed} failed\n`,
    );
    process.exit(failed > 0 ? 1 : 0);
  }
}

runE2ETests();
