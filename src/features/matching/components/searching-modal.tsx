import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import type { PartnerSummary } from '../types/matching.types';

interface SearchingModalProps {
  visible: boolean;
  secondsRemaining: number;
  targetUser: PartnerSummary | null;
  onCancel: () => void;
  isCancelling?: boolean;
  error?: string | null;
  onClearError?: () => void;
}

export function SearchingModal({
  visible,
  secondsRemaining,
  targetUser,
  onCancel,
  isCancelling = false,
  error = null,
  onClearError,
}: SearchingModalProps) {
  if (!visible && !error) return null;

  return (
    <Modal visible={visible || Boolean(error)} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          {error ? (
            <View style={styles.content}>
              <Text style={styles.errorTitle}>Could Not Find Partner</Text>
              <Text style={styles.errorMessage}>{error}</Text>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => {
                  onClearError?.();
                  onCancel();
                }}
              >
                <Text style={styles.cancelButtonText}>Return to Home</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.content}>
              <ActivityIndicator size="large" color="#3B82F6" style={styles.spinner} />
              <Text style={styles.title}>Practice Invitation Sent</Text>

              {targetUser && (
                <View style={styles.partnerCard}>
                  <Text style={styles.partnerName}>
                    {targetUser.display_name || 'Speaking Partner'}
                  </Text>
                  <View style={styles.levelBadge}>
                    <Text style={styles.levelText}>
                      {targetUser.english_level || 'English Learner'}
                    </Text>
                  </View>
                </View>
              )}

              <Text style={styles.subtitle}>Waiting for partner to accept your invitation...</Text>

              <View style={styles.timerBox}>
                <Text style={styles.timerText}>Expires in {secondsRemaining}s</Text>
              </View>

              <TouchableOpacity
                style={[styles.cancelButton, isCancelling && styles.buttonDisabled]}
                onPress={onCancel}
                disabled={isCancelling}
              >
                {isCancelling ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.cancelButtonText}>Cancel Request</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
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
    borderWidth: 1,
    borderColor: '#334155',
  },
  content: {
    alignItems: 'center',
  },
  spinner: {
    marginBottom: 20,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 10,
  },
  partnerCard: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 16,
    width: '100%',
    borderWidth: 1,
    borderColor: '#334155',
  },
  partnerName: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 6,
  },
  levelBadge: {
    backgroundColor: '#3B82F620',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  levelText: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '600',
  },
  timerBox: {
    backgroundColor: '#334155',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 24,
  },
  timerText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
  },
  cancelButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 14,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  cancelButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  errorTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
  },
  errorMessage: {
    color: '#EF4444',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
  },
});
