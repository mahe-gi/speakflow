import { useQuery } from '@tanstack/react-query';
import { onboardingService } from '../services/onboarding.service';
import type { LearningGoal } from '../types/onboarding.types';

export function useLearningGoals() {
  return useQuery<LearningGoal[], Error>({
    queryKey: ['taxonomy', 'learning_goals'],
    queryFn: () => onboardingService.getLearningGoals(),
    staleTime: 5 * 60 * 1000, // 5 minutes
    retry: 2,
  });
}
