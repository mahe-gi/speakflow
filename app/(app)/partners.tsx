import { PracticePartnersScreen } from '@/features/partners';
import { Screen } from '@/ui/screen';
import { Stack } from 'expo-router';

export default function PartnersRoute() {
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Practice Partners' }} />
      <PracticePartnersScreen />
    </Screen>
  );
}
