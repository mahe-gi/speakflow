import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Screen } from '@/ui/screen';
import { Button } from '@/ui/button';
import { LoadingIndicator } from '@/ui/loading-indicator';
import { theme } from '@/constants/theme';
import { env } from '@/config/env';
import { authService } from '../services/auth.service';
import { useAuth } from '../hooks/use-auth';

export function AuthenticatedStatusScreen() {
  const { user, signOut } = useAuth();

  const {
    data: profile,
    isLoading: isProfileLoading,
    error: profileError,
  } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      if (!user?.id) {
        return null;
      }
      return await authService.getMyProfile(user.id);
    },
    enabled: Boolean(user?.id),
    retry: 3,
  });

  const [isSigningOut, setIsSigningOut] = React.useState(false);

  const handleSignOut = async () => {
    try {
      setIsSigningOut(true);
      await signOut();
    } finally {
      setIsSigningOut(false);
    }
  };

  if (!user) {
    return <LoadingIndicator fullScreen message="Checking session..." />;
  }

  const emailDisplay = user.email || 'No email provided';
  const bootstrapStatus = profile
    ? 'Verified & Initialized'
    : isProfileLoading
      ? 'Bootstrapping via database trigger...'
      : profileError
        ? 'Bootstrap retry pending'
        : 'Pending';

  const onboardingState = profile?.onboarding_completed
    ? 'Completed'
    : 'Incomplete (Pending Step 4 Onboarding)';

  return (
    <Screen preset="scroll">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>You&apos;re signed in</Text>
          <Text style={styles.subtitle}>{emailDisplay}</Text>
        </View>

        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Environment</Text>
            <View style={styles.envBadge}>
              <Text style={styles.envText}>{env.APP_ENV}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Profile Bootstrap</Text>
            <Text style={styles.statusValue}>{bootstrapStatus}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Onboarding Status</Text>
            <Text style={[styles.statusValue, styles.highlightValue]}>{onboardingState}</Text>
          </View>
        </View>

        <View style={styles.infoBanner}>
          <Text style={styles.infoText}>
            Profile onboarding fields, speaking goals, and partner matching will be implemented in
            Step 4.
          </Text>
        </View>

        {__DEV__ && (
          <View style={styles.devBox}>
            <Text style={styles.devHeader}>DEVELOPMENT ONLY DIAGNOSTICS</Text>
            <Text style={styles.devText}>Auth User UUID: {user.id}</Text>
          </View>
        )}

        <View style={styles.actions}>
          <Button
            label="Sign Out"
            variant="outline"
            onPress={handleSignOut}
            loading={isSigningOut}
            disabled={isSigningOut}
            style={styles.signOutButton}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingVertical: theme.spacing.lg,
  },
  header: {
    marginBottom: theme.spacing.lg,
  },
  title: {
    fontSize: theme.typography.size.xl,
    fontWeight: '700',
    color: theme.colors.primary,
    marginBottom: theme.spacing.xs,
  },
  subtitle: {
    fontSize: theme.typography.size.base,
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },
  statusCard: {
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
  },
  statusLabel: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  statusValue: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.text,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  highlightValue: {
    color: theme.colors.primary,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: theme.spacing.xs,
  },
  envBadge: {
    backgroundColor: theme.colors.border,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
    borderRadius: theme.radius.full,
  },
  envText: {
    fontSize: theme.typography.size.sm,
    fontWeight: '700',
    color: theme.colors.text,
    textTransform: 'uppercase',
  },
  infoBanner: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.xl,
  },
  infoText: {
    fontSize: theme.typography.size.sm,
    color: '#1D4ED8',
    lineHeight: 20,
    textAlign: 'center',
  },
  devBox: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderStyle: 'dashed',
    borderRadius: theme.radius.sm,
    padding: theme.spacing.sm,
    marginBottom: theme.spacing.xl,
    backgroundColor: '#F9FAFB',
  },
  devHeader: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    marginBottom: 4,
  },
  devText: {
    fontSize: theme.typography.size.sm,
    fontFamily: 'monospace',
    color: theme.colors.text,
  },
  actions: {
    marginTop: 'auto',
  },
  signOutButton: {
    width: '100%',
  },
});
