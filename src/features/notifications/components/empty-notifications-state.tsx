import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
export function EmptyNotificationsState() {
  return (
    <View style={styles.container}>
      <Text style={styles.icon}>🔕</Text>
      <Text style={styles.title}>No Notifications Yet</Text>
      <Text style={styles.subtitle}>
        When you get match requests, session updates, or moderation alerts, they will appear here.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    minHeight: 400,
  },
  icon: {
    fontSize: 64,
    marginBottom: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
  },
});
