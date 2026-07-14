import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { InlineMessage } from '@/ui/inline-message';
import { LoadingIndicator } from '@/ui/loading-indicator';
import { colors, spacing, typography } from '@/constants/theme';
import { useOnboardingForm } from '../hooks/use-onboarding-form';
import { useInterests } from '../hooks/use-interests';
import { OnboardingHeader, OnboardingFooter, MultiSelectOption } from '../components';
import { interestsSelectionSchema } from '../schemas/onboarding.schema';

export function InterestsScreen() {
  const router = useRouter();
  const { form } = useOnboardingForm();
  const { data: interests = [], isLoading: isLoadingInterests, error: fetchError } = useInterests();
  const [error, setError] = useState<string | null>(null);

  const selectedInterestIds = form.watch('interestIds') || [];

  const toggleInterest = (interestId: string) => {
    if (error) setError(null);
    if (selectedInterestIds.includes(interestId)) {
      form.setValue(
        'interestIds',
        selectedInterestIds.filter((id) => id !== interestId),
      );
    } else {
      if (selectedInterestIds.length >= 5) {
        setError('You can select up to 5 topics of interest.');
        return;
      }
      form.setValue('interestIds', [...selectedInterestIds, interestId]);
    }
  };

  const handleNext = () => {
    setError(null);
    const result = interestsSelectionSchema.safeParse({ interestIds: selectedInterestIds });

    if (!result.success) {
      setError(result.error.errors[0]?.message || 'Please select at least 2 topics of interest.');
      return;
    }

    form.setValue('interestIds', result.data.interestIds, { shouldValidate: true });
    router.push('/(onboarding)/photo');
  };

  if (isLoadingInterests) {
    return (
      <Screen>
        <LoadingIndicator message="Loading topics of interest..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <OnboardingHeader
          stepIndex={5}
          title="What topics do you enjoy discussing?"
          subtitle="Select between 2 and 5 topics of interest so your practice sessions flow naturally."
        />

        {fetchError ? (
          <InlineMessage
            variant="error"
            message="Unable to load interests from server. Please check your connection."
          />
        ) : null}

        {error ? <InlineMessage variant="error" message={error} testID="interests-error" /> : null}

        <View style={styles.counterRow}>
          <Text style={styles.counterText}>
            Selected: {selectedInterestIds.length} / 5 (Min 2, Max 5)
          </Text>
        </View>

        <View style={styles.list}>
          {interests.map((item) => {
            const isSelected = selectedInterestIds.includes(item.id);
            const isDisabled = selectedInterestIds.length >= 5 && !isSelected;

            return (
              <MultiSelectOption
                key={item.id}
                label={item.label}
                isSelected={isSelected}
                onToggle={() => toggleInterest(item.id)}
                disabled={isDisabled}
                testID={`interest-option-${item.id}`}
              />
            );
          })}
        </View>
      </ScrollView>

      <OnboardingFooter
        onBack={() => router.back()}
        onNext={handleNext}
        isNextDisabled={selectedInterestIds.length < 2 || selectedInterestIds.length > 5}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  counterRow: {
    marginBottom: spacing.sm,
  },
  counterText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.primary,
  },
  list: {
    marginTop: spacing.xs,
  },
});
