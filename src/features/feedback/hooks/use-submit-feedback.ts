import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FeedbackService } from '../services/feedback.service';
import { SubmitFeedbackPayload } from '../types/feedback.types';

export function useSubmitFeedback(sessionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SubmitFeedbackPayload) => FeedbackService.submitFeedback(payload),
    onSuccess: () => {
      // Invalidate the session summary so it correctly fetches that feedback was submitted
      queryClient.invalidateQueries({ queryKey: ['session_summary', sessionId] });
    },
  });
}
