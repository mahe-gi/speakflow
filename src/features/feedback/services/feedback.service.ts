import { supabase } from '@/services/supabase/client';
import { SessionSummary, SubmitFeedbackPayload } from '../types/feedback.types';

export class FeedbackService {
  static async getSessionSummary(sessionId: string): Promise<SessionSummary> {
    const { data, error } = await supabase.rpc('get_my_session_summary', {
      p_session_id: sessionId,
    });

    if (error) {
      throw new Error(error.message);
    }

    if (!data) {
      throw new Error('Session not found or not finalized');
    }

    // Explicitly mapping from snake_case postgres result to camelCase Typescript interface
    // to ensure type safety, even though Supabase types might be inferred differently.
    const result: any = data;

    return {
      sessionId: result.session_id,
      sessionStatus: result.session_status,
      actualDurationSeconds: result.actual_duration_seconds,
      startedAt: result.started_at,
      endedAt: result.ended_at,
      partnerDisplayName: result.partner_display_name,
      partnerAvatarUrl: result.partner_avatar_url,
      partnerEnglishLevel: result.partner_english_level,
      partnerId: result.partner_id,
      currentUserFeedbackSubmitted: result.current_user_feedback_submitted,
    };
  }

  static async submitFeedback(
    payload: SubmitFeedbackPayload,
  ): Promise<'submitted' | 'already_submitted'> {
    const { data, error } = await supabase.rpc('submit_session_feedback', {
      p_session_id: payload.sessionId,
      p_was_helpful: payload.wasHelpful,
      p_practice_again: payload.practiceAgain,
      p_technical_issue: payload.technicalIssue ?? false,
      ...(payload.rating != null ? { p_rating: payload.rating } : {}),
      ...(payload.comment ? { p_comment: payload.comment } : {}),
    });

    if (error) {
      throw new Error(error.message);
    }

    return data as 'submitted' | 'already_submitted';
  }
}
