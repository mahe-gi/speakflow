import React from 'react';
import { Pressable, Text, StyleSheet, View } from 'react-native';
import { colors, spacing, typography, borderRadius } from '@/constants/theme';

interface OptionCardProps {
  label: string;
  description?: string;
  isSelected: boolean;
  onSelect: () => void;
  testID?: string;
}

export function OptionCard({ label, description, isSelected, onSelect, testID }: OptionCardProps) {
  return (
    <Pressable
      style={[styles.container, isSelected && styles.selectedContainer]}
      onPress={onSelect}
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      accessibilityLabel={`${label}${description ? `, ${description}` : ''}`}
      testID={testID}
    >
      <View style={styles.textColumn}>
        <Text style={[styles.label, isSelected && styles.selectedLabel]}>{label}</Text>
        {description ? (
          <Text style={[styles.description, isSelected && styles.selectedDescription]}>
            {description}
          </Text>
        ) : null}
      </View>
      <View style={[styles.radioCircle, isSelected && styles.selectedRadioCircle]}>
        {isSelected ? <View style={styles.radioDot} /> : null}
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
    backgroundColor: '#EFF6FF', // Light blue tint
  },
  textColumn: {
    flex: 1,
    marginRight: spacing.sm,
  },
  label: {
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.medium,
    color: colors.text,
  },
  selectedLabel: {
    color: colors.primary,
    fontWeight: typography.fontWeight.semibold,
  },
  description: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  selectedDescription: {
    color: '#1E40AF',
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedRadioCircle: {
    borderColor: colors.primary,
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
});
