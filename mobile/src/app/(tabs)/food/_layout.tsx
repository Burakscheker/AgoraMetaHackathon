import { Stack } from 'expo-router';

import { C } from '@/ui/theme';

// Opening a deeper screen of this tab directly (from another tab or a link) keeps the tab's first screen under it.
export const unstable_settings = { anchor: 'index' };

export default function TabStackLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      {/* One estimate at a time: a photo taken while one is open reuses it (it shows the newest draft) instead of stacking a second. */}
      <Stack.Screen name="estimate" dangerouslySingular />
    </Stack>
  );
}
