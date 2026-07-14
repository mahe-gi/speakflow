import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Screen } from '@/ui/screen';
import { Button } from '@/ui/button';
import { LoadingIndicator } from '@/ui/loading-indicator';
import { theme } from '@/constants/theme';
import { authService } from '../services/auth.service';
import { useAuth } from '../hooks/use-auth';
import {
  useAvailability,
  useFindPartner,
  useIncomingRequests,
  useRespondToRequest,
  AvailabilityToggle,
  FindPartnerButton,
  SearchingModal,
  IncomingRequestModal,
  WaitingScreen,
} from '@/features/matching';
import { NotificationBell } from '@/features/notifications/components/notification-bell';

export function AuthenticatedStatusScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();

  const { data: profile } = useQuery({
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

  // Step 5 matching hooks
  const {
    availabilityStatus,
    isLoading: isAvailabilityLoading,
    isUpdating: isAvailabilityUpdating,
    toggleAvailability,
  } = useAvailability();

  const {
    outgoingState,
    isSearching,
    isCancelling: isCancellingSearch,
    searchError,
    secondsRemaining: searchSecondsRemaining,
    findPartner,
    cancelSearch,
    clearSearchError,
  } = useFindPartner();

  const {
    incomingState,
    secondsRemaining: incomingSecondsRemaining,
    dismissIncoming,
  } = useIncomingRequests();

  const { waitingSession, isResponding, acceptRequest, declineRequest, leaveWaitingSession } =
    useRespondToRequest();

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

  // If user has entered a waiting session (mutual acceptance), display waiting screen
  if (waitingSession?.session && waitingSession?.partner) {
    return (
      <WaitingScreen
        session={waitingSession.session}
        partner={waitingSession.partner}
        onLeave={leaveWaitingSession}
      />
    );
  }

  // Redirect if account is suspended
  if (profile?.account_status === 'suspended') {
    // using setTimeout to avoid state updates during render
    setTimeout(() => router.replace('/(app)/account-restricted'), 0);
    return <LoadingIndicator fullScreen message="Redirecting..." />;
  }

  const emailDisplay = user.email || 'No email provided';

  return (
    <Screen preset="scroll">
      <View style={styles.container}>
        <View
          style={[
            styles.header,
            { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
          ]}
        >
          <View>
            <Text style={styles.title}>
              {profile?.onboarding_completed && profile?.display_name
                ? `Welcome, ${profile.display_name}`
                : "You're signed in"}
            </Text>
            <Text style={styles.subtitle}>{emailDisplay}</Text>
          </View>
          <NotificationBell />
        </View>

        {/* Step 5 Matching Actions */}
        {profile?.onboarding_completed && (
          <View style={styles.matchingSection}>
            <AvailabilityToggle
              status={availabilityStatus}
              isLoading={isAvailabilityLoading}
              isUpdating={isAvailabilityUpdating}
              onToggle={toggleAvailability}
              disabled={
                isSearching ||
                Boolean(outgoingState?.matchRequest) ||
                Boolean(incomingState?.matchRequest) ||
                Boolean(waitingSession?.session)
              }
            />

            <FindPartnerButton
              status={availabilityStatus}
              isSearching={isSearching}
              onPress={findPartner}
              onboardingCompleted={profile.onboarding_completed}
            />
          </View>
        )}

        {profile?.onboarding_completed && (
          <View style={styles.statusCard}>
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Display Name</Text>
              <Text style={styles.statusValue}>{profile.display_name || 'Not provided'}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Language</Text>
              <Text style={styles.statusValue}>
                {profile.native_language} • {profile.country_code}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>English Level</Text>
              <Text style={styles.statusValue}>{profile.english_level}</Text>
            </View>
          </View>
        )}

        <View style={styles.actions}>
          {profile?.onboarding_completed ? (
            <>
              <Button
                label="Practice Partners"
                variant="secondary"
                onPress={() => router.push('/(app)/partners')}
                style={{ marginBottom: 12 }}
                testID="practice-partners-button"
              />
              <Button
                label="Edit Profile / Onboarding"
                variant="secondary"
                onPress={() => router.push('/(onboarding)/profile')}
                style={{ marginBottom: 12 }}
                testID="edit-profile-button"
              />
              <Button
                label="Blocked Users"
                variant="secondary"
                onPress={() => router.push('/(app)/blocked-users')}
                style={{ marginBottom: 12 }}
                testID="blocked-users-button"
              />
            </>
          ) : null}
          <Button
            label="Sign Out"
            variant="outline"
            onPress={handleSignOut}
            loading={isSigningOut}
            disabled={isSigningOut}
            style={styles.signOutButton}
          />
        </View>

        {/* Searching Modal */}
        <SearchingModal
          visible={Boolean(
            outgoingState?.matchRequest.id && outgoingState.matchRequest.status === 'pending',
          )}
          secondsRemaining={searchSecondsRemaining}
          targetUser={outgoingState?.targetUser || null}
          onCancel={cancelSearch}
          isCancelling={isCancellingSearch}
          error={searchError}
          onClearError={clearSearchError}
        />

        {/* Incoming Request Modal */}
        <IncomingRequestModal
          visible={Boolean(
            incomingState?.matchRequest.id && incomingState.matchRequest.status === 'pending',
          )}
          requesterUser={incomingState?.requesterUser || null}
          secondsRemaining={incomingSecondsRemaining}
          onAccept={() => {
            if (incomingState?.matchRequest.id) {
              acceptRequest(incomingState.matchRequest.id).catch(() => {});
            }
          }}
          onDecline={() => {
            if (incomingState?.matchRequest.id) {
              declineRequest(incomingState.matchRequest.id).catch(() => {});
            }
            dismissIncoming();
          }}
          isResponding={isResponding}
        />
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
  matchingSection: {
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

  actions: {
    marginTop: 'auto',
  },
  signOutButton: {
    width: '100%',
  },
});
