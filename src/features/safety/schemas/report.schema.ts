import { z } from 'zod';
import { ReportReason } from '../types/safety.types';

export const reportSchema = z
  .object({
    reason: z.enum([
      'harassment',
      'inappropriate_language',
      'sexual_content',
      'hate_or_discrimination',
      'spam_or_scam',
      'fake_profile',
      'underage_concern',
      'unsafe_behavior',
      'other',
    ]),
    details: z
      .string()
      .max(1000, 'Details cannot exceed 1000 characters.')
      .trim()
      .optional()
      .or(z.literal('')),
  })
  .refine(
    (data) => {
      if (data.reason === 'other') {
        return !!data.details && data.details.length > 0;
      }
      return true;
    },
    {
      message: 'Please provide details when selecting Other.',
      path: ['details'],
    },
  );

export type ReportFormData = z.infer<typeof reportSchema>;
