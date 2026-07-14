import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PartnersService } from '../services/partners.service';
import { RequestPartnerSessionPayload } from '../types/partners.types';
import { useRouter } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/use-auth';

export function useRequestPartnerSession() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { user } = useAuth();

  return useMutation({
    mutationFn: (payload: RequestPartnerSessionPayload) =>
      PartnersService.requestPartnerSession(payload),
    onSuccess: (data) => {
      // Invalidate active match requests and existing matching queries
      if (user?.id) {
        queryClient.invalidateQueries({ queryKey: ['outgoing-match-request', user.id] });
      }
      queryClient.invalidateQueries({ queryKey: ['available_users'] });
      // Navigate to home to see the existing outgoing request UI
      router.push('/');
    },
  });
}
