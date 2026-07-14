import { View, Text, StyleSheet, Alert } from 'react-native';
import { theme } from '@/constants/theme';
import { PracticePartner } from '../types/partners.types';
import { Button } from '@/ui/button';
import { useRemovePracticePartner } from '../hooks/use-remove-practice-partner';
import { useRequestPartnerSession } from '../hooks/use-request-partner-session';
import { ReportUserDialog, BlockUserDialog } from '@/features/safety';
import { mapError } from '@/utils/error-mapper';
import { useState } from 'react';

interface PartnerCardProps {
  partner: PracticePartner;
}

export function PartnerCard({ partner }: PartnerCardProps) {
  const [reportVisible, setReportVisible] = useState(false);
  const [blockVisible, setBlockVisible] = useState(false);
  const removeMutation = useRemovePracticePartner();
  const requestMutation = useRequestPartnerSession();

  const handleRemove = () => {
    Alert.alert(
      'Remove this practice partner?',
      'They will no longer appear in your Practice Partners list. Previous sessions are retained. This does not block the person.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            if (partner.relationship_id) {
              removeMutation.mutate({ relationshipId: partner.relationship_id });
            }
          },
        },
      ],
    );
  };

  const handlePracticeAgain = () => {
    if (partner.relationship_id) {
      requestMutation.mutate(
        { relationshipId: partner.relationship_id },
        {
          onError: (err) => {
            Alert.alert('Cannot Request Session', mapError(err).message);
          },
        },
      );
    }
  };

  const getInitials = (name: string) => {
    return name ? name.charAt(0).toUpperCase() : '?';
  };

  return (
    <View
      style={[
        styles.container,
        { borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
      ]}
    >
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: theme.colors.border }]}>
          <Text style={[styles.avatarText, { color: theme.colors.textSecondary }]}>
            {getInitials(partner.partner_display_name || '')}
          </Text>
        </View>
        <View style={styles.info}>
          <Text
            style={[
              styles.name,
              {
                color: theme.colors.text,
                fontSize: theme.typography.fontSize.base,
                fontWeight: theme.typography.fontWeight.semibold,
              },
            ]}
          >
            {partner.partner_display_name || 'Unknown User'}
          </Text>
          <Text
            style={[
              styles.level,
              { color: theme.colors.textSecondary, fontSize: theme.typography.fontSize.sm },
            ]}
          >
            Level: {partner.partner_english_level || 'Unknown'}
          </Text>
        </View>
      </View>

      <View style={styles.actionsRow2}>
        <Button
          title="Remove"
          variant="outline"
          onPress={handleRemove}
          disabled={removeMutation.isPending || requestMutation.isPending}
          style={styles.actionButton}
        />
        <Button
          title={requestMutation.isPending ? 'Requesting...' : 'Practice Again'}
          onPress={handlePracticeAgain}
          disabled={removeMutation.isPending || requestMutation.isPending}
          style={[styles.actionButton, styles.primaryButton]}
        />
      </View>

      <View style={styles.actionsRow1}>
        <Button
          title="Report"
          variant="outline"
          onPress={() => setReportVisible(true)}
          style={styles.actionButton}
        />
        <Button
          title="Block"
          variant="secondary"
          onPress={() => setBlockVisible(true)}
          style={styles.actionButton}
        />
      </View>

      <ReportUserDialog
        visible={reportVisible}
        onClose={() => setReportVisible(false)}
        reportedUserId={partner.partner_user_id!}
        onReportSubmitted={() => {}}
      />
      <BlockUserDialog
        visible={blockVisible}
        onClose={() => setBlockVisible(false)}
        userId={partner.partner_user_id!}
        userName={partner.partner_display_name || 'User'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '600',
  },
  info: {
    marginLeft: 16,
    flex: 1,
  },
  name: {
    marginBottom: 4,
  },
  level: {
    marginBottom: 2,
    textTransform: 'capitalize',
  },
  actionsRow1: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 12,
  },
  actionsRow2: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  actionButton: {
    flex: 1,
  },
  primaryButton: {
    flex: 1,
  },
});
