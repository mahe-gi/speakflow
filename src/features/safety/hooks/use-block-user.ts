import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SafetyService } from '../services/safety.service';

export function useBlockUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => SafetyService.blockUser(userId),
    onSuccess: () => {
      // Invalidate relevant queries (partners, matching, blocked users)
      queryClient.invalidateQueries({ queryKey: ['practice-partners'] });
      queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
      queryClient.invalidateQueries({ queryKey: ['pending-match-request'] });
    },
  });
}
