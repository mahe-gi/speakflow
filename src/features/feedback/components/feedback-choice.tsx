import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';

interface FeedbackChoiceProps {
  label: string;
  value: boolean | undefined;
  onChange: (value: boolean) => void;
  error?: string | undefined;
}

export function FeedbackChoice({ label, value, onChange, error }: FeedbackChoiceProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.buttonGroup}>
        <TouchableOpacity
          style={[
            styles.button,
            value === true && styles.buttonActive,
            error && value === undefined && styles.buttonError,
          ]}
          onPress={() => onChange(true)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === true }}
          accessibilityLabel={`${label} Yes`}
        >
          <Text style={[styles.buttonText, value === true && styles.buttonTextActive]}>Yes</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.button,
            value === false && styles.buttonActive,
            error && value === undefined && styles.buttonError,
          ]}
          onPress={() => onChange(false)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === false }}
          accessibilityLabel={`${label} No`}
        >
          <Text style={[styles.buttonText, value === false && styles.buttonTextActive]}>No</Text>
        </TouchableOpacity>
      </View>
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: theme.spacing.md,
  },
  label: {
    ...{ fontSize: theme.typography.fontSize.base },
    marginBottom: theme.spacing.sm,
    color: theme.colors.text,
  },
  buttonGroup: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  button: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44, // accessibility standard
  },
  buttonActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  buttonError: {
    borderColor: theme.colors.error,
  },
  buttonText: {
    ...{ fontSize: theme.typography.fontSize.base },
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  buttonTextActive: {
    color: '#FFFFFF',
  },
  errorText: {
    ...{ fontSize: theme.typography.fontSize.xs },
    color: theme.colors.error,
    marginTop: theme.spacing.xs,
  },
});
