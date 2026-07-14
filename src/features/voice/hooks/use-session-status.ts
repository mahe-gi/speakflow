import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/services/supabase/client';

export function useSessionStatus(sessionId: string | null) {
  return useQuery({
    queryKey: ['session_status', sessionId],
    queryFn: async () => {
      if (!sessionId) throw new Error('No session ID');
      const { data, error } = await supabase
        .from('sessions')
        .select('status')
        .eq('id', sessionId)
        .single();

      if (error) throw new Error(error.message);
      return data.status;
    },
    enabled: Boolean(sessionId),
    refetchInterval: (query) => {
      // Poll every 3 seconds while not terminal
      const status = query.state.data;
      if (status && ['completed', 'abandoned', 'no_show', 'cancelled'].includes(status)) {
        return false;
      }
      return 3000;
    },
  });
}
