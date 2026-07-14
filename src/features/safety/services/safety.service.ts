import { supabase } from '@/services/supabase/client';
import { BlockedUser, SubmitReportPayload, SubmitReportResponse } from '../types/safety.types';

export class SafetyService {
  static async submitUserReport({
    reportedUserId,
    sessionId,
    reason,
    details,
  }: SubmitReportPayload): Promise<SubmitReportResponse> {
    const rpcArgs: any = {
      p_reported_user_id: reportedUserId,
      p_reason: reason,
    };
    if (sessionId) rpcArgs.p_session_id = sessionId;
    if (details) rpcArgs.p_details = details;

    const { data, error } = await supabase.rpc('submit_user_report', rpcArgs);

    if (error) {
      // Normalize error for UI
      if (error.message.includes('Unauthenticated'))
        throw new Error('You must be signed in to report.');
      if (error.message.includes('prior relationship'))
        throw new Error('Cannot report user (no prior interaction).');
      throw new Error('Failed to submit report. Please try again.');
    }

    // Explicit cast needed since JSONB return is typed loosely by Supabase generator
    return data as unknown as SubmitReportResponse;
  }

  static async blockUser(userId: string): Promise<void> {
    const { error } = await supabase.rpc('block_user', { p_user_id: userId });
    if (error) {
      if (error.message.includes('Cannot block yourself'))
        throw new Error('Cannot block yourself.');
      throw new Error('Failed to block user.');
    }
  }

  static async unblockUser(userId: string): Promise<void> {
    const { error } = await supabase.rpc('unblock_user', { p_user_id: userId });
    if (error) {
      throw new Error('Failed to unblock user.');
    }
  }

  static async getBlockedUsers(): Promise<BlockedUser[]> {
    const { data, error } = await supabase.rpc('get_my_blocked_users');
    if (error) {
      throw new Error('Failed to load blocked users.');
    }
    return (data || []) as BlockedUser[];
  }
}
