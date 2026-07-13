import { useState, useEffect, useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import { authService, normalizeAuthError } from '../services/auth.service';
import type { AuthError, SendOtpPayload } from '../types/auth.types';

export interface UseSendOtpResult {
  sendOtp: (payload: SendOtpPayload) => Promise<void>;
  isPending: boolean;
  error: AuthError | null;
  resetError: () => void;
  cooldownSeconds: number;
  canResend: boolean;
}

const DEFAULT_COOLDOWN_SECONDS = 60;

/**
 * Mutation hook managing email OTP requests and client-side resend cooldown timers.
 * Note: Client cooldowns improve UX; server-side rate limits remain authoritative.
 */
export function useSendOtp(): UseSendOtpResult {
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [error, setError] = useState<AuthError | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const mutation = useMutation<void, AuthError, SendOtpPayload>({
    mutationFn: async ({ email }) => {
      await authService.sendEmailOtp(email);
    },
    onSuccess: () => {
      setError(null);
      setCooldownSeconds(DEFAULT_COOLDOWN_SECONDS);
    },
    onError: (err) => {
      setError(normalizeAuthError(err));
    },
  });

  const sendOtp = useCallback(
    async (payload: SendOtpPayload) => {
      if (mutation.isPending) {
        return;
      }
      setError(null);
      await mutation.mutateAsync(payload);
    },
    [mutation],
  );

  const resetError = useCallback(() => {
    setError(null);
  }, []);

  return {
    sendOtp,
    isPending: mutation.isPending,
    error,
    resetError,
    cooldownSeconds,
    canResend: cooldownSeconds === 0 && !mutation.isPending,
  };
}
