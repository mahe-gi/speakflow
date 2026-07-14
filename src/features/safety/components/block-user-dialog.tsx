import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal } from 'react-native';
import { Button } from '@/ui/button';
import { InlineMessage } from '@/ui/inline-message';
import { useBlockUser } from '../hooks/use-block-user';
import { useUnblockUser } from '../hooks/use-unblock-user';
import { mapError } from '@/utils/error-mapper';

interface BlockUserDialogProps {
  visible: boolean;
  onClose: () => void;
  userId: string;
  userName: string;
  isCurrentlyBlocked?: boolean;
  onActionComplete?: () => void;
}

export function BlockUserDialog({
  visible,
  onClose,
  userId,
  userName,
  isCurrentlyBlocked = false,
  onActionComplete,
}: BlockUserDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const blockUser = useBlockUser();
  const unblockUser = useUnblockUser();
  const isPending = blockUser.isPending || unblockUser.isPending;

  const handleAction = async () => {
    setError(null);
    try {
      if (isCurrentlyBlocked) {
        await unblockUser.mutateAsync(userId);
      } else {
        await blockUser.mutateAsync(userId);
      }
      onActionComplete?.();
      onClose();
    } catch (err: any) {
      setError(mapError(err).message);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <Text style={styles.title}>{isCurrentlyBlocked ? 'Unblock User?' : 'Block User?'}</Text>

          <Text style={styles.message}>
            {isCurrentlyBlocked
              ? `Are you sure you want to unblock ${userName}? They will be able to match with you again.`
              : `Are you sure you want to block ${userName}? You will no longer match with them, and any active practice partner relationship will be removed.`}
          </Text>

          {error && <InlineMessage type="error" message={error} />}

          <View style={styles.footer}>
            <Button
              title="Cancel"
              onPress={onClose}
              variant="outline"
              disabled={isPending}
              style={styles.footerBtn}
            />
            <Button
              title={isPending ? 'Processing...' : isCurrentlyBlocked ? 'Unblock' : 'Block'}
              onPress={handleAction}
              variant={isCurrentlyBlocked ? 'primary' : 'secondary'}
              disabled={isPending}
              style={styles.footerBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 24,
  },
  container: {
    backgroundColor: '#1E1E1E',
    borderRadius: 20,
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 16,
    textAlign: 'center',
  },
  message: {
    fontSize: 15,
    color: '#CCC',
    lineHeight: 22,
    marginBottom: 24,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: 12,
  },
  footerBtn: {
    flex: 1,
  },
});
