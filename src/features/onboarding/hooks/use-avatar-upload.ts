import { useState, useCallback } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { onboardingService } from '../services/onboarding.service';

export function useAvatarUpload(userId?: string) {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickImage = useCallback(async (): Promise<string | null> => {
    setError(null);
    try {
      // Request permission only when the user taps "Choose photo"
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        setError('Photo library permission is required to select a profile picture.');
        return null;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        return result.assets[0].uri;
      }
      return null;
    } catch {
      setError('Failed to select photo.');
      return null;
    }
  }, []);

  const uploadSelectedImage = useCallback(
    async (localUri: string): Promise<{ publicUrl: string; filePath: string } | null> => {
      if (!userId || !localUri) {
        return null;
      }
      setIsUploading(true);
      setError(null);
      try {
        const result = await onboardingService.uploadAvatar(userId, localUri);
        return result;
      } catch (err: any) {
        const msg = err?.message || 'Failed to upload photo.';
        setError(msg);
        return null;
      } finally {
        setIsUploading(false);
      }
    },
    [userId],
  );

  return {
    pickImage,
    uploadSelectedImage,
    isUploading,
    error,
    setError,
  };
}
