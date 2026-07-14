import { View, FlatList, StyleSheet, ActivityIndicator, Text } from 'react-native';
import { theme } from '@/constants/theme';
import { usePracticePartners } from '../hooks/use-practice-partners';
import { PartnerCard } from '../components/partner-card';
import { EmptyPartnersState } from '../components/empty-partners-state';

export function PracticePartnersScreen() {
  const { data: partners, isLoading, error, refetch } = usePracticePartners();

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.error, fontSize: theme.typography.fontSize.base }}>
          Failed to load practice partners.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <FlatList
        data={partners}
        keyExtractor={(item) => item.relationship_id}
        renderItem={({ item }) => <PartnerCard partner={item} />}
        contentContainerStyle={
          partners?.length === 0 ? styles.emptyContainer : styles.listContainer
        }
        ListEmptyComponent={<EmptyPartnersState />}
        onRefresh={refetch}
        refreshing={isLoading}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  listContainer: {
    padding: 16,
  },
  emptyContainer: {
    flexGrow: 1,
  },
});
