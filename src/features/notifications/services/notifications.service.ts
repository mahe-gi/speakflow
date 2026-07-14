import { supabase } from '@/services/supabase/client';
import type { AppNotification, NotificationType } from '../types/notifications.types';

export class NotificationsService {
  static async getMyNotifications(limit = 30, before?: string): Promise<AppNotification[]> {
    const rpcArgs: any = {
      p_limit: limit,
    };
    if (before) rpcArgs.p_before = before;

    const { data, error } = await supabase.rpc('get_my_notifications', rpcArgs);

    if (error) {
      throw new Error('Failed to load notifications: ' + error.message);
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      type: row.type as NotificationType,
      title: row.title,
      message: row.message,
      data: row.data,
      readAt: row.read_at,
      createdAt: row.created_at,
    }));
  }

  static async getUnreadCount(): Promise<number> {
    const { data, error } = await supabase.rpc('get_my_unread_notification_count');

    if (error) {
      throw new Error('Failed to load unread count: ' + error.message);
    }

    return data || 0;
  }

  static async markNotificationRead(id: string): Promise<void> {
    const { error } = await supabase.rpc('mark_notification_read', { p_notification_id: id });
    if (error) {
      throw new Error('Failed to mark read: ' + error.message);
    }
  }

  static async markAllNotificationsRead(): Promise<void> {
    const { error } = await supabase.rpc('mark_all_notifications_read');
    if (error) {
      throw new Error('Failed to mark all read: ' + error.message);
    }
  }
}
