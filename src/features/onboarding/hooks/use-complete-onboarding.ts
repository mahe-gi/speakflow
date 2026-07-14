import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { onboardingService, OnboardingServiceError } from '../services/onboarding.service';
import type { CompleteOnboardingPayload } from '../types/onboarding.types';

export function useCompleteOnboarding() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation<void, OnboardingServiceError, CompleteOnboardingPayload>({
    mutationFn: async (payload: CompleteOnboardingPayload) => {
      await onboardingService.completeOnboarding(payload);
    },
    onSuccess: async () => {
      // Authoritatively refetch current user profile directly from server before cache invalidation
      if (user?.id) {
        await queryClient.refetchQueries({ queryKey: ['profile', user.id] });
      }
      await queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}
