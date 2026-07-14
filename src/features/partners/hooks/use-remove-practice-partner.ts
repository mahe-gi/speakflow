import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PartnersService } from '../services/partners.service';
import { RemovePartnerPayload } from '../types/partners.types';
import { PRACTICE_PARTNERS_QUERY_KEY } from './use-practice-partners';

export function useRemovePracticePartner() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: RemovePartnerPayload) => PartnersService.removePracticePartner(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PRACTICE_PARTNERS_QUERY_KEY });
    },
  });
}
