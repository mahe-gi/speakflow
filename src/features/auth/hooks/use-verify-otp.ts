import { useState, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import { type Session } from '@supabase/supabase-js';
import { authService, normalizeAuthError } from '../services/auth.service';
import type { AuthError, VerifyOtpPayload } from '../types/auth.types';

export interface UseVerifyOtpResult {
  verifyOtp: (payload: VerifyOtpPayload) => Promise<Session>;
  isPending: boolean;
  error: AuthError | null;
  resetError: () => void;
}

/**
 * Mutation hook for verifying 6-digit email OTP tokens.
 * Success automatically updates Supabase client state and fires AuthProvider listeners.
 */
export function useVerifyOtp(): UseVerifyOtpResult {
  const [error, setError] = useState<AuthError | null>(null);

  const mutation = useMutation<Session, AuthError, VerifyOtpPayload>({
    mutationFn: async ({ email, token }) => {
      return await authService.verifyEmailOtp(email, token);
    },
    onSuccess: () => {
      setError(null);
    },
    onError: (err) => {
      setError(normalizeAuthError(err));
    },
  });

  const verifyOtp = useCallback(
    async (payload: VerifyOtpPayload) => {
      if (mutation.isPending) {
        throw new Error('Verification already in progress.');
      }
      setError(null);
      return await mutation.mutateAsync(payload);
    },
    [mutation],
  );

  const resetError = useCallback(() => {
    setError(null);
  }, []);

  return {
    verifyOtp,
    isPending: mutation.isPending,
    error,
    resetError,
  };
}
