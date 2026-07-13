import { View, Text, StyleSheet, Pressable, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { env } from '@/config/env';
import { theme } from '@/constants/theme';
import { APP_CONFIG } from '@/constants/app';

export default function HealthScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityLabel="Go back"
          style={styles.backButton}
        >
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
      </View>

      <View style={styles.content}>
        <Text style={styles.title}>System Check</Text>

        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Application:</Text>
            <Text style={styles.value}>{APP_CONFIG.appName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Platform:</Text>
            <Text style={styles.value}>
              {Platform.OS} ({Platform.Version})
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Environment:</Text>
            <Text style={styles.value}>{env.APP_ENV}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Expo Version:</Text>
            <Text style={styles.value}>{Constants.expoVersion || 'N/A'}</Text>
          </View>
          <View style={[styles.row, styles.statusRow]}>
            <Text style={styles.label}>Status:</Text>
            <View style={styles.statusBadge}>
              <Text style={styles.statusText}>Foundation ready</Text>
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    padding: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  backButton: {
    padding: theme.spacing.xs,
  },
  backText: {
    fontSize: theme.typography.size.base,
    color: theme.colors.primary,
  },
  content: {
    flex: 1,
    padding: theme.spacing.xl,
  },
  title: {
    fontSize: theme.typography.size.lg,
    fontWeight: 'bold',
    color: theme.colors.text,
    marginBottom: theme.spacing.xl,
  },
  card: {
    backgroundColor: '#F9FAFB',
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  label: {
    fontSize: theme.typography.size.base,
    color: theme.colors.textSecondary,
  },
  value: {
    fontSize: theme.typography.size.base,
    color: theme.colors.text,
    fontWeight: '500',
  },
  statusRow: {
    borderBottomWidth: 0,
    paddingTop: theme.spacing.md,
  },
  statusBadge: {
    backgroundColor: theme.colors.success,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.full,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: theme.typography.size.sm,
    fontWeight: 'bold',
  },
});
