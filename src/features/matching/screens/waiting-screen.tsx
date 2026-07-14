import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView } from 'react-native';
import type { PartnerSummary, SessionSummary } from '../types/matching.types';

interface WaitingScreenProps {
  session: SessionSummary;
  partner: PartnerSummary;
  onLeave: () => void;
}

export function WaitingScreen({ partner, onLeave }: WaitingScreenProps) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.badgeContainer}>
            <Text style={styles.badgeText}>SESSION WAITING STATE</Text>
          </View>

          <Text style={styles.title}>Partner Found & Accepted!</Text>

          <View style={styles.partnerCard}>
            <Text style={styles.partnerLabel}>Your Speaking Partner:</Text>
            <Text style={styles.partnerName}>{partner.display_name || 'English Learner'}</Text>
            <View style={styles.levelBadge}>
              <Text style={styles.levelText}>{partner.english_level || 'English Learner'}</Text>
            </View>
          </View>

          <View style={styles.noticeBox}>
            <Text style={styles.noticeTitle}>Step 5 Foundation Complete</Text>
            <Text style={styles.noticeText}>
              Your practice session is ready. Voice calling will be added next.
            </Text>
          </View>

          <TouchableOpacity style={styles.leaveButton} onPress={onLeave} activeOpacity={0.8}>
            <Text style={styles.leaveButtonText}>Return to Lobby</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  badgeContainer: {
    backgroundColor: '#10B98120',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#10B981',
    marginBottom: 16,
  },
  badgeText: {
    color: '#34D399',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 20,
    textAlign: 'center',
  },
  partnerCard: {
    backgroundColor: '#0F172A',
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
    width: '100%',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#334155',
  },
  partnerLabel: {
    color: '#94A3B8',
    fontSize: 13,
    marginBottom: 6,
  },
  partnerName: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  levelBadge: {
    backgroundColor: '#3B82F620',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  levelText: {
    color: '#60A5FA',
    fontSize: 13,
    fontWeight: '600',
  },
  noticeBox: {
    backgroundColor: '#33415550',
    padding: 16,
    borderRadius: 14,
    width: '100%',
    marginBottom: 24,
    borderLeftWidth: 4,
    borderLeftColor: '#3B82F6',
  },
  noticeTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  noticeText: {
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 20,
  },
  leaveButton: {
    backgroundColor: '#334155',
    paddingVertical: 14,
    borderRadius: 14,
    width: '100%',
    alignItems: 'center',
  },
  leaveButtonText: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '600',
  },
});
