import { useQuery } from '@tanstack/react-query';
import { onboardingService } from '../services/onboarding.service';
import type { InterestTopic } from '../types/onboarding.types';

export function useInterests() {
  return useQuery<InterestTopic[], Error>({
    queryKey: ['taxonomy', 'interests'],
    queryFn: () => onboardingService.getInterests(),
    staleTime: 5 * 60 * 1000, // 5 minutes
    retry: 2,
  });
}
