import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/services/supabase';
import { authService } from '@/features/auth/services/auth.service';
import type { AuthContextValue, AuthStatus, ProfileRow } from '@/features/auth/types/auth.types';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export interface AuthProviderProps {
  children: React.ReactNode;
}

/**
 * Provides singleton Supabase authentication and profile state across the app.
 * Manages one auth subscription, cleans up on unmount, and clears TanStack Query cache on sign-out.
 */
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>('initializing');

  useEffect(() => {
    let isMounted = true;

    // 1. Restore persisted session on initial startup
    const restoreSession = async () => {
      try {
        const initialSession = await authService.getCurrentSession();
        if (isMounted) {
          setSession(initialSession);
          setStatus(initialSession ? 'authenticated' : 'unauthenticated');
        }
      } catch {
        if (isMounted) {
          setSession(null);
          setStatus('unauthenticated');
        }
      }
    };

    void restoreSession();

    // 2. Subscribe to Supabase auth state transitions
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (isMounted) {
        setSession(newSession);
        setStatus(newSession ? 'authenticated' : 'unauthenticated');
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const user: User | null = session?.user ?? null;

  // 3. Query the authenticated user's profile with retry handling for bootstrap triggers
  const { refetch: refetchProfileQuery } = useQuery<ProfileRow | null>({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      if (!user?.id) {
        return null;
      }
      const fetchedProfile = await authService.getMyProfile(user.id);
      if (!fetchedProfile) {
        throw new Error('Profile row not yet initialized by database trigger.');
      }
      return fetchedProfile;
    },
    enabled: Boolean(user?.id && status === 'authenticated'),
    retry: 3,
    retryDelay: (attemptIndex) => Math.min(500 * 2 ** attemptIndex, 2000),
    staleTime: 60 * 1000,
  });

  const refreshProfile = useCallback(async () => {
    await refetchProfileQuery();
  }, [refetchProfileQuery]);

  const signOut = useCallback(async () => {
    try {
      if (session?.user?.id) {
        try {
          await supabase.rpc('set_my_availability', { p_status: 'unavailable' });
        } catch {
          // Best-effort availability update must not prevent sign-out
        }
      }
      await authService.signOut();
    } finally {
      setSession(null);
      setStatus('unauthenticated');
      queryClient.removeQueries({ queryKey: ['profile'] });
      queryClient.removeQueries({ queryKey: ['availability'] });
    }
  }, [session?.user?.id, queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      status,
      signOut,
      refreshProfile,
    }),
    [session, user, status, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/**
 * Hook to access current authentication context safely.
 */
export function useAuthContext(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  return context;
}
