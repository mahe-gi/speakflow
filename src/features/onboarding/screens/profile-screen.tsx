import React, { useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { TextInput } from '@/ui/text-input';
import { InlineMessage } from '@/ui/inline-message';
import { LoadingIndicator } from '@/ui/loading-indicator';
import { spacing } from '@/constants/theme';
import { useOnboardingForm } from '../hooks/use-onboarding-form';
import { OnboardingHeader, OnboardingFooter, OptionCard } from '../components';
import { profileIdentitySchema } from '../schemas/onboarding.schema';

const SUPPORTED_COUNTRIES = [
  { code: 'India', label: 'India' },
  { code: 'United States', label: 'United States' },
  { code: 'United Kingdom', label: 'United Kingdom' },
  { code: 'Canada', label: 'Canada' },
  { code: 'Australia', label: 'Australia' },
  { code: 'Other', label: 'Other' },
];

export function ProfileScreen() {
  const router = useRouter();
  const { form, isLoadingExisting } = useOnboardingForm();
  const [error, setError] = useState<string | null>(null);

  const currentDisplayName = form.watch('displayName');
  const currentCountryCode = form.watch('countryCode');

  if (isLoadingExisting) {
    return (
      <Screen>
        <LoadingIndicator message="Loading your profile settings..." />
      </Screen>
    );
  }

  const handleNext = () => {
    setError(null);
    const result = profileIdentitySchema.safeParse({
      displayName: currentDisplayName,
      countryCode: currentCountryCode,
    });

    if (!result.success) {
      const firstError = result.error.errors[0]?.message || 'Please check your inputs.';
      setError(firstError);
      return;
    }

    form.setValue('displayName', result.data.displayName, { shouldValidate: true });
    form.setValue('countryCode', result.data.countryCode, { shouldValidate: true });
    router.push('/(onboarding)/language');
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <OnboardingHeader
          stepIndex={1}
          title="What should we call you?"
          subtitle="Enter your preferred display name and location so speaking partners know how to greet you."
        />

        {error ? <InlineMessage variant="error" message={error} testID="profile-error" /> : null}

        <View style={styles.formSection}>
          <TextInput
            label="Display Name"
            placeholder="e.g., Priya or Alex"
            value={currentDisplayName}
            onChangeText={(text) => {
              form.setValue('displayName', text);
              if (error) setError(null);
            }}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={40}
            testID="display-name-input"
            helperText="2 to 40 characters. Unicode letters and spaces allowed."
          />
        </View>

        <View style={styles.countrySection}>
          <TextInput
            label="Country"
            placeholder="Select your country below"
            value={currentCountryCode}
            editable={false}
            helperText="We use your country to help peers understand time zones and accents."
          />
          <View style={styles.optionsList}>
            {SUPPORTED_COUNTRIES.map((c) => (
              <OptionCard
                key={c.code}
                label={c.label}
                isSelected={currentCountryCode === c.code}
                onSelect={() => {
                  form.setValue('countryCode', c.code);
                  if (error) setError(null);
                }}
                testID={`country-option-${c.code}`}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      <OnboardingFooter
        showBack={false}
        onNext={handleNext}
        isNextDisabled={!currentDisplayName || !currentDisplayName.trim()}
        nextLabel="Continue"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  formSection: {
    marginBottom: spacing.md,
  },
  countrySection: {
    marginBottom: spacing.md,
  },
  optionsList: {
    marginTop: spacing.xs,
  },
});
