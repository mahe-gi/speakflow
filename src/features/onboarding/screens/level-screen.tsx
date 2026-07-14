import React, { useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { InlineMessage } from '@/ui/inline-message';
import { spacing } from '@/constants/theme';
import { useOnboardingForm } from '../hooks/use-onboarding-form';
import { OnboardingHeader, OnboardingFooter, OptionCard } from '../components';
import { englishLevelSchema } from '../schemas/onboarding.schema';
import type { EnglishLevel } from '../types/onboarding.types';

const LEVEL_OPTIONS: { id: EnglishLevel; label: string; description: string }[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    description: 'Can hold simple conversations and understand basic daily phrases.',
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    description: 'Can discuss varied topics with moderate fluency and occasional hesitation.',
  },
  {
    id: 'advanced',
    label: 'Advanced',
    description: 'Can speak fluently, express complex nuances, and debate abstract ideas.',
  },
];

export function LevelScreen() {
  const router = useRouter();
  const { form } = useOnboardingForm();
  const [error, setError] = useState<string | null>(null);

  const currentLevel = form.watch('englishLevel');

  const handleNext = () => {
    setError(null);
    const result = englishLevelSchema.safeParse({ englishLevel: currentLevel });

    if (!result.success) {
      setError(result.error.errors[0]?.message || 'Please select your English proficiency level.');
      return;
    }

    form.setValue('englishLevel', result.data.englishLevel, { shouldValidate: true });
    router.push('/(onboarding)/goals');
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <OnboardingHeader
          stepIndex={3}
          title="What is your English speaking level?"
          subtitle="Be honest—we match you with peers at similar or complementary proficiency levels so both partners benefit."
        />

        {error ? <InlineMessage variant="error" message={error} testID="level-error" /> : null}

        <View style={styles.list}>
          {LEVEL_OPTIONS.map((opt) => (
            <OptionCard
              key={opt.id}
              label={opt.label}
              description={opt.description}
              isSelected={currentLevel === opt.id}
              onSelect={() => {
                form.setValue('englishLevel', opt.id);
                if (error) setError(null);
              }}
              testID={`level-option-${opt.id}`}
            />
          ))}
        </View>
      </ScrollView>

      <OnboardingFooter
        onBack={() => router.back()}
        onNext={handleNext}
        isNextDisabled={!currentLevel}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  list: {
    marginTop: spacing.xs,
  },
});
