import { View, Text, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';

export function EmptyPartnersState() {
  return (
    <View style={styles.container}>
      <Text
        style={[
          styles.title,
          {
            color: theme.colors.text,
            fontSize: theme.typography.fontSize.lg,
            fontWeight: theme.typography.fontWeight.semibold,
          },
        ]}
      >
        No Practice Partners Yet
      </Text>
      <Text
        style={[
          styles.subtitle,
          { color: theme.colors.textSecondary, fontSize: theme.typography.fontSize.base },
        ]}
      >
        After completing a session, both you and your partner can choose to practice again to become
        practice partners.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  title: {
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    lineHeight: 24,
  },
});
