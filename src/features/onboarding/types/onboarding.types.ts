import type { Database } from '@/types/database.types';

export type EnglishLevel = 'beginner' | 'intermediate' | 'advanced';

export type LearningGoalRow = Database['public']['Tables']['learning_goals']['Row'];
export type InterestRow = Database['public']['Tables']['interests']['Row'];

export interface LearningGoal {
  id: string;
  label: string;
  isActive: boolean;
  sortOrder: number;
}

export interface InterestTopic {
  id: string;
  label: string;
  isActive: boolean;
  sortOrder: number;
}

export interface OnboardingFormData {
  displayName: string;
  countryCode: string;
  nativeLanguage: string;
  englishLevel: EnglishLevel | null;
  goalIds: string[];
  interestIds: string[];
  avatarUri: string | null;
}

export interface CompleteOnboardingPayload {
  displayName: string;
  countryCode: string;
  nativeLanguage: string;
  englishLevel: EnglishLevel;
  avatarUrl?: string | null | undefined;
  goalIds: string[];
  interestIds: string[];
}
