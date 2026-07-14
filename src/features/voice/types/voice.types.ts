export interface LiveKitTokenResponse {
  success: boolean;
  serverUrl: string;
  participantToken: string;
  roomName: string;
  sessionSummary: {
    id: string;
    status: 'waiting' | 'active' | 'completed' | 'abandoned' | 'no_show';
    scheduledDurationSeconds: number;
  };
}

export type VoiceConnectionState =
  | 'idle'
  | 'requesting_token'
  | 'connecting'
  | 'connected'
  | 'disconnecting'
  | 'disconnected'
  | 'error';

export interface VoiceCallProps {
  sessionId: string;
  partner: {
    id: string;
    display_name: string | null;
    avatar_url: string | null;
    english_level: string | null;
  };
  onLeaveSession: () => void;
}
