import { useQuery } from '@tanstack/react-query';
import { FeedbackService } from '../services/feedback.service';

export function useSessionSummary(sessionId: string) {
  return useQuery({
    queryKey: ['session_summary', sessionId],
    queryFn: () => FeedbackService.getSessionSummary(sessionId),
    enabled: !!sessionId,
    retry: 2, // bounded retry for transient errors
  });
}
