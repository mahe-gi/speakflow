import { View, Text, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { SessionSummary } from '../types/feedback.types';
import { Button } from '@/ui/button';
import { ReportUserDialog, BlockUserDialog } from '@/features/safety';
import { useState } from 'react';

interface SessionSummaryCardProps {
  summary: SessionSummary;
}

export function SessionSummaryCard({ summary }: SessionSummaryCardProps) {
  const [reportVisible, setReportVisible] = useState(false);
  const [blockVisible, setBlockVisible] = useState(false);

  const formatDuration = (seconds: number) => {
    if (seconds < 60) {
      return seconds > 0 ? `${seconds} seconds` : 'Less than one minute';
    }
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (secs === 0) return `${mins} min`;
    return `${mins} min ${secs} sec`;
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'completed':
        return 'Practice session completed';
      case 'abandoned':
        return 'Practice session ended early';
      case 'no_show':
        return 'Partner did not join';
      case 'cancelled':
        return 'Practice session was cancelled';
      default:
        return 'Practice session ended';
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.statusText}>{getStatusText(summary.sessionStatus)}</Text>

      {summary.partnerDisplayName && (
        <View style={styles.partnerRow}>
          <View style={styles.avatarPlaceholder}>
            {summary.partnerAvatarUrl ? (
              // If we add Image component later, put it here.
              <Text style={styles.avatarInitials}>
                {summary.partnerDisplayName.charAt(0).toUpperCase()}
              </Text>
            ) : (
              <Text style={styles.avatarInitials}>
                {summary.partnerDisplayName.charAt(0).toUpperCase()}
              </Text>
            )}
          </View>
          <View>
            <Text style={styles.partnerName}>{summary.partnerDisplayName}</Text>
            {summary.partnerEnglishLevel && (
              <Text style={styles.partnerLevel}>
                Level:{' '}
                {summary.partnerEnglishLevel.charAt(0).toUpperCase() +
                  summary.partnerEnglishLevel.slice(1)}
              </Text>
            )}
          </View>
        </View>
      )}

      {summary.actualDurationSeconds >= 0 && (
        <View style={styles.detailRow}>
          <Text style={styles.detailText}>
            ⏱ Duration: {formatDuration(summary.actualDurationSeconds)}
          </Text>
        </View>
      )}

      {summary.partnerId && (
        <View style={styles.safetyActions}>
          <Button
            title="Report User"
            variant="outline"
            onPress={() => setReportVisible(true)}
            style={styles.safetyBtn}
          />
          <Button
            title="Block User"
            variant="secondary"
            onPress={() => setBlockVisible(true)}
            style={styles.safetyBtn}
          />
        </View>
      )}

      {summary.partnerId && (
        <>
          <ReportUserDialog
            visible={reportVisible}
            onClose={() => setReportVisible(false)}
            reportedUserId={summary.partnerId}
            sessionId={summary.sessionId}
            onReportSubmitted={() => {}}
          />
          <BlockUserDialog
            visible={blockVisible}
            onClose={() => setBlockVisible(false)}
            userId={summary.partnerId}
            userName={summary.partnerDisplayName || 'User'}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.xl,
  },
  statusText: {
    ...{ fontSize: theme.typography.fontSize.xl, fontWeight: theme.typography.fontWeight.bold },
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
    textAlign: 'center',
  },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.background,
    borderRadius: theme.radius.md,
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: theme.spacing.md,
  },
  avatarInitials: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  partnerName: {
    ...{ fontSize: theme.typography.fontSize.base },
    fontWeight: '600',
    color: theme.colors.text,
  },
  partnerLevel: {
    ...{ fontSize: theme.typography.fontSize.xs },
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  detailText: {
    ...{ fontSize: theme.typography.fontSize.base },
    color: theme.colors.textSecondary,
  },
  safetyActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 8,
  },
  safetyBtn: {
    flex: 1,
  },
});
