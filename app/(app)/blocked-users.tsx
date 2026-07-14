import React from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { useBlockedUsers } from '@/features/safety';
import { BlockedUserCard } from '@/features/safety';
import { Stack } from 'expo-router';
import { InlineMessage } from '@/ui/inline-message';
import { mapError } from '@/utils/error-mapper';

export default function BlockedUsersScreen() {
  const { data: blockedUsers, isLoading, error } = useBlockedUsers();

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Blocked Users',
          headerStyle: { backgroundColor: '#121212' },
          headerTintColor: '#FFF',
        }}
      />

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#FFF" />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <InlineMessage type="error" message={mapError(error).message} />
        </View>
      ) : blockedUsers?.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>You haven't blocked anyone.</Text>
        </View>
      ) : (
        <FlatList
          data={blockedUsers}
          keyExtractor={(item) => item.blocked_user_id}
          renderItem={({ item }) => <BlockedUserCard user={item} />}
          contentContainerStyle={styles.list}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 16,
    color: '#888',
  },
  list: {
    padding: 16,
  },
});
