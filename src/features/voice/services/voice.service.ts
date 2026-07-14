import { getSupabaseClient } from '@/services/supabase/client';
import type { LiveKitTokenResponse } from '../types/voice.types';

export const voiceService = {
  async getLiveKitToken(sessionId: string): Promise<LiveKitTokenResponse> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<LiveKitTokenResponse>('livekit-token', {
      method: 'POST',
      body: { sessionId },
    });

    if (error) {
      throw new Error(error.message || 'Failed to communicate with livekit-token Edge Function');
    }
    if (data && !data.success) {
      throw new Error((data as any).error || 'Failed to generate secure LiveKit room token');
    }
    if (!data?.participantToken || !data?.serverUrl) {
      throw new Error('Received incomplete token or server URL from livekit-token Edge Function');
    }

    return data;
  },
};
