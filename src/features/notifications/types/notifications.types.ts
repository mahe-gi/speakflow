import { Database } from '@/types/database.types';

export type NotificationType =
  | 'match_request_received'
  | 'match_accepted'
  | 'match_declined'
  | 'match_cancelled'
  | 'match_expired'
  | 'practice_partner_request'
  | 'practice_partner_accepted'
  | 'moderation_warning'
  | 'account_restricted';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  data: any;
  readAt: string | null;
  createdAt: string;
}
