import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NotificationsService } from '../services/notifications.service';
import { useAuth } from '@/features/auth/hooks/use-auth';

export function useMarkNotificationRead() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => NotificationsService.markNotificationRead(id),
    onSuccess: () => {
      if (user) {
        queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
        queryClient.invalidateQueries({ queryKey: ['unread_notifications', user.id] });
      }
    },
  });
}

export function useMarkAllNotificationsRead() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => NotificationsService.markAllNotificationsRead(),
    onSuccess: () => {
      if (user) {
        queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
        queryClient.invalidateQueries({ queryKey: ['unread_notifications', user.id] });
      }
    },
  });
}
