import { type Session } from '@supabase/supabase-js';
import { supabase } from '@/services/supabase';
import type { AuthError, AuthErrorCode, ProfileRow } from '../types/auth.types';

/**
 * Normalizes raw Supabase or network exceptions into typed, user-safe domain errors.
 * Preserves the original error object for diagnostic inspection without exposing tokens or secrets.
 */
export function normalizeAuthError(error: unknown): AuthError {
  if (typeof error === 'object' && error !== null && 'code' in error && 'message' in error) {
    const candidate = error as AuthError;
    if (
      [
        'invalid_email',
        'invalid_otp',
        'expired_otp',
        'rate_limited',
        'network_error',
        'configuration_error',
        'unknown',
      ].includes(candidate.code)
    ) {
      return candidate;
    }
  }

  const rawMsg = (
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error)
  ).toLowerCase();

  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status: unknown }).status)
      : undefined;

  let code: AuthErrorCode = 'unknown';
  let message = 'An unexpected error occurred. Please try again.';

  if (status === 429 || rawMsg.includes('rate limit') || rawMsg.includes('too many requests')) {
    code = 'rate_limited';
    message = 'Too many attempts. Please wait a moment before requesting another code.';
  } else if (rawMsg.includes('expired') || rawMsg.includes('token has expired')) {
    code = 'expired_otp';
    message = 'Your verification code has expired. Please request a new code.';
  } else if (
    rawMsg.includes('token is invalid') ||
    rawMsg.includes('invalid token') ||
    rawMsg.includes('invalid code') ||
    rawMsg.includes('otp disabled')
  ) {
    code = 'invalid_otp';
    message = 'Invalid verification code. Please check the 6-digit number and try again.';
  } else if (rawMsg.includes('invalid email') || rawMsg.includes('unable to validate email')) {
    code = 'invalid_email';
    message = 'Please verify that your email address is formatted correctly.';
  } else if (status === 0 || rawMsg.includes('network') || rawMsg.includes('fetch')) {
    code = 'network_error';
    message = 'Unable to connect to authentication services. Please check your network connection.';
  }

  return {
    code,
    message,
    originalError: error,
  };
}

export const authService = {
  /**
   * Requests a 6-digit email OTP for sign-in or sign-up via Supabase Auth.
   */
  async sendEmailOtp(email: string): Promise<void> {
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
          shouldCreateUser: true,
        },
      });

      if (error) {
        throw normalizeAuthError(error);
      }
    } catch (err) {
      throw normalizeAuthError(err);
    }
  },

  /**
   * Verifies the 6-digit email OTP and establishes the authenticated Supabase session.
   */
  async verifyEmailOtp(email: string, token: string): Promise<Session> {
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: token.trim(),
        type: 'email',
      });

      if (error) {
        throw normalizeAuthError(error);
      }

      if (!data.session) {
        throw {
          code: 'unknown' as AuthErrorCode,
          message: 'Verification succeeded but no session was returned.',
        };
      }

      return data.session;
    } catch (err) {
      throw normalizeAuthError(err);
    }
  },

  /**
   * Clears the current user session across local storage and the remote Auth server.
   */
  async signOut(): Promise<void> {
    try {
      const { error } = await supabase.auth.signOut();
      if (error && !String(error.message).includes('session_not_found')) {
        throw normalizeAuthError(error);
      }
    } catch (err) {
      throw normalizeAuthError(err);
    }
  },

  /**
   * Retrieves the current persisted session directly from local storage/auth engine.
   */
  async getCurrentSession(): Promise<Session | null> {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        throw normalizeAuthError(error);
      }
      return data.session;
    } catch (err) {
      throw normalizeAuthError(err);
    }
  },

  /**
   * Fetches the authenticated user's profile row from public.profiles.
   * Handles brief bootstrap delays cleanly without modifying records client-side.
   */
  async getMyProfile(userId: string): Promise<ProfileRow | null> {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        throw normalizeAuthError(error);
      }

      return data;
    } catch (err) {
      throw normalizeAuthError(err);
    }
  },
};
