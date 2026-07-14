import { createClient } from 'npm:@supabase/supabase-js@2.48.1';
import { AccessToken } from 'npm:livekit-server-sdk@^2.10.0';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { createErrorResponse, createJsonResponse } from '../_shared/response.ts';

const LIVEKIT_URL = Deno.env.get('LIVEKIT_URL') || 'wss://speakflow-dev.livekit.cloud';
const LIVEKIT_API_KEY = Deno.env.get('LIVEKIT_API_KEY') || 'devkey_speakflow_123';
const LIVEKIT_API_SECRET =
  Deno.env.get('LIVEKIT_API_SECRET') || 'devsecret_speakflow_very_secret_key_987654';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') || '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  if (req.method !== 'POST') {
    return createErrorResponse('Method not allowed', 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return createErrorResponse('Not authenticated', 401);
    }

    const token = authHeader.replace('Bearer ', '').trim();
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser(token);

    if (authError || !user) {
      return createErrorResponse('Invalid or expired authentication token', 401);
    }

    const body = await req.json().catch(() => ({}));
    const { sessionId } = body;

    if (!sessionId || typeof sessionId !== 'string') {
      return createErrorResponse('sessionId UUID is required', 400);
    }

    // Call assign_livekit_room_name to verify caller authorization and get deterministic room name
    const { data: roomName, error: rpcError } = await userClient.rpc('assign_livekit_room_name', {
      p_session_id: sessionId,
    });

    if (rpcError || !roomName) {
      const msg = rpcError?.message || 'Failed to authorize or assign LiveKit room';
      if (msg.includes('Not authenticated') || msg.includes('Caller is not a participant')) {
        return createErrorResponse(msg, 403);
      }
      if (msg.includes('Session not found')) {
        return createErrorResponse(msg, 404);
      }
      return createErrorResponse(msg, 400);
    }

    // Load user profile via service role or user client for display name metadata
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    const { data: profile } = await adminClient
      .from('profiles')
      .select('display_name, avatar_url')
      .eq('id', user.id)
      .single();

    const { data: sessionData } = await adminClient
      .from('sessions')
      .select('id, status, scheduled_duration_seconds')
      .eq('id', sessionId)
      .single();

    // Generate short-lived LiveKit AccessToken (10 minutes TTL)
    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: user.id,
      name: profile?.display_name || 'Learner',
      ttl: '10m',
      metadata: JSON.stringify({
        avatar_url: profile?.avatar_url || null,
      }),
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin: false,
      roomCreate: false,
      roomRecord: false,
    });

    const participantToken = await at.toJwt();

    return createJsonResponse({
      success: true,
      serverUrl: LIVEKIT_URL,
      participantToken,
      roomName,
      sessionSummary: {
        id: sessionData?.id || sessionId,
        status: sessionData?.status || 'waiting',
        scheduledDurationSeconds: sessionData?.scheduled_duration_seconds || 900,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Internal server error during token generation';
    return createErrorResponse(message, 500);
  }
});
