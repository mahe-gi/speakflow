import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProviders } from '@/core/providers';
import { useAuth } from '@/features/auth/hooks/use-auth';

function RootNavigationGuard() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === 'initializing') {
      return;
    }

    const firstSegment = segments[0];
    const isHealthRoute = firstSegment === 'health';
    const inAuthGroup = firstSegment === '(auth)';
    const isRootIndex = firstSegment === undefined || firstSegment === 'index';

    // 1. Health check modal is always accessible for diagnostic testing
    if (isHealthRoute) {
      return;
    }

    // 2. Unauthenticated users outside (auth) are directed to sign-in
    if (status === 'unauthenticated' && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
      return;
    }

    // 3. Authenticated users on sign-in, verification, or root index are directed to the app
    if (status === 'authenticated' && (inAuthGroup || isRootIndex)) {
      router.replace('/(app)');
      return;
    }
  }, [status, segments, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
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
