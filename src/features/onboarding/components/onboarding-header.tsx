import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, spacing, typography } from '@/constants/theme';
import { OnboardingProgress } from './onboarding-progress';

interface OnboardingHeaderProps {
  stepIndex: number;
  title: string;
  subtitle: string;
}

export function OnboardingHeader({ stepIndex, title, subtitle }: OnboardingHeaderProps) {
  return (
    <View style={styles.container}>
      <OnboardingProgress currentStep={stepIndex} />
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.bold,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: typography.fontSize.md,
    color: colors.textSecondary,
    lineHeight: 22,
  },
});
