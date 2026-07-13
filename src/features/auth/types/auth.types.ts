import type { Session, User } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated';

export type AuthErrorCode =
  | 'invalid_email'
  | 'invalid_otp'
  | 'expired_otp'
  | 'rate_limited'
  | 'network_error'
  | 'configuration_error'
  | 'unknown';

export interface AuthError {
  code: AuthErrorCode;
  message: string;
  originalError?: unknown;
}

export interface SendOtpPayload {
  email: string;
}

export interface VerifyOtpPayload {
  email: string;
  token: string;
}

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  status: AuthStatus;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}
