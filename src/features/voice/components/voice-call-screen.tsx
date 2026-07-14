import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { LiveKitRoom, useLocalParticipant } from '@livekit/react-native';
import { useVoiceSession } from '../hooks/use-voice-session';
import { useSessionStatus } from '../hooks/use-session-status';
import type { VoiceCallProps, VoiceConnectionState } from '../types/voice.types';
import { useRouter } from 'expo-router';

interface ControlsContentProps {
  partner: VoiceCallProps['partner'];
  connectionState: VoiceConnectionState;
  isSpeakerphone: boolean;
  onToggleSpeaker: () => void;
  onHangUp: () => void;
}

function VoiceControlsContent({
  partner,
  connectionState,
  isSpeakerphone,
  onToggleSpeaker,
  onHangUp,
}: ControlsContentProps) {
  const { localParticipant } = useLocalParticipant();
  const [isMuted, setIsMuted] = useState(false);

  const toggleMute = async () => {
    if (localParticipant) {
      const nextMuted = !isMuted;
      try {
        await localParticipant.setMicrophoneEnabled(!nextMuted);
        setIsMuted(nextMuted);
      } catch (err) {
        console.warn('Failed to toggle microphone state:', err);
      }
    }
  };

  const isConnected = connectionState === 'connected';

  return (
    <View style={styles.contentContainer}>
      {/* Status Badge */}
      <View style={[styles.statusBadge, isConnected && styles.statusBadgeConnected]}>
        <View style={[styles.statusDot, isConnected && styles.statusDotConnected]} />
        <Text style={[styles.statusBadgeText, isConnected && styles.statusBadgeTextConnected]}>
          {connectionState === 'requesting_token' && 'MINTING SECURE TOKEN...'}
          {connectionState === 'connecting' && 'CONNECTING TO VOICE ROOM...'}
          {connectionState === 'connected' && 'LIVE AUDIO ACTIVE'}
          {connectionState === 'disconnecting' && 'LEAVING ROOM...'}
          {connectionState === 'disconnected' && 'CALL DISCONNECTED'}
          {connectionState === 'error' && 'CONNECTION ERROR'}
        </Text>
      </View>

      {/* Partner Card */}
      <View style={styles.partnerInfoContainer}>
        <View style={styles.avatarContainer}>
          {partner.avatar_url ? (
            <Image source={{ uri: partner.avatar_url }} style={styles.avatarImage} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarFallbackText}>
                {(partner.display_name || 'E').charAt(0).toUpperCase()}
              </Text>
            </View>
          )}
          {isConnected && <View style={styles.onlineBadge} />}
        </View>

        <Text style={styles.partnerName}>{partner.display_name || 'English Learner'}</Text>

        <View style={styles.levelBadge}>
          <Text style={styles.levelText}>{partner.english_level || 'Learner Level'}</Text>
        </View>

        <Text style={styles.noticeSubtext}>
          {isConnected
            ? 'End-to-end WebRTC voice channel established via LiveKit.'
            : 'Waiting for secure room connection to stabilize...'}
        </Text>
      </View>

      {/* Controls Bar */}
      <View style={styles.controlsBar}>
        {/* Mute Button */}
        <TouchableOpacity
          style={[styles.controlButton, isMuted && styles.controlButtonActive]}
          onPress={toggleMute}
          disabled={!isConnected}
          activeOpacity={0.8}
        >
          <Text style={styles.controlButtonLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
          <Text style={styles.controlSubLabel}>{isMuted ? 'Mic Off' : 'Mic On'}</Text>
        </TouchableOpacity>

        {/* Hang Up Button */}
        <TouchableOpacity style={styles.hangUpButton} onPress={onHangUp} activeOpacity={0.8}>
          <Text style={styles.hangUpButtonLabel}>End Call</Text>
          <Text style={styles.hangUpSubLabel}>Leave Room</Text>
        </TouchableOpacity>

        {/* Speaker Button */}
        <TouchableOpacity
          style={[styles.controlButton, isSpeakerphone && styles.controlButtonActive]}
          onPress={onToggleSpeaker}
          disabled={!isConnected}
          activeOpacity={0.8}
        >
          <Text style={styles.controlButtonLabel}>{isSpeakerphone ? 'Speaker' : 'Earpiece'}</Text>
          <Text style={styles.controlSubLabel}>{isSpeakerphone ? 'Audio On' : 'Audio Low'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function VoiceCallScreen({ sessionId, partner, onLeaveSession }: VoiceCallProps) {
  const router = useRouter();

  const {
    tokenResponse,
    connectionState,
    error,
    isSpeakerphone,
    toggleSpeakerphone,
    handleConnected,
    handleDisconnected,
    handleError,
    disconnect,
  } = useVoiceSession(sessionId);

  const { data: sessionStatus } = useSessionStatus(sessionId);

  const isTerminal =
    sessionStatus && ['completed', 'abandoned', 'no_show', 'cancelled'].includes(sessionStatus);

  const handleHangUp = async () => {
    await disconnect();
    onLeaveSession();
  };

  const handleGoToSummary = async () => {
    await disconnect();
    router.replace(`/session/${sessionId}/summary`);
  };

  if (isTerminal) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.terminalContainer}>
          <Text style={styles.terminalTitle}>Session Finalized</Text>
          <Text style={styles.terminalMessage}>
            The server has marked this session as {sessionStatus}.
          </Text>
          <TouchableOpacity
            style={styles.summaryButton}
            onPress={handleGoToSummary}
            activeOpacity={0.8}
          >
            <Text style={styles.summaryButtonText}>View Session Summary</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (error && !tokenResponse) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Voice Session Error</Text>
          <Text style={styles.errorMessage}>{error}</Text>
          <TouchableOpacity style={styles.returnButton} onPress={handleHangUp} activeOpacity={0.8}>
            <Text style={styles.returnButtonText}>Return to Lobby</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (!tokenResponse) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Preparing private voice session...</Text>
          <TouchableOpacity
            style={styles.cancelLoadingButton}
            onPress={handleHangUp}
            activeOpacity={0.8}
          >
            <Text style={styles.cancelLoadingText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <LiveKitRoom
        serverUrl={tokenResponse.serverUrl}
        token={tokenResponse.participantToken}
        connect={true}
        audio={true}
        video={false}
        onConnected={handleConnected}
        onDisconnected={handleDisconnected}
        onError={handleError}
      >
        <VoiceControlsContent
          partner={partner}
          connectionState={connectionState}
          isSpeakerphone={isSpeakerphone}
          onToggleSpeaker={toggleSpeakerphone}
          onHangUp={handleHangUp}
        />
      </LiveKitRoom>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0B0F19',
  },
  contentContainer: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  statusBadgeConnected: {
    backgroundColor: '#10B98120',
    borderColor: '#10B981',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F59E0B',
    marginRight: 8,
  },
  statusDotConnected: {
    backgroundColor: '#10B981',
  },
  statusBadgeText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  statusBadgeTextConnected: {
    color: '#34D399',
  },
  partnerInfoContainer: {
    alignItems: 'center',
    width: '100%',
    marginVertical: 20,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 20,
  },
  avatarImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: '#3B82F6',
  },
  avatarFallback: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#1E293B',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#3B82F6',
  },
  avatarFallbackText: {
    color: '#F8FAFC',
    fontSize: 48,
    fontWeight: '800',
  },
  onlineBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#10B981',
    borderWidth: 3,
    borderColor: '#0B0F19',
  },
  partnerName: {
    color: '#F8FAFC',
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 10,
    textAlign: 'center',
  },
  levelBadge: {
    backgroundColor: '#3B82F620',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#3B82F6',
    marginBottom: 16,
  },
  levelText: {
    color: '#60A5FA',
    fontSize: 14,
    fontWeight: '700',
  },
  noticeSubtext: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 18,
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    paddingBottom: 20,
  },
  controlButton: {
    backgroundColor: '#1E293B',
    paddingVertical: 16,
    paddingHorizontal: 22,
    borderRadius: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
    minWidth: 90,
  },
  controlButtonActive: {
    backgroundColor: '#3B82F630',
    borderColor: '#3B82F6',
  },
  controlButtonLabel: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  controlSubLabel: {
    color: '#94A3B8',
    fontSize: 11,
  },
  hangUpButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 18,
    paddingHorizontal: 28,
    borderRadius: 24,
    alignItems: 'center',
    minWidth: 110,
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  hangUpButtonLabel: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 2,
  },
  hangUpSubLabel: {
    color: '#FCA5A5',
    fontSize: 11,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: {
    color: '#CBD5E1',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 24,
  },
  cancelLoadingButton: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cancelLoadingText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  errorTitle: {
    color: '#EF4444',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 12,
  },
  errorMessage: {
    color: '#CBD5E1',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
  },
  returnButton: {
    backgroundColor: '#334155',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
  },
  returnButtonText: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
  },
  terminalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  terminalTitle: {
    color: '#34D399',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 12,
  },
  terminalMessage: {
    color: '#CBD5E1',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 32,
  },
  summaryButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 24,
  },
  summaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
