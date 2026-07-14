import { corsHeaders } from './cors.ts';

export function createJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

export function createErrorResponse(message: string, status = 400): Response {
  return createJsonResponse({ success: false, error: message }, status);
}
