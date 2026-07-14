export type AppErrorCategory =
  | 'network_unavailable'
  | 'session_expired'
  | 'partner_unavailable'
  | 'request_conflict'
  | 'access_denied'
  | 'account_restricted'
  | 'invalid_input'
  | 'unknown';

export interface AppError {
  category: AppErrorCategory;
  message: string;
  originalError?: unknown;
}

/**
 * Normalizes raw technical errors (PostgreSQL, Supabase, network, etc.)
 * into safe, user-facing domain errors.
 */
export function mapError(error: unknown): AppError {
  const errStr = String(error).toLowerCase();

  // 1. Network Unavailable
  if (
    errStr.includes('network request failed') ||
    errStr.includes('failed to fetch') ||
    errStr.includes('offline') ||
    errStr.includes('socket hang up')
  ) {
    return {
      category: 'network_unavailable',
      message: 'Network unavailable. Please check your connection and try again.',
      originalError: error,
    };
  }

  // 2. Access Denied / Auth
  if (
    errStr.includes('unauthenticated') ||
    errStr.includes('jwt') ||
    errStr.includes('not logged in') ||
    errStr.includes('access denied') ||
    errStr.includes('401') ||
    errStr.includes('403')
  ) {
    return {
      category: 'access_denied',
      message: 'Access denied. You may need to sign in again.',
      originalError: error,
    };
  }

  // 3. Account Restricted
  if (errStr.includes('restricted') || errStr.includes('suspended')) {
    return {
      category: 'account_restricted',
      message: 'Your account is currently restricted.',
      originalError: error,
    };
  }

  // 4. Partner Unavailable / Request Conflict
  if (
    errStr.includes('user is already in an active or waiting session') ||
    errStr.includes('already_in_session') ||
    errStr.includes('user is not available') ||
    errStr.includes('not_available')
  ) {
    return {
      category: 'partner_unavailable',
      message: 'This user is currently unavailable or already in a session.',
      originalError: error,
    };
  }

  if (
    errStr.includes('conflict') ||
    errStr.includes('already exists') ||
    errStr.includes('duplicate')
  ) {
    return {
      category: 'request_conflict',
      message: 'This request conflicts with an existing action.',
      originalError: error,
    };
  }

  // 5. Session Expired
  if (
    errStr.includes('expired') ||
    errStr.includes('session not found') ||
    errStr.includes('not finalized')
  ) {
    return {
      category: 'session_expired',
      message: 'The session has expired or is no longer valid.',
      originalError: error,
    };
  }

  // 6. Invalid Input
  if (errStr.includes('validation') || errStr.includes('invalid') || errStr.includes('malformed')) {
    return {
      category: 'invalid_input',
      message: 'Invalid input provided. Please check your information.',
      originalError: error,
    };
  }

  // 7. Fallback
  return {
    category: 'unknown',
    message: 'Something went wrong. Please try again later.',
    originalError: error,
  };
}
