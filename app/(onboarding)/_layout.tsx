import React from 'react';
import { Stack } from 'expo-router';
import { OnboardingFormProvider } from '@/features/onboarding';
import { colors } from '@/constants/theme';

export default function OnboardingLayout() {
  return (
    <OnboardingFormProvider>
      <Stack
        screenOptions={{
          headerShown: true,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.primary,
          headerTitleStyle: { fontWeight: 'bold' },
        }}
      >
        <Stack.Screen name="profile" options={{ title: 'Profile Setup' }} />
        <Stack.Screen name="language" options={{ title: 'Native Language' }} />
        <Stack.Screen name="level" options={{ title: 'Speaking Level' }} />
        <Stack.Screen name="goals" options={{ title: 'Learning Goals' }} />
        <Stack.Screen name="interests" options={{ title: 'Topics of Interest' }} />
        <Stack.Screen name="photo" options={{ title: 'Profile Photo' }} />
        <Stack.Screen name="review" options={{ title: 'Review & Confirm' }} />
      </Stack>
    </OnboardingFormProvider>
  );
}
