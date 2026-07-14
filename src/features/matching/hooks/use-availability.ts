import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from '@/core/providers/auth-provider';
import { getSupabaseClient } from '@/services/supabase/client';
import { matchingService } from '../services/matching.service';
import type { AvailabilityStatus } from '../types/matching.types';

export function useAvailability() {
  const { session } = useAuthContext();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();

  const {
    data: availabilityStatus = 'unavailable',
    isLoading,
    error,
  } = useQuery<AvailabilityStatus, Error>({
    queryKey: ['availability', userId],
    queryFn: async () => {
      if (!userId) return 'unavailable';
      const supabase = getSupabaseClient();
      const { data, error: fetchErr } = await supabase
        .from('profiles')
        .select('availability_status')
        .eq('id', userId)
        .maybeSingle();

      if (fetchErr || !data) return 'unavailable';
      return (data.availability_status as AvailabilityStatus) || 'unavailable';
    },
    enabled: Boolean(userId),
    staleTime: 1000 * 30,
  });

  const mutation = useMutation<AvailabilityStatus, Error, AvailabilityStatus>({
    mutationFn: (newStatus: AvailabilityStatus) => matchingService.setAvailability(newStatus),
    onSuccess: (newStatus) => {
      queryClient.setQueryData(['availability', userId], newStatus);
      queryClient.invalidateQueries({ queryKey: ['profile', userId] });
    },
  });

  // Best-effort set unavailable when transitioning to background
  useEffect(() => {
    if (!userId || availabilityStatus !== 'available') return;

    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'background' || nextAppState === 'inactive') {
        matchingService.setAvailability('unavailable').catch(() => {
          // Best-effort silent catch
        });
        queryClient.setQueryData(['availability', userId], 'unavailable');
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
    };
  }, [userId, availabilityStatus, queryClient]);

  const toggleAvailability = () => {
    const next = availabilityStatus === 'available' ? 'unavailable' : 'available';
    mutation.mutate(next);
  };

  return {
    availabilityStatus,
    isLoading,
    error: error || mutation.error,
    isUpdating: mutation.isPending,
    toggleAvailability,
    setAvailability: (status: AvailabilityStatus) => mutation.mutate(status),
  };
}
