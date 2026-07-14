import { z } from 'zod';

export const feedbackSchema = z.object({
  sessionId: z.string().uuid('Invalid session ID'),
  wasHelpful: z.boolean({ required_error: 'Please answer if the conversation was helpful.' }),
  practiceAgain: z.boolean({
    required_error: 'Please answer if you would practice with this person again.',
  }),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  technicalIssue: z.boolean().default(false),
  comment: z.string().max(500, 'Comment must not exceed 500 characters').nullable().optional(),
});

export type FeedbackFormValues = z.infer<typeof feedbackSchema>;
