import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Text, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { InlineMessage } from '@/ui/inline-message';
import { colors, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useOnboardingForm } from '../hooks/use-onboarding-form';
import { useLearningGoals } from '../hooks/use-learning-goals';
import { useInterests } from '../hooks/use-interests';
import { useCompleteOnboarding } from '../hooks/use-complete-onboarding';
import { useAvatarUpload } from '../hooks/use-avatar-upload';
import { onboardingService } from '../services/onboarding.service';
import { OnboardingHeader, OnboardingFooter, ReviewRow } from '../components';
import { completeOnboardingPayloadSchema } from '../schemas/onboarding.schema';
import type { EnglishLevel } from '../types/onboarding.types';

const LEVEL_LABELS: Record<EnglishLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

export function ReviewScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { form, isLoadingExisting } = useOnboardingForm();
  const { data: goals = [] } = useLearningGoals();
  const { data: interests = [] } = useInterests();
  const { mutateAsync: submitOnboarding, isPending: isSubmitting } = useCompleteOnboarding();
  const { uploadSelectedImage } = useAvatarUpload(user?.id);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const values = form.watch();

  useEffect(() => {
    if (isLoadingExisting) {
      return;
    }
    const checkPayload = {
      displayName: values.displayName,
      countryCode: values.countryCode,
      nativeLanguage: values.nativeLanguage,
      englishLevel: values.englishLevel as EnglishLevel,
      avatarUrl: values.avatarUri || null,
      goalIds: values.goalIds || [],
      interestIds: values.interestIds || [],
    };
    if (!completeOnboardingPayloadSchema.safeParse(checkPayload).success) {
      router.replace('/(onboarding)/profile');
    }
  }, [isLoadingExisting, values, router]);

  // Resolve human-readable labels for selected goals
  const selectedGoalLabels = (values.goalIds || [])
    .map((id) => goals.find((g) => g.id === id)?.label || id)
    .join(', ');

  // Resolve human-readable labels for selected interests
  const selectedInterestLabels = (values.interestIds || [])
    .map((id) => interests.find((i) => i.id === id)?.label || id)
    .join(', ');

  const handleEdit = (route: string) => {
    router.push(route as any);
  };

  const handleConfirmSubmit = async () => {
    setSubmitError(null);
    let newlyUploadedFilePath: string | null = null;
    try {
      let finalAvatarUrl = values.avatarUri;

      // If avatarUri is still a local file:// path, upload right before RPC call
      if (finalAvatarUrl && finalAvatarUrl.startsWith('file://') && user?.id) {
        const uploadRes = await uploadSelectedImage(finalAvatarUrl);
        if (uploadRes) {
          finalAvatarUrl = uploadRes.publicUrl;
          newlyUploadedFilePath = uploadRes.filePath;
          form.setValue('avatarUri', uploadRes.publicUrl);
        } else {
          throw new Error('Could not upload profile photo. Try again or remove the photo.');
        }
      }

      const payload = {
        displayName: values.displayName,
        countryCode: values.countryCode,
        nativeLanguage: values.nativeLanguage,
        englishLevel: values.englishLevel as EnglishLevel,
        avatarUrl: finalAvatarUrl || null,
        goalIds: values.goalIds || [],
        interestIds: values.interestIds || [],
      };

      const parseResult = completeOnboardingPayloadSchema.safeParse(payload);
      if (!parseResult.success) {
        const firstError =
          parseResult.error.errors[0]?.message || 'Please check all required steps.';
        setSubmitError(firstError);
        return;
      }

      await submitOnboarding(parseResult.data);

      // On clean success, navigate straight to app home screen
      router.replace('/(app)');
    } catch (err: any) {
      if (newlyUploadedFilePath) {
        await onboardingService.deleteAvatar(newlyUploadedFilePath);
      }
      setSubmitError(err.message || 'Failed to complete onboarding. Please try again.');
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <OnboardingHeader
          stepIndex={7}
          title="Review & Confirm"
          subtitle="Please double-check your profile details before finishing your onboarding."
        />

        {submitError ? (
          <InlineMessage variant="error" message={submitError} testID="review-error" />
        ) : null}

        <View style={styles.photoPreviewSection}>
          {values.avatarUri ? (
            <Image source={{ uri: values.avatarUri }} style={styles.avatarImage} />
          ) : (
            <View style={styles.placeholder}>
              <Text style={styles.initialsText}>
                {values.displayName
                  ?.trim()
                  .split(/\s+/)
                  .map((w) => w.charAt(0).toUpperCase())
                  .slice(0, 2)
                  .join('') || 'U'}
              </Text>
            </View>
          )}
          <Text style={styles.photoLabel}>{values.displayName || 'User Profile'}</Text>
        </View>

        <ReviewRow
          label="Display Name"
          value={values.displayName}
          onEdit={() => handleEdit('/(onboarding)/profile')}
          testID="review-edit-profile"
        />

        <ReviewRow
          label="Country"
          value={values.countryCode}
          onEdit={() => handleEdit('/(onboarding)/profile')}
          testID="review-edit-country"
        />

        <ReviewRow
          label="Native Language"
          value={values.nativeLanguage}
          onEdit={() => handleEdit('/(onboarding)/language')}
          testID="review-edit-language"
        />

        <ReviewRow
          label="English Proficiency Level"
          value={values.englishLevel ? LEVEL_LABELS[values.englishLevel] : 'Not selected'}
          onEdit={() => handleEdit('/(onboarding)/level')}
          testID="review-edit-level"
        />

        <ReviewRow
          label="Learning Goals"
          value={selectedGoalLabels || `${(values.goalIds || []).length} selected`}
          onEdit={() => handleEdit('/(onboarding)/goals')}
          testID="review-edit-goals"
        />

        <ReviewRow
          label="Topics of Interest"
          value={selectedInterestLabels || `${(values.interestIds || []).length} selected`}
          onEdit={() => handleEdit('/(onboarding)/interests')}
          testID="review-edit-interests"
        />

        <ReviewRow
          label="Profile Photo"
          value={values.avatarUri ? 'Photo uploaded' : 'Skipped (initials used)'}
          onEdit={() => handleEdit('/(onboarding)/photo')}
          testID="review-edit-photo"
        />
      </ScrollView>

      <OnboardingFooter
        onBack={() => router.back()}
        onNext={handleConfirmSubmit}
        isLoading={isSubmitting}
        nextLabel="Complete Onboarding"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  photoPreviewSection: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  avatarImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: spacing.xs,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  placeholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#E0E7FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  initialsText: {
    fontSize: 28,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary,
  },
  photoLabel: {
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.semibold,
    color: colors.text,
  },
});
