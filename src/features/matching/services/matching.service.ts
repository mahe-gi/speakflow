import { getSupabaseClient } from '@/services/supabase/client';
import type {
  AvailabilityStatus,
  RequestMatchResult,
  RespondMatchResult,
  MatchRequestSummary,
  PartnerSummary,
  SessionSummary,
} from '../types/matching.types';

export interface OutgoingRequestState {
  matchRequest: MatchRequestSummary;
  targetUser: PartnerSummary;
}

export interface IncomingRequestState {
  matchRequest: MatchRequestSummary;
  requesterUser: PartnerSummary;
}

export interface WaitingSessionState {
  session: SessionSummary;
  partner: PartnerSummary;
}

export const matchingService = {
  async setAvailability(status: AvailabilityStatus): Promise<AvailabilityStatus> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('set_my_availability', {
      p_status: status,
    });

    if (error) {
      throw new Error(error.message || 'Failed to update availability status');
    }
    return (data as AvailabilityStatus) || status;
  },

  async requestMatch(): Promise<RequestMatchResult> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<RequestMatchResult>('request-match', {
      method: 'POST',
    });

    if (error) {
      throw new Error(error.message || 'Error communicating with request-match Edge Function');
    }
    if (data && !data.success) {
      throw new Error(data.error || 'Match request failed');
    }
    return data as RequestMatchResult;
  },

  async respondToMatch(
    matchRequestId: string,
    action: 'accept' | 'decline' | 'cancel',
  ): Promise<RespondMatchResult> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<RespondMatchResult>('respond-match', {
      method: 'POST',
      body: { matchRequestId, action },
    });

    if (error) {
      throw new Error(error.message || 'Error communicating with respond-match Edge Function');
    }
    if (data && !data.success) {
      throw new Error(data.error || data.reason || 'Failed to respond to match request');
    }
    return data as RespondMatchResult;
  },

  async getActiveOutgoingRequest(userId: string): Promise<OutgoingRequestState | null> {
    const supabase = getSupabaseClient();
    const now = new Date().toISOString();

    const { data: requestData, error: reqError } = await supabase
      .from('match_requests')
      .select('*')
      .eq('requester_id', userId)
      .eq('status', 'pending')
      .gt('expires_at', now)
      .maybeSingle();

    if (reqError || !requestData) {
      return null;
    }

    const { data: targetData } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url, english_level')
      .eq('id', requestData.target_id)
      .maybeSingle();

    if (!targetData) {
      return null;
    }

    return {
      matchRequest: {
        id: requestData.id,
        status: requestData.status as 'pending',
        expires_at: requestData.expires_at,
        requester_id: requestData.requester_id,
        target_id: requestData.target_id,
      },
      targetUser: {
        id: targetData.id,
        display_name: targetData.display_name,
        avatar_url: targetData.avatar_url,
        english_level: targetData.english_level,
      },
    };
  },

  async getActiveIncomingRequest(userId: string): Promise<IncomingRequestState | null> {
    const supabase = getSupabaseClient();
    const now = new Date().toISOString();

    const { data: requestData, error: reqError } = await supabase
      .from('match_requests')
      .select('*')
      .eq('target_id', userId)
      .eq('status', 'pending')
      .gt('expires_at', now)
      .maybeSingle();

    if (reqError || !requestData) {
      return null;
    }

    const { data: requesterData } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url, english_level')
      .eq('id', requestData.requester_id)
      .maybeSingle();

    if (!requesterData) {
      return null;
    }

    return {
      matchRequest: {
        id: requestData.id,
        status: requestData.status as 'pending',
        expires_at: requestData.expires_at,
        requester_id: requestData.requester_id,
        target_id: requestData.target_id,
      },
      requesterUser: {
        id: requesterData.id,
        display_name: requesterData.display_name,
        avatar_url: requesterData.avatar_url,
        english_level: requesterData.english_level,
      },
    };
  },

  async getWaitingSession(userId: string): Promise<WaitingSessionState | null> {
    const supabase = getSupabaseClient();

    const { data: myParticipant, error: partError } = await supabase
      .from('session_participants')
      .select('session_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (partError || !myParticipant) {
      return null;
    }

    const { data: sessionData, error: sessError } = await supabase
      .from('sessions')
      .select('*')
      .eq('id', myParticipant.session_id)
      .in('status', ['waiting', 'active'])
      .maybeSingle();

    if (sessError || !sessionData) {
      return null;
    }

    const { data: partnerParticipant } = await supabase
      .from('session_participants')
      .select('user_id')
      .eq('session_id', sessionData.id)
      .neq('user_id', userId)
      .maybeSingle();

    if (!partnerParticipant) {
      return null;
    }

    const { data: partnerProfile } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url, english_level')
      .eq('id', partnerParticipant.user_id)
      .maybeSingle();

    if (!partnerProfile) {
      return null;
    }

    return {
      session: {
        id: sessionData.id,
        status: sessionData.status,
        scheduled_duration_seconds: sessionData.scheduled_duration_seconds,
      },
      partner: {
        id: partnerProfile.id,
        display_name: partnerProfile.display_name,
        avatar_url: partnerProfile.avatar_url,
        english_level: partnerProfile.english_level,
      },
    };
  },
};
