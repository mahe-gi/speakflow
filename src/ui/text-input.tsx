import React, { forwardRef } from 'react';
import {
  TextInput as RNTextInput,
  TextInputProps as RNTextInputProps,
  StyleSheet,
  View,
  Text,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { theme } from '@/constants/theme';

export interface TextInputProps extends RNTextInputProps {
  label?: string | undefined;
  error?: string | undefined;
  helperText?: string | undefined;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Accessible text input primitive with label, error states, and keyboard safety.
 */
export const TextInput = forwardRef<RNTextInput, TextInputProps>(
  (
    {
      label,
      error,
      helperText,
      containerStyle,
      style,
      editable = true,
      accessibilityLabel,
      ...rest
    },
    ref,
  ) => {
    return (
      <View style={[styles.container, containerStyle]}>
        {label && <Text style={[styles.label, error ? styles.errorLabel : null]}>{label}</Text>}
        <RNTextInput
          ref={ref}
          style={[
            styles.input,
            error ? styles.errorInput : null,
            !editable ? styles.disabledInput : null,
            style,
          ]}
          placeholderTextColor={theme.colors.textSecondary}
          editable={editable}
          accessibilityRole="text"
          accessibilityLabel={accessibilityLabel || label}
          accessibilityState={{
            disabled: !editable,
          }}
          aria-invalid={Boolean(error)}
          {...rest}
        />
        {error ? (
          <Text style={styles.errorText} accessibilityRole="text">
            {error}
          </Text>
        ) : helperText ? (
          <Text style={styles.helperText}>{helperText}</Text>
        ) : null}
      </View>
    );
  },
);

TextInput.displayName = 'TextInput';

const styles = StyleSheet.create({
  container: {
    marginBottom: theme.spacing.md,
    width: '100%',
  },
  label: {
    fontSize: theme.typography.size.sm,
    fontWeight: '600',
    color: theme.colors.text,
    marginBottom: theme.spacing.xs,
  },
  errorLabel: {
    color: theme.colors.error,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    fontSize: theme.typography.size.base,
    color: theme.colors.text,
    backgroundColor: theme.colors.background,
  },
  errorInput: {
    borderColor: theme.colors.error,
  },
  disabledInput: {
    backgroundColor: theme.colors.border,
    color: theme.colors.textSecondary,
  },
  errorText: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.error,
    marginTop: theme.spacing.xs,
  },
  helperText: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.xs,
  },
});
