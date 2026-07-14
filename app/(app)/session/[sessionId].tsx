import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { matchingService } from '@/features/matching/services/matching.service';
import { VoiceCallScreen } from '@/features/voice';
import type { SessionSummary, PartnerSummary } from '@/features/matching/types/matching.types';
import { LoadingIndicator } from '@/ui/loading-indicator';

export default function SessionRoute() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { user } = useAuth();
  const router = useRouter();

  const [session, setSession] = useState<SessionSummary | null>(null);
  const [partner, setPartner] = useState<PartnerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function verifyAndLoadSession() {
      if (!user?.id || !sessionId) {
        setError('Invalid session request.');
        setLoading(false);
        return;
      }

      try {
        const activeSession = await matchingService.getWaitingSession(user.id);
        if (!activeSession || activeSession.session.id !== sessionId) {
          setError('Session not found, expired, or you are not a participant.');
          setLoading(false);
          return;
        }

        if (
          activeSession.session.status !== 'waiting' &&
          activeSession.session.status !== 'active'
        ) {
          setError('Session has ended.');
          setLoading(false);
          return;
        }

        setSession(activeSession.session);
        setPartner(activeSession.partner);
        setLoading(false);
      } catch {
        setError('Failed to load session details.');
        setLoading(false);
      }
    }

    verifyAndLoadSession();
  }, [user?.id, sessionId]);

  const handleLeaveSession = () => {
    // Navigate safely back to home screen
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(app)/');
    }
  };

  if (loading) {
    return <LoadingIndicator fullScreen message="Loading secure voice room..." />;
  }

  if (error || !session || !partner) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>{error || 'Unable to join session.'}</Text>
        <Text style={styles.returnText} onPress={handleLeaveSession}>
          Return to Lobby
        </Text>
      </View>
    );
  }

  return (
    <VoiceCallScreen sessionId={session.id} partner={partner} onLeaveSession={handleLeaveSession} />
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    padding: 24,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
  },
  returnText: {
    color: '#3B82F6',
    fontSize: 16,
    fontWeight: '600',
    padding: 12,
  },
});
