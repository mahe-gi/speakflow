import { createClient } from 'npm:@supabase/supabase-js@2.48.1';
import { WebhookReceiver } from 'npm:livekit-server-sdk@^2.10.0';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { createErrorResponse, createJsonResponse } from '../_shared/response.ts';

const LIVEKIT_API_KEY = Deno.env.get('LIVEKIT_API_KEY') || 'devkey_speakflow_123';
const LIVEKIT_API_SECRET =
  Deno.env.get('LIVEKIT_API_SECRET') || 'devsecret_speakflow_very_secret_key_987654';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  if (req.method !== 'POST') {
    return createErrorResponse('Method not allowed', 405);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return createErrorResponse('Missing Authorization header for webhook', 401);
  }

  try {
    const rawBody = await req.text();
    const receiver = new WebhookReceiver(LIVEKIT_API_KEY, LIVEKIT_API_SECRET);

    let event: any;
    try {
      event = await receiver.receive(rawBody, authHeader);
    } catch (sigErr) {
      return createErrorResponse('Invalid webhook cryptographic signature', 401);
    }

    if (!event || !event.event) {
      return createErrorResponse('Invalid webhook event payload', 400);
    }

    const eventId = event.id || `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const eventType = event.event;
    const roomName = event.room?.name;
    const participantIdentity = event.participant?.identity || null;
    let occurredAt = new Date().toISOString();

    if (event.createdAt !== undefined && event.createdAt !== null) {
      try {
        let tsMs = Number(event.createdAt);
        if (!isNaN(tsMs) && tsMs > 0) {
          if (tsMs < 1e11) {
            tsMs = tsMs * 1000;
          }
          occurredAt = new Date(tsMs).toISOString();
        }
      } catch {
        // Fallback to current time
      }
    }

    if (!roomName) {
      return createJsonResponse({ success: true, ignored: true, reason: 'No room name in event' });
    }

    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    });

    const { data: rpcResult, error: rpcError } = await adminClient.rpc(
      'process_livekit_webhook_event',
      {
        p_event_id: eventId,
        p_event_type: eventType,
        p_room_name: roomName,
        p_participant_identity: participantIdentity,
        p_occurred_at: occurredAt,
        p_payload: JSON.parse(rawBody),
      },
    );

    if (rpcError) {
      return createErrorResponse(rpcError.message, 500);
    }

    return createJsonResponse(rpcResult || { success: true, processed: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Internal error processing LiveKit webhook';
    return createErrorResponse(message, 500);
  }
});
