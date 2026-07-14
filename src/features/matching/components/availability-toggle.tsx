import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import type { AvailabilityStatus } from '../types/matching.types';

interface AvailabilityToggleProps {
  status: AvailabilityStatus;
  isLoading: boolean;
  isUpdating: boolean;
  onToggle: () => void;
  disabled?: boolean;
}

export function AvailabilityToggle({
  status,
  isLoading,
  isUpdating,
  onToggle,
  disabled = false,
}: AvailabilityToggleProps) {
  const isAvailable = status === 'available';

  return (
    <View style={styles.container}>
      <View style={styles.infoContainer}>
        <View
          style={[styles.statusDot, isAvailable ? styles.dotAvailable : styles.dotUnavailable]}
        />
        <View>
          <Text style={styles.title}>Practice Availability</Text>
          <Text style={styles.subtitle}>
            {isAvailable
              ? 'You are online and visible to practice partners'
              : 'You are currently hidden from matching'}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[
          styles.toggleButton,
          isAvailable ? styles.buttonAvailable : styles.buttonUnavailable,
          (disabled || isLoading || isUpdating) && styles.buttonDisabled,
        ]}
        onPress={onToggle}
        disabled={disabled || isLoading || isUpdating}
        activeOpacity={0.8}
      >
        {isLoading || isUpdating ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={styles.buttonText}>{isAvailable ? 'Go Offline' : 'Go Online'}</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 20,
  },
  infoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 12,
  },
  dotAvailable: {
    backgroundColor: '#10B981',
  },
  dotUnavailable: {
    backgroundColor: '#64748B',
  },
  title: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 12,
  },
  toggleButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    minWidth: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonAvailable: {
    backgroundColor: '#EF4444',
  },
  buttonUnavailable: {
    backgroundColor: '#10B981',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
