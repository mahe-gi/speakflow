import { Database } from '@/types/database.types';

export type ReportReason =
  | 'harassment'
  | 'inappropriate_language'
  | 'sexual_content'
  | 'hate_or_discrimination'
  | 'spam_or_scam'
  | 'fake_profile'
  | 'underage_concern'
  | 'unsafe_behavior'
  | 'other';

export interface SubmitReportPayload {
  reportedUserId: string;
  sessionId?: string | null;
  reason: ReportReason;
  details?: string | null;
}

export interface SubmitReportResponse {
  report_id: string;
  submitted: boolean;
}

export interface BlockedUser {
  blocked_user_id: string;
  display_name: string;
  avatar_url: string;
  english_level: string;
  blocked_at: string;
}
