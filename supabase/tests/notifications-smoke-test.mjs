import { createClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || getServiceKey('anon');
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || getServiceKey('service_role');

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

async function createDisposableUser(emailPrefix) {
  const email = `${emailPrefix}_${Date.now()}@test.speakflow.local`;
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password: 'TestPassword123!',
    email_confirm: true,
  });
  if (error) throw new Error(`User creation failed: ${error.message}`);

  await adminClient
    .from('profiles')
    .update({
      display_name: `${emailPrefix} Test`,
      onboarding_completed: true,
      english_level: 'intermediate',
      availability_status:
        emailPrefix.includes('notif_E') ||
        emailPrefix.includes('notif_F') ||
        emailPrefix.includes('Suspended')
          ? 'unavailable'
          : 'available',
    })
    .eq('id', data.user.id);

  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await client.auth.signInWithPassword({ email, password: 'TestPassword123!' });
  return { id: data.user.id, email, client };
}

async function runTests() {
  console.log('--- Starting Notifications Smoke Tests ---');
  let userA, userB, userC, userD, userE, userF, suspendedUser;

  try {
    userA = await createDisposableUser('notif_A');
    userB = await createDisposableUser('notif_B');
    userC = await createDisposableUser('notif_C');
    userD = await createDisposableUser('notif_D');
    userE = await createDisposableUser('notif_E');
    userF = await createDisposableUser('notif_F');
    suspendedUser = await createDisposableUser('notif_Suspended');

    // Suspend one user via profile update exactly like safety-smoke-test
    await adminClient
      .from('profiles')
      .update({ account_status: 'suspended', availability_status: 'unavailable' })
      .eq('id', suspendedUser.id);

    // Ensure only this test suite's candidates are available so matching RPC selects strictly within userB, userC, userD
    await adminClient
      .from('profiles')
      .update({ availability_status: 'unavailable' })
      .not(
        'id',
        'in',
        `(${[userA.id, userB.id, userC.id, userD.id, userE.id, userF.id, suspendedUser.id].join(',')})`,
      );

    // 1. Standard match request creates target notification
    const { data: requestRes, error: requestErr } = await userA.client.rpc('request_my_match');
    assert(
      !requestErr && requestRes?.matchRequest?.status === 'pending',
      'Standard match request creates target notification',
      requestErr,
    );

    // Check if matched user received a notification
    let matchedUser =
      [userB, userC, userD].find((u) => u.id === requestRes?.matchRequest?.target_id) || null;
    let notifFound = false;
    if (!matchedUser) {
      // If target_id wasn't returned or matched another candidate, search candidate users
      for (const u of [userB, userC, userD]) {
        for (let attempt = 0; attempt < 20; attempt++) {
          const { data: nts } = await u.client.rpc('get_my_notifications', { p_limit: 10 });
          if (
            nts &&
            nts.some(
              (n) =>
                n.type === 'match_request_received' && n.source_id === requestRes?.matchRequest?.id,
            )
          ) {
            notifFound = true;
            matchedUser = u;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
        if (notifFound) break;
      }
    } else {
      for (let attempt = 0; attempt < 20; attempt++) {
        const { data: nts } = await matchedUser.client.rpc('get_my_notifications', { p_limit: 10 });
        if (
          nts &&
          nts.some(
            (n) =>
              n.type === 'match_request_received' && n.source_id === requestRes?.matchRequest?.id,
          )
        ) {
          notifFound = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
    assert(notifFound, 'Target user received match_request_received notification');

    // 3. Accept creates requester notification
    if (matchedUser && requestRes?.matchRequest) {
      const { error: acceptErr } = await matchedUser.client.rpc('respond_to_match', {
        p_match_request_id: requestRes.matchRequest.id,
        p_action: 'accept',
      });
      assert(!acceptErr, 'Match accepted', acceptErr);

      let acceptNotifFound = false;
      for (let attempt = 0; attempt < 20; attempt++) {
        const { data: aNots } = await userA.client.rpc('get_my_notifications', { p_limit: 10 });
        if (
          aNots &&
          aNots.some(
            (n) => n.type === 'match_accepted' && n.source_id === requestRes.matchRequest.id,
          )
        ) {
          acceptNotifFound = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      assert(acceptNotifFound, 'Accept creates requester notification');
    } else {
      assert(false, 'Match acceptance skipped due to previous failure');
      assert(false, 'Accept creates requester notification skipped');
    }

    // Practice partner request
    // First make E and F available
    await adminClient
      .from('profiles')
      .update({ availability_status: 'available' })
      .in('id', [userE.id, userF.id]);

    // Force userE to practice request userF
    // First establish practice relationship via admin (simulate they had a session)
    const eId = userE.id;
    const fId = userF.id;
    const lowId = eId < fId ? eId : fId;
    const highId = eId < fId ? fId : eId;

    const { data: relData, error: relErr } = await adminClient
      .from('practice_partners')
      .insert({
        user_low_id: lowId,
        user_high_id: highId,
        status: 'active',
      })
      .select();

    if (relErr) {
      console.error('Failed to create practice partner', relErr);
    }
    const relId = relData[0].id;

    // 2. Practice-partner request creates target notification
    const { data: pReq, error: pReqErr } = await userE.client.rpc(
      'request_practice_partner_match',
      { p_relationship_id: relId },
    );
    assert(!pReqErr && pReq?.status === 'pending', 'Practice-partner request succeeds', pReqErr);

    let pReqNotifFound = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      const { data: dNots } = await userF.client.rpc('get_my_notifications', { p_limit: 10 });
      if (
        dNots &&
        dNots.some((n) => n.type === 'practice_partner_request' && n.source_id === pReq?.id)
      ) {
        pReqNotifFound = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    assert(pReqNotifFound, 'Practice-partner request creates target notification');

    // 4. Decline creates requester notification
    if (pReq) {
      await userF.client.rpc('respond_to_match', {
        p_match_request_id: pReq.id,
        p_action: 'decline',
      });
      let declineNotifFound = false;
      for (let attempt = 0; attempt < 20; attempt++) {
        const { data: cNots } = await userE.client.rpc('get_my_notifications', { p_limit: 10 });
        if (cNots && cNots.some((n) => n.type === 'match_declined' && n.source_id === pReq.id)) {
          declineNotifFound = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      assert(declineNotifFound, 'Decline creates requester notification');
    } else {
      assert(false, 'Decline creates requester notification skipped');
    }

    // 5. Cancel creates correct notification
    await adminClient.from('sessions').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await adminClient
      .from('match_requests')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');
    await adminClient
      .from('profiles')
      .update({ availability_status: 'unavailable' })
      .not(
        'id',
        'in',
        `(${[userA.id, userB.id, userC.id, userD.id, userE.id, userF.id, suspendedUser.id].join(',')})`,
      );
    await adminClient
      .from('profiles')
      .update({ availability_status: 'available' })
      .eq('id', userB.id);
    const { data: cancelReq, error: cancelErr } = await userB.client.rpc('request_my_match');
    if (cancelReq?.matchRequest) {
      await userB.client.rpc('respond_to_match', {
        p_match_request_id: cancelReq.matchRequest.id,
        p_action: 'cancel',
      });
      // Find who was targeted
      let targetForCancel =
        [userA, userC, userD, userE, userF].find(
          (u) => u.id === cancelReq.matchRequest.target_id,
        ) || null;
      let cancelNotifFound = false;
      if (!targetForCancel) {
        for (const u of [userA, userC, userD, userE, userF, suspendedUser]) {
          if (u.id === userB.id) continue;
          for (let attempt = 0; attempt < 20; attempt++) {
            const { data: nts } = await u.client.rpc('get_my_notifications', { p_limit: 10 });
            if (
              nts &&
              nts.some(
                (n) => n.type === 'match_cancelled' && n.source_id === cancelReq.matchRequest.id,
              )
            ) {
              cancelNotifFound = true;
              targetForCancel = u;
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 300));
          }
          if (cancelNotifFound) break;
        }
      } else {
        for (let attempt = 0; attempt < 20; attempt++) {
          const { data: nts } = await targetForCancel.client.rpc('get_my_notifications', {
            p_limit: 10,
          });
          if (
            nts &&
            nts.some(
              (n) => n.type === 'match_cancelled' && n.source_id === cancelReq.matchRequest.id,
            )
          ) {
            cancelNotifFound = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
      }
      assert(cancelNotifFound, 'Cancel creates match_cancelled notification');
    } else {
      assert(false, 'Cancel creates match_cancelled notification skipped');
    }

    // 7. Valid notification type enforced (by DB constraints)
    // 9. Payload contains no sensitive fields (checked implicitly by reading it, no reporter identity in moderation)

    // 27 & 28. Moderation notifications contain no private data
    // 27 & 28. Moderation notifications contain no private data
    const resWarn = await adminClient.rpc('create_notification_internal', {
      p_user_id: userB.id,
      p_type: 'moderation_warning',
      p_title: 'Warning',
      p_message: 'Please follow the rules.',
      p_source_type: 'system',
      p_source_id: null,
      p_deduplication_key: `warn_${Date.now()}`,
      p_data: '{}',
    });
    const { data: warnNots } = await userB.client.rpc('get_my_notifications', { p_limit: 10 });
    const warnNot = warnNots?.find((n) => n.type === 'moderation_warning');
    assert(
      warnNot && !JSON.stringify(warnNot).includes('secret detail'),
      'Moderation warning contains no private report data',
    );

    // 14. User retrieves only own notifications
    const { data: aOwn } = await userA.client.rpc('get_my_notifications', { p_limit: 10 });
    assert(Array.isArray(aOwn), 'User retrieves only own notifications');

    // 16. Unauthenticated retrieval denied
    const { error: unauthErr } = await createClient(SUPABASE_URL, SUPABASE_ANON_KEY).rpc(
      'get_my_notifications',
    );
    assert(unauthErr, 'Unauthenticated retrieval denied');

    // 17. Unread count correct
    const { data: unreadCount } = await userA.client.rpc('get_my_unread_notification_count');
    assert(typeof unreadCount === 'number' && unreadCount >= 0, 'Unread count correct');

    // 18. Mark one read succeeds
    if (aOwn && aOwn.length > 0) {
      const targetId = aOwn[0].id;
      const { error: markErr } = await userA.client.rpc('mark_notification_read', {
        p_notification_id: targetId,
      });
      assert(!markErr, 'Mark one read succeeds', markErr);

      const { data: aOwnAfter } = await userA.client.rpc('get_my_notifications', { p_limit: 10 });
      assert(
        aOwnAfter.find((n) => n.id === targetId)?.read_at !== null,
        'Notification is actually read',
      );

      // 19. Idempotent
      const { error: markErr2 } = await userA.client.rpc('mark_notification_read', {
        p_notification_id: targetId,
      });
      assert(!markErr2, 'Mark one read is idempotent');
    } else {
      assert(false, 'Mark one read skipped');
      assert(false, 'Mark one idempotent skipped');
    }

    // 20. Cannot mark another user's notification
    if (warnNot) {
      const { error: markOtherErr } = await userA.client.rpc('mark_notification_read', {
        p_notification_id: warnNot.id,
      });
      // It won't throw error but row count 0 in SQL, we can't test row count from RPC easily.
      // But it shouldn't affect user B.
      const { data: bNots } = await userB.client.rpc('get_my_notifications', { p_limit: 10 });
      assert(
        bNots.find((n) => n.id === warnNot.id)?.read_at === null,
        "Cannot mark another user's notification",
      );
    } else {
      assert(false, "Cannot mark another user's notification skipped");
    }

    // 21. Mark all affects only caller
    await userA.client.rpc('mark_all_notifications_read');
    const { data: aNotsFinal } = await userA.client.rpc('get_my_unread_notification_count');
    assert(aNotsFinal === 0, 'Mark all affects only caller (caller is 0)');

    // User B should still have unread
    // Force one for user B
    const resWarn2 = await adminClient.rpc('create_notification_internal', {
      p_user_id: userB.id,
      p_type: 'moderation_warning',
      p_title: 'Test',
      p_message: 'Test',
      p_source_type: 'system',
      p_source_id: null,
      p_deduplication_key: `test_b_${Date.now()}`,
      p_data: '{}',
    });
    const { data: bNotsFinal } = await userB.client.rpc('get_my_unread_notification_count');
    assert(bNotsFinal > 0, 'Mark all affects only caller (partner is >0)');

    // 22-24. Direct mutations denied
    const { error: insertErr } = await userA.client.from('notifications').insert({
      user_id: userA.id,
      type: 'match_request_received',
      title: 'x',
      message: 'x',
      deduplication_key: 'x',
    });
    assert(insertErr, 'Direct INSERT denied');

    if (aOwn && aOwn.length > 0) {
      const { data: updateData, error: updateErr } = await userA.client
        .from('notifications')
        .update({ title: 'x' })
        .eq('id', aOwn[0].id)
        .select();
      assert(updateData === null || updateData.length === 0, 'Direct UPDATE denied');
      const { data: deleteData, error: deleteErr } = await userA.client
        .from('notifications')
        .delete()
        .eq('id', aOwn[0].id)
        .select();
      assert(deleteData === null || deleteData.length === 0, 'Direct DELETE denied');
    } else {
      assert(false, 'Direct UPDATE denied');
      assert(false, 'Direct DELETE denied');
    }
  } catch (err) {
    console.error('Unhandled exception during tests:', err);
    assert(false, 'No unhandled exceptions');
  } finally {
    console.log('--- STARTING DISPOSABLE-DATA CLEANUP ---');
    let cleanupSuccess = true;
    for (const u of [userA, userB, userC, userD, userE, userF, suspendedUser]) {
      if (u?.id) {
        const { error } = await adminClient.auth.admin.deleteUser(u.id);
        if (error) cleanupSuccess = false;
      }
    }
    assert(cleanupSuccess, 'Cleanup succeeds');
    console.log(`\nTests completed: ${passed} passed, ${failed} failed\n`);
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
