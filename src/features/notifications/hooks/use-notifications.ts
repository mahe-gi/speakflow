import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { NotificationsService } from '../services/notifications.service';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useEffect } from 'react';
import { supabase } from '@/services/supabase/client';

export function useNotifications() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useInfiniteQuery({
    queryKey: ['notifications', user?.id],
    queryFn: ({ pageParam }) => NotificationsService.getMyNotifications(30, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => {
      if (lastPage.length < 30) return undefined;
      return lastPage[lastPage.length - 1]?.createdAt;
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (!user) return;

    const subscription = supabase
      .channel('notifications_changes')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
          queryClient.invalidateQueries({ queryKey: ['unread_notifications', user.id] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [user, queryClient]);

  return query;
}
