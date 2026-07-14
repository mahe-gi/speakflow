import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { Button } from '@/ui/button';
import { useQuery } from '@tanstack/react-query';
import { onboardingService } from '@/features/onboarding/services/onboarding.service';

export default function AccountRestrictedScreen() {
  const { user, signOut } = useAuth();

  const { data } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => onboardingService.getMyExistingOnboardingData(user!.id),
    enabled: !!user,
  });

  const isSuspended = data?.profile?.account_status === 'suspended';

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Account Restricted</Text>

      <View style={styles.content}>
        {isSuspended ? (
          <>
            <Text style={styles.message}>
              Your account has been suspended due to violations of our Community Guidelines.
            </Text>
            <Text style={styles.message}>
              While suspended, you cannot participate in sessions, request matches, or connect with
              practice partners.
            </Text>
          </>
        ) : (
          <Text style={styles.message}>
            Your account is currently restricted. Please contact support for more information.
          </Text>
        )}
      </View>

      <Button title="Sign Out" onPress={() => signOut()} variant="outline" style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#EF4444',
    marginBottom: 24,
    textAlign: 'center',
  },
  content: {
    backgroundColor: '#1E1E1E',
    padding: 24,
    borderRadius: 16,
    width: '100%',
    marginBottom: 32,
  },
  message: {
    fontSize: 16,
    color: '#E0E0E0',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 16,
  },
  button: {
    width: '100%',
  },
});
