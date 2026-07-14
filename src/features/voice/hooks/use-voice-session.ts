import { useState, useEffect, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AudioSession } from '@livekit/react-native';
import { voiceService } from '../services/voice.service';
import type { LiveKitTokenResponse, VoiceConnectionState } from '../types/voice.types';

export interface UseVoiceSessionReturn {
  tokenResponse: LiveKitTokenResponse | null;
  connectionState: VoiceConnectionState;
  error: string | null;
  isSpeakerphone: boolean;
  requestToken: () => Promise<void>;
  toggleSpeakerphone: () => Promise<void>;
  handleConnected: () => void;
  handleDisconnected: () => void;
  handleError: (err: Error) => void;
  disconnect: () => Promise<void>;
}

export function useVoiceSession(sessionId: string | null): UseVoiceSessionReturn {
  const [roomConnectionState, setRoomConnectionState] = useState<
    'idle' | 'connected' | 'disconnected' | 'error'
  >('idle');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isSpeakerphone, setIsSpeakerphone] = useState<boolean>(true);

  const {
    data: tokenResponse = null,
    isLoading: isTokenLoading,
    error: tokenQueryError,
    refetch,
  } = useQuery<LiveKitTokenResponse, Error>({
    queryKey: ['livekit-token', sessionId],
    queryFn: async () => {
      if (!sessionId) {
        throw new Error('No session ID provided for token request');
      }
      try {
        await AudioSession.startAudioSession();
      } catch (err) {
        console.warn('AudioSession.startAudioSession warning during token fetch:', err);
      }
      return await voiceService.getLiveKitToken(sessionId);
    },
    enabled: Boolean(sessionId),
    staleTime: Infinity,
    retry: 1,
  });

  useEffect(() => {
    return () => {
      AudioSession.stopAudioSession().catch(() => {});
    };
  }, []);

  const requestToken = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const toggleSpeakerphone = useCallback(async () => {
    try {
      const nextState = !isSpeakerphone;
      setIsSpeakerphone(nextState);
      await AudioSession.startAudioSession();
    } catch (err) {
      console.warn('Failed to toggle speakerphone mode:', err);
    }
  }, [isSpeakerphone]);

  const handleConnected = useCallback(() => {
    setRoomConnectionState('connected');
    setRoomError(null);
  }, []);

  const handleDisconnected = useCallback(() => {
    setRoomConnectionState('disconnected');
    AudioSession.stopAudioSession().catch(() => {});
  }, []);

  const handleError = useCallback((err: Error) => {
    setRoomError(err.message || 'Error occurred during voice room connection');
    setRoomConnectionState('error');
  }, []);

  const disconnect = useCallback(async () => {
    setRoomConnectionState('disconnected');
    try {
      await AudioSession.stopAudioSession();
    } catch {}
  }, []);

  const connectionState: VoiceConnectionState = useMemo(() => {
    if (tokenQueryError || roomError) {
      return 'error';
    }
    if (roomConnectionState === 'connected') {
      return 'connected';
    }
    if (roomConnectionState === 'disconnected') {
      return 'disconnected';
    }
    if (isTokenLoading) {
      return 'requesting_token';
    }
    if (tokenResponse) {
      return 'connecting';
    }
    return 'idle';
  }, [tokenQueryError, roomError, roomConnectionState, isTokenLoading, tokenResponse]);

  const error = tokenQueryError?.message || roomError || null;

  return {
    tokenResponse,
    connectionState,
    error,
    isSpeakerphone,
    requestToken,
    toggleSpeakerphone,
    handleConnected,
    handleDisconnected,
    handleError,
    disconnect,
  };
}
