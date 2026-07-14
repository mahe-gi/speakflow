import React from 'react';
import { Pressable, Text, StyleSheet, View } from 'react-native';
import { colors, spacing, typography, borderRadius } from '@/constants/theme';

interface MultiSelectOptionProps {
  label: string;
  isSelected: boolean;
  onToggle: () => void;
  disabled?: boolean;
  testID?: string;
}

export function MultiSelectOption({
  label,
  isSelected,
  onToggle,
  disabled = false,
  testID,
}: MultiSelectOptionProps) {
  return (
    <Pressable
      style={[
        styles.container,
        isSelected && styles.selectedContainer,
        disabled && !isSelected && styles.disabledContainer,
      ]}
      onPress={onToggle}
      disabled={disabled && !isSelected}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isSelected, disabled: disabled && !isSelected }}
      accessibilityLabel={label}
      testID={testID}
    >
      <Text
        style={[
          styles.label,
          isSelected && styles.selectedLabel,
          disabled && !isSelected && styles.disabledLabel,
        ]}
      >
        {label}
      </Text>
      <View style={[styles.checkbox, isSelected && styles.selectedCheckbox]}>
        {isSelected ? <Text style={styles.checkmark}>✓</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.md,
    backgroundColor: colors.surface,
    marginBottom: spacing.sm,
  },
  selectedContainer: {
    borderColor: colors.primary,
    backgroundColor: '#EFF6FF',
  },
  disabledContainer: {
    opacity: 0.5,
    backgroundColor: '#F3F4F6',
  },
  label: {
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.medium,
    color: colors.text,
    flex: 1,
    marginRight: spacing.sm,
  },
  selectedLabel: {
    color: colors.primary,
    fontWeight: typography.fontWeight.semibold,
  },
  disabledLabel: {
    color: colors.textSecondary,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: borderRadius.sm,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCheckbox: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
});
