import { useQuery } from '@tanstack/react-query';
import { SafetyService } from '../services/safety.service';

export function useBlockedUsers() {
  return useQuery({
    queryKey: ['blocked-users'],
    queryFn: () => SafetyService.getBlockedUsers(),
  });
}
