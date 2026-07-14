import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { InlineMessage } from '@/ui/inline-message';
import { colors, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useOnboardingForm } from '../hooks/use-onboarding-form';
import { useAvatarUpload } from '../hooks/use-avatar-upload';
import { OnboardingHeader, OnboardingFooter, AvatarPicker } from '../components';

export function PhotoScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { form } = useOnboardingForm();
  const {
    pickImage,
    uploadSelectedImage,
    isUploading,
    error: uploadError,
  } = useAvatarUpload(user?.id);
  const [localError, setLocalError] = useState<string | null>(null);

  const currentAvatarUri = form.watch('avatarUri');
  const currentDisplayName = form.watch('displayName') || 'User';

  const handlePickImage = async () => {
    setLocalError(null);
    const localUri = await pickImage();
    if (!localUri) {
      return;
    }

    // Try immediate upload so the public URL is stored inside form state
    const result = await uploadSelectedImage(localUri);
    if (result) {
      form.setValue('avatarUri', result.publicUrl, { shouldValidate: true });
    } else {
      // Fall back to keeping local uri until review if direct upload fails
      form.setValue('avatarUri', localUri, { shouldValidate: true });
    }
  };

  const handleRemoveImage = () => {
    setLocalError(null);
    form.setValue('avatarUri', null, { shouldValidate: true });
  };

  const handleNext = () => {
    router.push('/(onboarding)/review');
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <OnboardingHeader
          stepIndex={6}
          title="Add a profile photo"
          subtitle="A friendly photo builds trust and helps partners feel comfortable practicing with you. This step is optional."
        />

        {uploadError ? <InlineMessage variant="error" message={uploadError} /> : null}
        {localError ? <InlineMessage variant="error" message={localError} /> : null}

        <AvatarPicker
          imageUri={currentAvatarUri}
          displayName={currentDisplayName}
          onPickImage={handlePickImage}
          onRemoveImage={handleRemoveImage}
          isLoading={isUploading}
        />

        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>Photo Guidelines</Text>
          <Text style={styles.infoText}>• Supported formats: PNG, JPG, WEBP</Text>
          <Text style={styles.infoText}>• Maximum file size: 5 MB</Text>
          <Text style={styles.infoText}>• If skipped, we display your initials cleanly.</Text>
        </View>
      </ScrollView>

      <OnboardingFooter
        onBack={() => router.back()}
        onNext={handleNext}
        isLoading={isUploading}
        nextLabel={currentAvatarUri ? 'Continue' : 'Skip & Continue'}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  infoBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  infoText: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
});
