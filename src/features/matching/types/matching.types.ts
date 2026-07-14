export type AvailabilityStatus = 'available' | 'unavailable';

export type MatchRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';

export interface MatchRequestSummary {
  id: string;
  status: MatchRequestStatus;
  expires_at: string;
  requester_id: string;
  target_id: string;
}

export interface PartnerSummary {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  english_level: string | null;
}

export interface SessionSummary {
  id: string;
  status: string;
  scheduled_duration_seconds: number;
}

export interface RequestMatchResult {
  success: boolean;
  is_existing?: boolean;
  matchRequest?: MatchRequestSummary;
  targetUser?: PartnerSummary;
  error?: string;
}

export interface RespondMatchResult {
  success: boolean;
  status?: MatchRequestStatus;
  session?: SessionSummary;
  partner?: PartnerSummary;
  reason?: string;
  error?: string;
}
