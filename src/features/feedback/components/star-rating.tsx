import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';

interface StarRatingProps {
  label: string;
  value?: number | null;
  onChange: (value: number) => void;
}

export function StarRating({ label, value, onChange }: StarRatingProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.starsContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity
            key={star}
            onPress={() => onChange(star)}
            style={styles.starButton}
            accessibilityRole="button"
            accessibilityLabel={`${star} stars`}
            accessibilityState={{ selected: value === star }}
          >
            <Text
              style={{
                fontSize: 32,
                color: value && value >= star ? '#FFD700' : theme.colors.border,
              }}
            >
              ★
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: theme.spacing.md,
  },
  label: {
    ...{ fontSize: theme.typography.fontSize.base },
    marginBottom: theme.spacing.sm,
    color: theme.colors.text,
  },
  starsContainer: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    justifyContent: 'center',
    paddingVertical: theme.spacing.sm,
  },
  starButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
