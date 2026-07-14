import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import type { PartnerSummary } from '../types/matching.types';

interface IncomingRequestModalProps {
  visible: boolean;
  requesterUser: PartnerSummary | null;
  secondsRemaining: number;
  onAccept: () => void;
  onDecline: () => void;
  isResponding?: boolean;
}

export function IncomingRequestModal({
  visible,
  requesterUser,
  secondsRemaining,
  onAccept,
  onDecline,
  isResponding = false,
}: IncomingRequestModalProps) {
  if (!visible || !requesterUser) return null;

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.headerTitle}>Incoming Practice Invitation!</Text>

          <View style={styles.partnerCard}>
            <Text style={styles.partnerName}>
              {requesterUser.display_name || 'English Learner'}
            </Text>
            <View style={styles.levelBadge}>
              <Text style={styles.levelText}>
                {requesterUser.english_level || 'English Learner'}
              </Text>
            </View>
          </View>

          <Text style={styles.message}>
            Would you like to start a 15-minute speaking practice session right now?
          </Text>

          <View style={styles.timerBox}>
            <Text style={styles.timerText}>Expires in {secondsRemaining}s</Text>
          </View>

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.declineButton, isResponding && styles.buttonDisabled]}
              onPress={onDecline}
              disabled={isResponding}
            >
              <Text style={styles.declineButtonText}>Decline</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.acceptButton, isResponding && styles.buttonDisabled]}
              onPress={onAccept}
              disabled={isResponding}
            >
              {isResponding ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.acceptButtonText}>Accept Invitation</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    borderWidth: 2,
    borderColor: '#3B82F6',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#60A5FA',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 16,
    textAlign: 'center',
  },
  partnerCard: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 16,
    width: '100%',
    borderWidth: 1,
    borderColor: '#334155',
  },
  partnerName: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },
  levelBadge: {
    backgroundColor: '#10B98120',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  levelText: {
    color: '#34D399',
    fontSize: 13,
    fontWeight: '600',
  },
  message: {
    color: '#E2E8F0',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 22,
  },
  timerBox: {
    backgroundColor: '#334155',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 24,
  },
  timerText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '600',
  },
  buttonRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
  },
  declineButton: {
    backgroundColor: '#334155',
    paddingVertical: 14,
    borderRadius: 14,
    flex: 1,
    marginRight: 8,
    alignItems: 'center',
  },
  acceptButton: {
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 14,
    flex: 1.3,
    marginLeft: 8,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  declineButtonText: {
    color: '#E2E8F0',
    fontSize: 16,
    fontWeight: '600',
  },
  acceptButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
