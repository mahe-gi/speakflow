import { NotificationsScreen } from '@/features/notifications';
import { Stack } from 'expo-router';
import React from 'react';

export default function NotificationsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Notifications' }} />
      <NotificationsScreen />
    </>
  );
}
