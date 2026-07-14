import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from '@/core/providers/auth-provider';
import { getSupabaseClient } from '@/services/supabase/client';
import { matchingService, type IncomingRequestState } from '../services/matching.service';

export function useIncomingRequests() {
  const { session } = useAuthContext();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();

  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);

  const {
    data: incomingState = null,
    isLoading,
    refetch,
  } = useQuery<IncomingRequestState | null, Error>({
    queryKey: ['incoming-match-request', userId],
    queryFn: () =>
      userId ? matchingService.getActiveIncomingRequest(userId) : Promise.resolve(null),
    enabled: Boolean(userId),
    refetchInterval: (query) => {
      return query.state.data?.matchRequest.status === 'pending' ? 3000 : false;
    },
  });

  // Calculate countdown seconds
  useEffect(() => {
    if (!incomingState || incomingState.matchRequest.status !== 'pending') {
      const timer = setTimeout(() => setSecondsRemaining(0), 0);
      return () => clearTimeout(timer);
    }

    const updateCountdown = () => {
      const expiresAt = new Date(incomingState.matchRequest.expires_at).getTime();
      const diff = Math.ceil((expiresAt - Date.now()) / 1000);
      if (diff <= 0) {
        setSecondsRemaining(0);
        refetch();
      } else {
        setSecondsRemaining(diff);
      }
    };

    const initialTimer = setTimeout(updateCountdown, 0);
    const interval = setInterval(updateCountdown, 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [incomingState, refetch]);

  // Realtime subscription for incoming requests targeted to current user
  useEffect(() => {
    if (!userId) return;

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`incoming-requests-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'match_requests',
          filter: `target_id=eq.${userId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['incoming-match-request', userId] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  const dismissIncoming = () => {
    queryClient.setQueryData(['incoming-match-request', userId], null);
  };

  return {
    incomingState: secondsRemaining > 0 ? incomingState : null,
    isLoading,
    secondsRemaining,
    refetch,
    dismissIncoming,
  };
}
