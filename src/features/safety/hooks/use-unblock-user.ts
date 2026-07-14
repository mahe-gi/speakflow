import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SafetyService } from '../services/safety.service';

export function useUnblockUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (userId: string) => SafetyService.unblockUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
    },
  });
}
