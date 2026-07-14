import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useQuery } from '@tanstack/react-query';
import { registerGlobals } from '@livekit/react-native';
import { AppProviders } from '@/core/providers';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { authService } from '@/features/auth/services/auth.service';
import type { ProfileRow } from '@/features/auth/types/auth.types';

registerGlobals();

function RootNavigationGuard() {
  const { status, user } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const {
    data: profile,
    isLoading: isProfileLoading,
    isError: isProfileError,
  } = useQuery<ProfileRow | null>({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      if (!user?.id) {
        return null;
      }
      return await authService.getMyProfile(user.id);
    },
    enabled: Boolean(user?.id && status === 'authenticated'),
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (status === 'initializing') {
      return;
    }

    const firstSegment = segments[0];
    const isHealthRoute = firstSegment === 'health';
    const inAuthGroup = firstSegment === '(auth)';
    const inOnboardingGroup = firstSegment === '(onboarding)';
    const inAppGroup = firstSegment === '(app)';

    // 1. Health check modal is always accessible for diagnostic testing
    if (isHealthRoute) {
      return;
    }

    // 2. Unauthenticated users outside (auth) are directed to sign-in
    if (status === 'unauthenticated' && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
      return;
    }

    // 3. Authenticated users route handling based on onboarding state
    if (status === 'authenticated') {
      if (isProfileLoading || isProfileError || profile === undefined) {
        return;
      }

      // If onboarding is incomplete, direct to onboarding profile setup
      if ((!profile || !profile.onboarding_completed) && !inOnboardingGroup) {
        router.replace('/(onboarding)/profile');
        return;
      }

      // If onboarding is completed, direct away from (auth), (onboarding), and root index to /(app)
      if (profile && profile.onboarding_completed && !inAppGroup) {
        router.replace('/(app)');
        return;
      }
    }
  }, [status, profile, isProfileLoading, isProfileError, segments, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(onboarding)" />
      <Stack.Screen name="(app)" />
      <Stack.Screen name="health" options={{ presentation: 'modal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <>
      <StatusBar style="auto" />
      <AppProviders>
        <RootNavigationGuard />
      </AppProviders>
    </>
  );
}
