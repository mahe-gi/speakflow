import { handleCors } from '../_shared/cors.ts';
import { createJsonResponse, createErrorResponse } from '../_shared/response.ts';
import { createUserClient } from '../_shared/supabase-user-client.ts';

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

    // Call the security-definer RPC request_my_match using user-scoped client
    const { data, error } = await supabase.rpc('request_my_match');

    if (error) {
      const msg = error.message || 'Error executing match request';
      if (msg.includes('no_compatible_users')) {
        return createErrorResponse(
          'No compatible available users found at this time. Please try again in a few moments.',
          404,
        );
      }
      if (msg.includes('Caller must be marked as available')) {
        return createErrorResponse(
          'You must be marked as available before finding a partner.',
          400,
        );
      }
      if (msg.includes('Profile onboarding incomplete')) {
        return createErrorResponse('Your profile onboarding must be completed first.', 403);
      }
      if (msg.includes('already in an active or waiting session')) {
        return createErrorResponse(
          'You are already involved in an active or waiting practice session.',
          409,
        );
      }
      return createErrorResponse(msg, 400);
    }

    return createJsonResponse(data);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Internal server error during request-match';
    if (message.includes('Missing Authorization header') || message.includes('Unauthorized')) {
      return createErrorResponse('Unauthorized: Missing or invalid bearer token', 401);
    }
    return createErrorResponse(message, 500);
  }
});
