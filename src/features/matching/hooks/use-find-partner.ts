import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from '@/core/providers/auth-provider';
import { getSupabaseClient } from '@/services/supabase/client';
import { matchingService, type OutgoingRequestState } from '../services/matching.service';
import type { RequestMatchResult } from '../types/matching.types';
import { mapError } from '@/utils/error-mapper';

export function useFindPartner() {
  const { session } = useAuthContext();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();

  const [searchError, setSearchError] = useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);

  // Query existing active outgoing request if any
  const {
    data: outgoingState = null,
    isLoading: isCheckingExisting,
    refetch: refetchOutgoing,
  } = useQuery<OutgoingRequestState | null, Error>({
    queryKey: ['outgoing-match-request', userId],
    queryFn: () =>
      userId ? matchingService.getActiveOutgoingRequest(userId) : Promise.resolve(null),
    enabled: Boolean(userId),
    refetchInterval: (query) => {
      // Refetch periodically while pending to catch expiration or status updates safely
      return query.state.data?.matchRequest.status === 'pending' ? 3000 : false;
    },
  });

  // Calculate countdown seconds
  useEffect(() => {
    if (!outgoingState || outgoingState.matchRequest.status !== 'pending') {
      const timer = setTimeout(() => setSecondsRemaining(0), 0);
      return () => clearTimeout(timer);
    }

    const updateCountdown = () => {
      const expiresAt = new Date(outgoingState.matchRequest.expires_at).getTime();
      const diff = Math.ceil((expiresAt - Date.now()) / 1000);
      if (diff <= 0) {
        setSecondsRemaining(0);
        refetchOutgoing();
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
  }, [outgoingState, refetchOutgoing]);

  // Realtime subscription for active outgoing request status changes
  useEffect(() => {
    const requestId = outgoingState?.matchRequest.id;
    if (!requestId) return;

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`outgoing-request-${requestId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'match_requests',
          filter: `id=eq.${requestId}`,
        },
        (payload) => {
          const updatedRow = payload.new as { status: string };
          if (updatedRow && updatedRow.status !== 'pending') {
            queryClient.invalidateQueries({ queryKey: ['outgoing-match-request', userId] });
            queryClient.invalidateQueries({ queryKey: ['waiting-session', userId] });
            queryClient.invalidateQueries({ queryKey: ['availability', userId] });
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [outgoingState?.matchRequest.id, userId, queryClient]);

  const findPartnerMutation = useMutation<RequestMatchResult, Error>({
    mutationFn: () => matchingService.requestMatch(),
    onMutate: () => {
      setSearchError(null);
    },
    onSuccess: (data) => {
      if (data.success && data.matchRequest && data.targetUser) {
        queryClient.setQueryData(['outgoing-match-request', userId], {
          matchRequest: data.matchRequest,
          targetUser: data.targetUser,
        });
      }
    },
    onError: (err) => {
      setSearchError(mapError(err).message);
    },
  });

  const cancelMutation = useMutation<void, Error, string>({
    mutationFn: async (matchRequestId: string) => {
      await matchingService.respondToMatch(matchRequestId, 'cancel');
    },
    onSuccess: () => {
      queryClient.setQueryData(['outgoing-match-request', userId], null);
      queryClient.invalidateQueries({ queryKey: ['availability', userId] });
    },
  });

  const cancelSearch = useCallback(async () => {
    if (outgoingState?.matchRequest.id) {
      await cancelMutation.mutateAsync(outgoingState.matchRequest.id).catch(() => {
        // Safe catch
      });
    } else {
      queryClient.setQueryData(['outgoing-match-request', userId], null);
    }
  }, [outgoingState, cancelMutation, queryClient, userId]);

  const clearSearchError = useCallback(() => {
    setSearchError(null);
  }, []);

  return {
    outgoingState,
    isSearching:
      findPartnerMutation.isPending ||
      (outgoingState?.matchRequest.status === 'pending' && secondsRemaining > 0),
    isCheckingExisting,
    isCancelling: cancelMutation.isPending,
    searchError,
    secondsRemaining,
    findPartner: () => findPartnerMutation.mutate(),
    cancelSearch,
    clearSearchError,
    refetchOutgoing,
  };
}
