import { useLocalSearchParams } from 'expo-router';
import { SessionSummaryScreen } from '@/features/feedback';

export default function SessionSummaryRoute() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();

  // Simple validation of UUID structure could be added here,
  // but the server RPC strictly validates it anyway.
  if (!sessionId) {
    return null;
  }

  return <SessionSummaryScreen sessionId={sessionId} />;
}
