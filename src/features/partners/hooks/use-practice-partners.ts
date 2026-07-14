import { useQuery } from '@tanstack/react-query';
import { PartnersService } from '../services/partners.service';
import { useAuth } from '@/features/auth/hooks/use-auth';

export const PRACTICE_PARTNERS_QUERY_KEY = ['practice_partners'];

export function usePracticePartners() {
  const { user } = useAuth();

  return useQuery({
    queryKey: PRACTICE_PARTNERS_QUERY_KEY,
    queryFn: PartnersService.getPracticePartners,
    enabled: !!user,
    staleTime: 1000 * 60, // 1 minute
  });
}
