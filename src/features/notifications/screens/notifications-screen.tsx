import React, { useEffect, useCallback } from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
import { useNotifications } from '../hooks/use-notifications';
import {
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
} from '../hooks/use-mark-notification-read';
import { NotificationCard } from '../components/notification-card';
import { EmptyNotificationsState } from '../components/empty-notifications-state';
import { AppNotification } from '../types/notifications.types';
import { Button } from '@/ui/button';
import { useNavigation, useRouter } from 'expo-router';

export function NotificationsScreen() {
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, refetch, isLoading } =
    useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const router = useRouter();
  const navigation = useNavigation();

  // Mark all read button in header
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Button
          variant="ghost"
          title="Mark all read"
          onPress={() => markAllRead.mutate()}
          disabled={markAllRead.isPending || !data?.pages[0]?.length}
        />
      ),
    });
  }, [navigation, markAllRead.isPending, markAllRead.mutate, data]);

  const handlePress = useCallback(
    (notification: AppNotification) => {
      if (!notification.readAt) {
        markRead.mutate(notification.id);
      }

      // Depending on type, navigate to relevant screen
      if (notification.type === 'match_request_received') {
        router.push('/(app)'); // Will show incoming request modal
      } else if (
        notification.type === 'account_restricted' ||
        notification.type === 'moderation_warning'
      ) {
        router.push('/(app)/account-restricted');
      }
    },
    [markRead, router],
  );

  const notifications = data?.pages.flat() || [];

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <NotificationCard notification={item} onPress={handlePress} />}
        contentContainerStyle={notifications.length === 0 ? styles.emptyList : styles.list}
        ListEmptyComponent={<EmptyNotificationsState />}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          isFetchingNextPage ? (
            <ActivityIndicator style={styles.footerLoader} color="#007AFF" />
          ) : null
        }
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingVertical: 12,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  footerLoader: {
    paddingVertical: 20,
  },
});
