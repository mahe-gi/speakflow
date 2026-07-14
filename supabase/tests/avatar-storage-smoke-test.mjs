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

async function runAvatarStorageSmokeTest() {
  console.log('=== STARTING AVATAR STORAGE & SECURITY SMOKE TEST SUITE ===\n');

  let testUserA = null;
  let testUserB = null;

  try {
    // Setup disposable User A
    const emailA = `storage_test_A_${Date.now()}@speakflow.dev`;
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

    // Setup disposable User B
    const emailB = `storage_test_B_${Date.now()}@speakflow.dev`;
    const passwordB = 'TestPass!12345';
    const createResB = await adminClient.auth.admin.createUser({
      email: emailB,
      password: passwordB,
      email_confirm: true,
    });
    if (createResB.error || !createResB.data?.user) {
      throw new Error(`Failed to create disposable User B: ${createResB.error?.message}`);
    }
    testUserB = createResB.data.user;

    const clientA = createAnonClient();
    await clientA.auth.signInWithPassword({ email: emailA, password: passwordA });

    const clientB = createAnonClient();
    await clientB.auth.signInWithPassword({ email: emailB, password: passwordB });

    // Check 1: Bucket exists and is public (retries only transient 502/503/504 or connection failures during container warmup)
    let bucketData = null;
    let bucketErr = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      const res = await adminClient.storage.getBucket('avatars');
      bucketData = res.data;
      bucketErr = res.error;
      if (!bucketErr && bucketData && bucketData.public === true) break;
      const isTransient =
        bucketErr &&
        (bucketErr.status === 502 ||
          bucketErr.status === 503 ||
          bucketErr.status === 504 ||
          String(bucketErr.message || '').includes('502') ||
          String(bucketErr.message || '').includes('503') ||
          String(bucketErr.message || '').includes('504') ||
          String(bucketErr.message || '').includes('Bad Gateway') ||
          String(bucketErr.message || '').includes('ECONNREFUSED') ||
          String(bucketErr.message || '').includes('fetch failed'));
      if (bucketErr && !isTransient) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert(
      !bucketErr && bucketData && bucketData.public === true,
      1,
      'Bucket exists and is public',
      bucketErr?.message || 'Bucket not public or missing',
    );

    // Check 2: Authenticated user can upload an avatar to their own folder (`{user_id}/avatar.png`)
    const samplePngBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const pathA = `${testUserA.id}/avatar_test.png`;
    let uploadErrA = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      const res = await clientA.storage.from('avatars').upload(pathA, samplePngBuffer, {
        contentType: 'image/png',
        upsert: true,
      });
      uploadErrA = res.error;
      if (!uploadErrA) break;
      const isTransient =
        uploadErrA &&
        (uploadErrA.status === 502 ||
          uploadErrA.status === 503 ||
          uploadErrA.status === 504 ||
          String(uploadErrA.message || '').includes('502') ||
          String(uploadErrA.message || '').includes('503') ||
          String(uploadErrA.message || '').includes('504') ||
          String(uploadErrA.message || '').includes('Bad Gateway') ||
          String(uploadErrA.message || '').includes('ECONNREFUSED') ||
          String(uploadErrA.message || '').includes('fetch failed'));
      if (!isTransient) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert(!uploadErrA, 2, 'Upload to own folder succeeds', uploadErrA?.message);

    // Check 3: Public URL generation works
    const { data: publicUrlData } = clientA.storage.from('avatars').getPublicUrl(pathA);
    assert(
      Boolean(publicUrlData?.publicUrl && publicUrlData.publicUrl.includes(pathA)),
      3,
      'Public URL generation works',
    );

    // Check 4: Upload to another user's folder rejected
    const pathB_attempt = `${testUserB.id}/malicious_upload.png`;
    const { error: crossUploadErr } = await clientA.storage
      .from('avatars')
      .upload(pathB_attempt, samplePngBuffer, {
        contentType: 'image/png',
        upsert: true,
      });
    assert(Boolean(crossUploadErr), 4, "Upload to another user's folder rejected");

    // Check 5: Anonymous upload rejected
    const anonClient = createAnonClient();
    const { error: anonUploadErr } = await anonClient.storage
      .from('avatars')
      .upload(`${testUserA.id}/anon.png`, samplePngBuffer, {
        contentType: 'image/png',
        upsert: true,
      });
    assert(Boolean(anonUploadErr), 5, 'Anonymous upload rejected');

    // Check 6: Oversized file rejected (> 5 MiB)
    const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 1024, 'a'); // 5 MB + 1 KB
    const { error: sizeErr } = await clientA.storage
      .from('avatars')
      .upload(`${testUserA.id}/huge.png`, oversizedBuffer, {
        contentType: 'image/png',
        upsert: true,
      });
    assert(Boolean(sizeErr), 6, 'Oversized file rejected (> 5 MiB)');

    // Check 7: Invalid MIME type rejected
    const { error: mimeErr } = await clientA.storage
      .from('avatars')
      .upload(`${testUserA.id}/test.pdf`, samplePngBuffer, {
        contentType: 'application/pdf',
        upsert: true,
      });
    assert(Boolean(mimeErr), 7, 'Invalid MIME type rejected');

    // Check 8: Overwrite own avatar succeeds
    const updatedBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const { error: overwriteErr } = await clientA.storage
      .from('avatars')
      .upload(pathA, updatedBuffer, {
        contentType: 'image/png',
        upsert: true,
      });
    assert(!overwriteErr, 8, 'Overwrite own avatar succeeds', overwriteErr?.message);

    // Check 10 (Tested before 9): Delete another user's avatar rejected
    // First have User B create an avatar
    const pathB = `${testUserB.id}/avatar_test.png`;
    await clientB.storage.from('avatars').upload(pathB, samplePngBuffer, {
      contentType: 'image/png',
      upsert: true,
    });

    const { error: crossDeleteErr } = await clientA.storage.from('avatars').remove([pathB]);
    // Note: storage remove doesn't always throw an error when no rows match RLS, but we can verify file still exists
    const { data: listDataAfterCrossDelete } = await clientB.storage
      .from('avatars')
      .list(testUserB.id);
    const fileStillExistsForB = Boolean(
      listDataAfterCrossDelete?.some((f) => f.name === 'avatar_test.png'),
    );
    assert(
      fileStillExistsForB || Boolean(crossDeleteErr),
      10,
      "Delete another user's avatar rejected",
    );

    // Check 9: Delete own avatar succeeds
    const { error: deleteErr } = await clientA.storage.from('avatars').remove([pathA]);
    const { data: listDataAfterDelete } = await clientA.storage.from('avatars').list(testUserA.id);
    const fileDeleted = Boolean(
      listDataAfterDelete?.length === 0 ||
      !listDataAfterDelete?.some((f) => f.name === 'avatar_test.png'),
    );
    assert(!deleteErr && fileDeleted, 9, 'Delete own avatar succeeds', deleteErr?.message);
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
    console.log(`\n=== FINAL RESULTS: ${passCount} PASSED / ${failCount} FAILED ===\n`);
    if (failCount > 0) {
      process.exit(1);
    }
  }
}

runAvatarStorageSmokeTest();
