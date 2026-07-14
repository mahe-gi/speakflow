import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import type { AvailabilityStatus } from '../types/matching.types';

interface FindPartnerButtonProps {
  status: AvailabilityStatus;
  isSearching: boolean;
  onPress: () => void;
  onboardingCompleted?: boolean;
}

export function FindPartnerButton({
  status,
  isSearching,
  onPress,
  onboardingCompleted = true,
}: FindPartnerButtonProps) {
  const isAvailable = status === 'available';
  const isDisabled = !isAvailable || !onboardingCompleted || isSearching;

  let guidanceText = '';
  if (!onboardingCompleted) {
    guidanceText = 'Please complete profile onboarding to find a practice partner.';
  } else if (!isAvailable) {
    guidanceText = 'Set your status to online above to start matching with practice partners.';
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[styles.button, isDisabled && styles.buttonDisabled]}
        onPress={onPress}
        disabled={isDisabled}
        activeOpacity={0.8}
      >
        {isSearching ? (
          <View style={styles.contentRow}>
            <ActivityIndicator size="small" color="#FFFFFF" style={styles.loader} />
            <Text style={styles.buttonText}>Searching for Partner...</Text>
          </View>
        ) : (
          <Text style={styles.buttonText}>Find Practice Partner</Text>
        )}
      </TouchableOpacity>

      {Boolean(guidanceText) && <Text style={styles.guidanceText}>{guidanceText}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 12,
  },
  button: {
    backgroundColor: '#3B82F6',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonDisabled: {
    backgroundColor: '#334155',
    shadowOpacity: 0,
    elevation: 0,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loader: {
    marginRight: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  guidanceText: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 10,
    paddingHorizontal: 16,
  },
});
