import { useQuery } from '@tanstack/react-query';
import { NotificationsService } from '../services/notifications.service';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useEffect } from 'react';
import { supabase } from '@/services/supabase/client';
import { useQueryClient } from '@tanstack/react-query';

export function useUnreadNotificationCount() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['unread_notifications', user?.id],
    queryFn: () => NotificationsService.getUnreadCount(),
    enabled: !!user,
  });

  useEffect(() => {
    if (!user) return;

    const subscription = supabase
      .channel('unread_notifications_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['unread_notifications', user.id] });
          queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [user, queryClient]);

  return query;
}
