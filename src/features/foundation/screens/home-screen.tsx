import { View, Text, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import { env } from '@/config/env';
import { theme } from '@/constants/theme';
import { APP_CONFIG } from '@/constants/app';
import { NotificationBell } from '@/features/notifications';

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{APP_CONFIG.appName}</Text>
        <NotificationBell />
      </View>
      <View style={styles.content}>
        <Text style={styles.subtitle}>Practice English through real conversations.</Text>

        <View style={styles.envBadge}>
          <Text style={styles.envText}>Env: {env.APP_ENV}</Text>
        </View>

        <Link href="/health" asChild>
          <Pressable style={styles.button} accessibilityLabel="Open system check">
            <Text style={styles.buttonText}>Open system check</Text>
          </Pressable>
        </Link>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.xl,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
    paddingTop: theme.spacing.xl,
  },
  title: {
    fontSize: theme.typography.size.xl,
    fontWeight: 'bold',
    color: theme.colors.primary,
  },
  subtitle: {
    fontSize: theme.typography.size.base,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
  },
  envBadge: {
    backgroundColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.full,
    marginBottom: theme.spacing.xl,
  },
  envText: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.text,
    textTransform: 'uppercase',
  },
  button: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.md,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: theme.typography.size.base,
    fontWeight: '600',
  },
});
