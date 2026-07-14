import { createClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';
import readline from 'readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const getLocalServiceRoleKey = () => {
  try {
    const output = execSync('supabase status -o json', { encoding: 'utf8' });
    const status = JSON.parse(output);
    return status.SERVICE_ROLE_KEY;
  } catch (error) {
    console.error('Failed to get local Supabase status. Make sure Supabase is running locally.');
    process.exit(1);
  }
};

const SUPABASE_URL = 'http://127.0.0.1:54321';
const SERVICE_ROLE_KEY = getLocalServiceRoleKey();

if (!SERVICE_ROLE_KEY) {
  console.error('Could not find SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const ACTIONS = ['warning', 'temporary_suspension', 'permanent_suspension', 'cleared'];

const question = (query) => new Promise((resolve) => rl.question(query, resolve));

async function main() {
  console.log('--- SpeakFlow Local Moderation ---');

  const targetUserId = await question('Target User ID (UUID): ');
  if (!targetUserId) {
    console.log('Cancelled.');
    process.exit(0);
  }

  const { data: profile, error: profileErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', targetUserId)
    .single();
  if (profileErr || !profile) {
    console.error('Error finding user:', profileErr?.message || 'Not found');
    process.exit(1);
  }

  console.log(
    `User found: ${profile.display_name} (${profile.id}), Status: ${profile.account_status}`,
  );

  console.log('\nAvailable actions:');
  ACTIONS.forEach((act, i) => console.log(`${i + 1}. ${act}`));
  const actionIdxStr = await question('Select action number: ');
  const actionIdx = parseInt(actionIdxStr, 10) - 1;

  if (actionIdx < 0 || actionIdx >= ACTIONS.length) {
    console.error('Invalid action');
    process.exit(1);
  }

  const action = ACTIONS[actionIdx];
  const reason = await question('Reason for action: ');
  if (!reason) {
    console.error('Reason required');
    process.exit(1);
  }

  const reportIdStr = await question('Related Report ID (UUID or leave empty): ');
  const reportId = reportIdStr.trim() || null;

  console.log(`\nConfirm Action: ${action} on user ${targetUserId} for reason "${reason}"`);
  const confirm = await question('Proceed? (y/n): ');
  if (confirm.toLowerCase() !== 'y') {
    console.log('Cancelled.');
    process.exit(0);
  }

  // Record moderation action
  const { error: actErr } = await supabase.from('moderation_actions').insert({
    target_user_id: targetUserId,
    action_type: action,
    reason,
    report_id: reportId,
  });

  if (actErr) {
    console.error('Failed to create moderation action:', actErr.message);
    process.exit(1);
  }

  // Update profile status if suspension or cleared
  let newStatus = profile.account_status;
  if (action === 'temporary_suspension' || action === 'permanent_suspension') {
    newStatus = 'suspended';
  } else if (action === 'cleared') {
    newStatus = 'active';
  }

  if (newStatus !== profile.account_status) {
    const { error: updErr } = await supabase
      .from('profiles')
      .update({ account_status: newStatus })
      .eq('id', targetUserId);
    if (updErr) {
      console.error('Failed to update profile status:', updErr.message);
      process.exit(1);
    }
  }

  // Create notification safely using the service role
  if (
    action === 'warning' ||
    action === 'temporary_suspension' ||
    action === 'permanent_suspension'
  ) {
    let notifType = action === 'warning' ? 'moderation_warning' : 'account_restricted';
    let title = action === 'warning' ? 'Moderation Warning' : 'Account Restricted';
    let msg =
      action === 'warning'
        ? 'Your account has received a warning for violating our community guidelines.'
        : 'Your account has been restricted for violating our community guidelines.';

    // We can use an RPC call or direct insert since we have service_role
    const { error: notifErr } = await supabase.from('notifications').insert({
      user_id: targetUserId,
      type: notifType,
      title: title,
      message: msg,
      source_type: 'moderation_action',
      source_id: null,
      deduplication_key: `${notifType}:moderation_action:${Date.now()}:${targetUserId}`,
      data: {},
    });

    if (notifErr) {
      console.error('Failed to create notification:', notifErr.message);
    } else {
      console.log(`Created ${notifType} notification for user.`);
    }
  }

  console.log('Moderation action applied successfully.');
  process.exit(0);
}

main().catch(console.error);
