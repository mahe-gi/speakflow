import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { InlineMessage } from '@/ui/inline-message';
import { LoadingIndicator } from '@/ui/loading-indicator';
import { colors, spacing, typography } from '@/constants/theme';
import { useOnboardingForm } from '../hooks/use-onboarding-form';
import { useLearningGoals } from '../hooks/use-learning-goals';
import { OnboardingHeader, OnboardingFooter, MultiSelectOption } from '../components';
import { goalsSelectionSchema } from '../schemas/onboarding.schema';

export function GoalsScreen() {
  const router = useRouter();
  const { form } = useOnboardingForm();
  const { data: goals = [], isLoading: isLoadingGoals, error: fetchError } = useLearningGoals();
  const [error, setError] = useState<string | null>(null);

  const selectedGoalIds = form.watch('goalIds') || [];

  const toggleGoal = (goalId: string) => {
    if (error) setError(null);
    if (selectedGoalIds.includes(goalId)) {
      form.setValue(
        'goalIds',
        selectedGoalIds.filter((id) => id !== goalId),
      );
    } else {
      if (selectedGoalIds.length >= 3) {
        setError('You can select up to 3 learning goals.');
        return;
      }
      form.setValue('goalIds', [...selectedGoalIds, goalId]);
    }
  };

  const handleNext = () => {
    setError(null);
    const result = goalsSelectionSchema.safeParse({ goalIds: selectedGoalIds });

    if (!result.success) {
      setError(result.error.errors[0]?.message || 'Please select at least 1 learning goal.');
      return;
    }

    form.setValue('goalIds', result.data.goalIds, { shouldValidate: true });
    router.push('/(onboarding)/interests');
  };

  if (isLoadingGoals) {
    return (
      <Screen>
        <LoadingIndicator message="Loading learning goals..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <OnboardingHeader
          stepIndex={4}
          title="What are your speaking goals?"
          subtitle="Select between 1 and 3 practice goals so we match you with learners who share similar objectives."
        />

        {fetchError ? (
          <InlineMessage
            variant="error"
            message="Unable to load goals from server. Please check your connection."
          />
        ) : null}

        {error ? <InlineMessage variant="error" message={error} testID="goals-error" /> : null}

        <View style={styles.counterRow}>
          <Text style={styles.counterText}>
            Selected: {selectedGoalIds.length} / 3 (Min 1, Max 3)
          </Text>
        </View>

        <View style={styles.list}>
          {goals.map((g) => {
            const isSelected = selectedGoalIds.includes(g.id);
            const isDisabled = selectedGoalIds.length >= 3 && !isSelected;

            return (
              <MultiSelectOption
                key={g.id}
                label={g.label}
                isSelected={isSelected}
                onToggle={() => toggleGoal(g.id)}
                disabled={isDisabled}
                testID={`goal-option-${g.id}`}
              />
            );
          })}
        </View>
      </ScrollView>

      <OnboardingFooter
        onBack={() => router.back()}
        onNext={handleNext}
        isNextDisabled={selectedGoalIds.length < 1 || selectedGoalIds.length > 3}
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
