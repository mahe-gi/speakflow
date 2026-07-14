import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';

export type InlineMessageType = 'error' | 'success' | 'info';

export interface InlineMessageProps {
  message: string;
  type?: InlineMessageType;
  variant?: InlineMessageType;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Reusable banner component displaying contextual feedback (error, success, info).
 */
export const InlineMessage: React.FC<InlineMessageProps> = ({
  message,
  type,
  variant,
  style,
  testID,
}) => {
  if (!message) {
    return null;
  }

  const messageType = type || variant || 'error';

  const getContainerStyle = () => {
    switch (messageType) {
      case 'success':
        return styles.successContainer;
      case 'info':
        return styles.infoContainer;
      case 'error':
      default:
        return styles.errorContainer;
    }
  };

  const getTextStyle = () => {
    switch (messageType) {
      case 'success':
        return styles.successText;
      case 'info':
        return styles.infoText;
      case 'error':
      default:
        return styles.errorText;
    }
  };

  return (
    <View
      testID={testID}
      style={[styles.baseContainer, getContainerStyle(), style]}
      accessibilityRole="alert"
    >
      <Text style={[styles.baseText, getTextStyle()]}>{message}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  baseContainer: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.md,
    marginBottom: theme.spacing.md,
    borderWidth: 1,
  },
  errorContainer: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  successContainer: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  infoContainer: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  baseText: {
    fontSize: theme.typography.size.sm,
    fontWeight: '500',
  },
  errorText: {
    color: theme.colors.error,
  },
  successText: {
    color: theme.colors.success,
  },
  infoText: {
    color: theme.colors.primary,
  },
});
