import React from 'react';
import { View, Text, Image, StyleSheet, Pressable } from 'react-native';
import { colors, spacing, typography } from '@/constants/theme';
import { Button } from '@/ui/button';

interface AvatarPickerProps {
  imageUri: string | null;
  displayName?: string;
  onPickImage: () => void;
  onRemoveImage: () => void;
  isLoading?: boolean;
}

export function AvatarPicker({
  imageUri,
  displayName = 'User',
  onPickImage,
  onRemoveImage,
  isLoading = false,
}: AvatarPickerProps) {
  const initials =
    displayName
      .trim()
      .split(/\s+/)
      .map((word) => word.charAt(0).toUpperCase())
      .slice(0, 2)
      .join('') || 'U';

  return (
    <View style={styles.container}>
      <Pressable
        style={styles.avatarWrapper}
        onPress={onPickImage}
        disabled={isLoading}
        accessibilityRole="imagebutton"
        accessibilityLabel="Profile photo preview. Tap to choose a new photo from your device."
      >
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.avatarImage} />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.initialsText}>{initials}</Text>
          </View>
        )}
      </Pressable>

      <View style={styles.actionsRow}>
        <View style={styles.buttonContainer}>
          <Button
            title={imageUri ? 'Change photo' : 'Choose photo'}
            onPress={onPickImage}
            disabled={isLoading}
            variant="outline"
            testID="choose-photo-button"
          />
        </View>
        {imageUri ? (
          <View style={styles.buttonContainer}>
            <Button
              title="Remove"
              onPress={onRemoveImage}
              disabled={isLoading}
              variant="outline"
              testID="remove-photo-button"
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginVertical: spacing.lg,
  },
  avatarWrapper: {
    width: 140,
    height: 140,
    borderRadius: 70,
    overflow: 'hidden',
    backgroundColor: colors.border,
    marginBottom: spacing.md,
    borderWidth: 3,
    borderColor: colors.primary,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#E0E7FF', // Light indigo
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontSize: 44,
    fontWeight: typography.fontWeight.bold,
    color: colors.primary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    width: '100%',
    justifyContent: 'center',
  },
  buttonContainer: {
    minWidth: 140,
  },
});
