import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from '@/core/providers/auth-provider';
import { getSupabaseClient } from '@/services/supabase/client';
import { matchingService, type WaitingSessionState } from '../services/matching.service';
import { mapError } from '@/utils/error-mapper';
import type { RespondMatchResult } from '../types/matching.types';

export function useRespondToRequest() {
  const { session } = useAuthContext();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();

  const [responseError, setResponseError] = useState<string | null>(null);

  // Query waiting session state
  const {
    data: waitingSession = null,
    isLoading: isLoadingSession,
    refetch: refetchWaitingSession,
  } = useQuery<WaitingSessionState | null, Error>({
    queryKey: ['waiting-session', userId],
    queryFn: () => (userId ? matchingService.getWaitingSession(userId) : Promise.resolve(null)),
    enabled: Boolean(userId),
    refetchInterval: (query) => (query.state.data ? 5000 : false),
  });

  // Realtime subscription for sessions involving current user
  useEffect(() => {
    if (!userId) return;

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`waiting-sessions-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sessions',
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['waiting-session', userId] });
          queryClient.invalidateQueries({ queryKey: ['outgoing-match-request', userId] });
          queryClient.invalidateQueries({ queryKey: ['incoming-match-request', userId] });
          queryClient.invalidateQueries({ queryKey: ['availability', userId] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  const respondMutation = useMutation<
    RespondMatchResult,
    Error,
    { matchRequestId: string; action: 'accept' | 'decline' | 'cancel' }
  >({
    mutationFn: ({ matchRequestId, action }) =>
      matchingService.respondToMatch(matchRequestId, action),
    onMutate: () => {
      setResponseError(null);
    },
    onSuccess: (data, variables) => {
      if (
        variables.action === 'accept' ||
        variables.action === 'decline' ||
        variables.action === 'cancel'
      ) {
        queryClient.invalidateQueries({ queryKey: ['incoming-match-request', userId] });
        queryClient.invalidateQueries({ queryKey: ['outgoing-match-request', userId] });
        queryClient.invalidateQueries({ queryKey: ['availability', userId] });
        if (variables.action === 'accept') {
          queryClient.invalidateQueries({ queryKey: ['waiting-session', userId] });
        }
      }
    },
    onError: (err) => {
      setResponseError(mapError(err).message);
    },
  });

  const acceptRequest = async (matchRequestId: string) => {
    await respondMutation.mutateAsync({ matchRequestId, action: 'accept' });
  };

  const declineRequest = async (matchRequestId: string) => {
    await respondMutation.mutateAsync({ matchRequestId, action: 'decline' });
  };

  const leaveWaitingSession = () => {
    // For Step 5, leaving waiting state clears the local query cache and sets user back to available/unavailable
    queryClient.setQueryData(['waiting-session', userId], null);
    queryClient.invalidateQueries({ queryKey: ['outgoing-match-request', userId] });
    queryClient.invalidateQueries({ queryKey: ['incoming-match-request', userId] });
    matchingService.setAvailability('available').catch(() => {});
    queryClient.invalidateQueries({ queryKey: ['availability', userId] });
  };

  return {
    waitingSession,
    isLoadingSession,
    isResponding: respondMutation.isPending,
    responseError,
    acceptRequest,
    declineRequest,
    leaveWaitingSession,
    refetchWaitingSession,
    clearResponseError: () => setResponseError(null),
  };
}
