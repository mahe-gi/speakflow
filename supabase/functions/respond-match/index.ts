import { handleCors } from '../_shared/cors.ts';
import { createJsonResponse, createErrorResponse } from '../_shared/response.ts';
import { createUserClient } from '../_shared/supabase-user-client.ts';

interface RespondMatchBody {
  matchRequestId?: string;
  action?: string;
}

function isValidUuid(id: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(id);
}

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  if (req.method !== 'POST') {
    return createErrorResponse('Method Not Allowed. Only POST is supported.', 405);
  }

  try {
    const supabase = createUserClient(req);

    // Verify user token authoritatively
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return createErrorResponse('Unauthorized: Invalid or expired bearer token', 401);
    }

    const body: RespondMatchBody = await req.json().catch(() => ({}));
    const { matchRequestId, action } = body;

    if (!matchRequestId || typeof matchRequestId !== 'string' || !isValidUuid(matchRequestId)) {
      return createErrorResponse('Invalid matchRequestId: must be a valid UUID string', 400);
    }

    if (
      !action ||
      typeof action !== 'string' ||
      !['accept', 'decline', 'cancel'].includes(action)
    ) {
      return createErrorResponse('Invalid action: must be one of accept, decline, or cancel', 400);
    }

    const { data, error } = await supabase.rpc('respond_to_match', {
      p_match_request_id: matchRequestId,
      p_action: action,
    });

    if (error) {
      const msg = error.message || 'Error responding to match request';
      if (msg.includes('Match request not found')) {
        return createErrorResponse('Match request not found or expired', 404);
      }
      if (msg.includes('User is not a participant')) {
        return createErrorResponse('You are not authorized to respond to this match request', 403);
      }
      if (msg.includes('Only target may accept') || msg.includes('Only target may decline')) {
        return createErrorResponse(
          'Only the invited partner can accept or decline this request',
          403,
        );
      }
      if (msg.includes('Only requester may cancel')) {
        return createErrorResponse('Only the requester can cancel this invitation', 403);
      }
      if (msg.includes('already in an active or waiting session')) {
        return createErrorResponse(
          'One or both users are already in an active or waiting session',
          409,
        );
      }
      return createErrorResponse(msg, 400);
    }

    if (data && !data.success) {
      if (data.status === 'expired' || data.reason === 'Match request not found or expired') {
        return createErrorResponse('Match request not found or expired', 404);
      }
      return createErrorResponse(data.reason || 'Request already resolved or expired', 400);
    }

    return createJsonResponse(data);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Internal server error during respond-match';
    if (message.includes('Missing Authorization header') || message.includes('Unauthorized')) {
      return createErrorResponse('Unauthorized: Missing or invalid bearer token', 401);
    }
    return createErrorResponse(message, 500);
  }
});
