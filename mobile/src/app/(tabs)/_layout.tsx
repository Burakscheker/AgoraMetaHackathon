import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { PRIVACY_NOTICE_VERSION } from '@/data/profile';
import { useAuth } from '@/lib/auth';
import { TabBar } from '@/ui/TabBar';
import { C } from '@/ui/theme';

export default function TabsLayout() {
  const { profile } = useAuth();
  // First the About your data screen, then (for a new account without a score) the four starting questions.
  if (profile && profile.privacyNoticeRead?.version !== PRIVACY_NOTICE_VERSION) return <Redirect href="/about-data" />;
  if (profile && profile.healthScore === undefined) return <Redirect href="/onboarding" />;

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="food" options={{ title: 'Food' }} />
      <Tabs.Screen name="workout" options={{ title: 'Workout' }} />
      <Tabs.Screen name="friends" options={{ title: 'Friends' }} />
      <Tabs.Screen name="you" options={{ title: 'You' }} />
      {/* Earlier tabs (meal snap, feed, profile): kept, without a tab button. */}
      <Tabs.Screen name="snap" options={{ href: null }} />
      <Tabs.Screen name="feed" options={{ href: null }} />
      <Tabs.Screen name="me" options={{ href: null }} />
    </Tabs>
  );
}
