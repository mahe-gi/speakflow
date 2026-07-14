import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Button } from '@/ui/button';
import { spacing } from '@/constants/theme';

interface OnboardingFooterProps {
  onNext?: () => void;
  onBack?: () => void;
  nextLabel?: string;
  backLabel?: string;
  isNextDisabled?: boolean;
  isLoading?: boolean;
  showBack?: boolean;
}

export function OnboardingFooter({
  onNext,
  onBack,
  nextLabel = 'Continue',
  backLabel = 'Back',
  isNextDisabled = false,
  isLoading = false,
  showBack = true,
}: OnboardingFooterProps) {
  return (
    <View style={styles.container}>
      {showBack && onBack ? (
        <View style={styles.backButtonWrapper}>
          <Button
            title={backLabel}
            onPress={onBack}
            variant="outline"
            disabled={isLoading}
            testID="onboarding-back-button"
          />
        </View>
      ) : null}
      <View style={styles.nextButtonWrapper}>
        <Button
          title={nextLabel}
          onPress={onNext || (() => {})}
          disabled={isNextDisabled || isLoading}
          isLoading={isLoading}
          testID="onboarding-next-button"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  backButtonWrapper: {
    flex: 1,
  },
  nextButtonWrapper: {
    flex: 2,
  },
});
