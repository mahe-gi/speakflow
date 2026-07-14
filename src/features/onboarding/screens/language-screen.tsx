import React, { useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { InlineMessage } from '@/ui/inline-message';
import { spacing } from '@/constants/theme';
import { useOnboardingForm } from '../hooks/use-onboarding-form';
import { OnboardingHeader, OnboardingFooter, OptionCard } from '../components';
import { nativeLanguageSchema } from '../schemas/onboarding.schema';

const COMMON_LANGUAGES = [
  { id: 'Hindi', label: 'Hindi' },
  { id: 'Tamil', label: 'Tamil' },
  { id: 'Telugu', label: 'Telugu' },
  { id: 'Bengali', label: 'Bengali' },
  { id: 'Marathi', label: 'Marathi' },
  { id: 'Kannada', label: 'Kannada' },
  { id: 'Malayalam', label: 'Malayalam' },
  { id: 'Gujarati', label: 'Gujarati' },
  { id: 'Punjabi', label: 'Punjabi' },
  { id: 'Spanish', label: 'Spanish' },
  { id: 'French', label: 'French' },
  { id: 'Arabic', label: 'Arabic' },
  { id: 'Other', label: 'Other' },
];

export function LanguageScreen() {
  const router = useRouter();
  const { form } = useOnboardingForm();
  const [error, setError] = useState<string | null>(null);

  const currentLanguage = form.watch('nativeLanguage');

  const handleNext = () => {
    setError(null);
    const result = nativeLanguageSchema.safeParse({ nativeLanguage: currentLanguage });

    if (!result.success) {
      setError(result.error.errors[0]?.message || 'Please select your native language.');
      return;
    }

    form.setValue('nativeLanguage', result.data.nativeLanguage, { shouldValidate: true });
    router.push('/(onboarding)/level');
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <OnboardingHeader
          stepIndex={2}
          title="What is your native language?"
          subtitle="Select your primary native language. This helps match you with compatible partners."
        />

        {error ? <InlineMessage variant="error" message={error} testID="language-error" /> : null}

        <View style={styles.list}>
          {COMMON_LANGUAGES.map((lang) => (
            <OptionCard
              key={lang.id}
              label={lang.label}
              isSelected={currentLanguage === lang.id}
              onSelect={() => {
                form.setValue('nativeLanguage', lang.id);
                if (error) setError(null);
              }}
              testID={`language-option-${lang.id}`}
            />
          ))}
        </View>
      </ScrollView>

      <OnboardingFooter
        onBack={() => router.back()}
        onNext={handleNext}
        isNextDisabled={!currentLanguage || !currentLanguage.trim()}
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
