import { z } from 'zod';

export const profileIdentitySchema = z.object({
  displayName: z
    .string({ required_error: 'Display name is required.' })
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(40, 'Display name cannot exceed 40 characters.'),
  countryCode: z
    .string({ required_error: 'Please select a country.' })
    .trim()
    .min(2, 'Country selection is required.')
    .max(50, 'Country selection is too long.'),
});

export const nativeLanguageSchema = z.object({
  nativeLanguage: z
    .string({ required_error: 'Please select your native language.' })
    .trim()
    .min(2, 'Please select a valid native language.')
    .max(50, 'Native language selection is too long.'),
});

export const englishLevelSchema = z.object({
  englishLevel: z.enum(['beginner', 'intermediate', 'advanced'], {
    required_error: 'Please select your English proficiency level.',
  }),
});

export const goalsSelectionSchema = z.object({
  goalIds: z
    .array(z.string().min(1))
    .min(1, 'Please select at least 1 learning goal.')
    .max(3, 'You can select up to 3 learning goals.'),
});

export const interestsSelectionSchema = z.object({
  interestIds: z
    .array(z.string().min(1))
    .min(2, 'Please select at least 2 topics of interest.')
    .max(5, 'You can select up to 5 topics of interest.'),
});

export const completeOnboardingPayloadSchema = z.object({
  displayName: z.string().trim().min(2).max(40),
  countryCode: z.string().trim().min(2).max(50),
  nativeLanguage: z.string().trim().min(2).max(50),
  englishLevel: z.enum(['beginner', 'intermediate', 'advanced']),
  avatarUrl: z.string().trim().nullable().optional(),
  goalIds: z.array(z.string()).min(1).max(3),
  interestIds: z.array(z.string()).min(2).max(5),
});

export type ProfileIdentityInput = z.infer<typeof profileIdentitySchema>;
export type NativeLanguageInput = z.infer<typeof nativeLanguageSchema>;
export type EnglishLevelInput = z.infer<typeof englishLevelSchema>;
export type GoalsSelectionInput = z.infer<typeof goalsSelectionSchema>;
export type InterestsSelectionInput = z.infer<typeof interestsSelectionSchema>;
export type CompleteOnboardingPayloadInput = z.infer<typeof completeOnboardingPayloadSchema>;
