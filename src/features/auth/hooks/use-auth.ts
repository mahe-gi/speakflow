import { useAuthContext } from '@/core/providers/auth-provider';
import type { AuthContextValue } from '../types/auth.types';

/**
 * Convenient hook for reading authentication state and actions within feature screens and components.
 */
export function useAuth(): AuthContextValue & {
  isAuthenticated: boolean;
  isInitializing: boolean;
} {
  const context = useAuthContext();
  return {
    ...context,
    isAuthenticated: context.status === 'authenticated',
    isInitializing: context.status === 'initializing',
  };
}
