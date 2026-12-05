import { Tabs } from 'expo-router/js-tabs';

import { Icon } from '@/ui/components';
import { C } from '@/ui/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.acc,
        tabBarInactiveTintColor: C.mute,
        tabBarStyle: { borderTopColor: C.line, backgroundColor: C.bg },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Skor', tabBarIcon: ({ color }) => <Icon name={{ ios: 'heart.text.square', android: 'monitor_heart', web: 'monitor_heart' }} color={color} /> }}
      />
      <Tabs.Screen
        name="snap"
        options={{ title: 'Öğün', tabBarIcon: ({ color }) => <Icon name={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} color={color} /> }}
      />
      <Tabs.Screen
        name="feed"
        options={{ title: 'Akış', tabBarIcon: ({ color }) => <Icon name={{ ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' }} color={color} /> }}
      />
      <Tabs.Screen
        name="me"
        options={{ title: 'Profil', tabBarIcon: ({ color }) => <Icon name={{ ios: 'person.crop.circle', android: 'person', web: 'person' }} color={color} /> }}
      />
    </Tabs>
  );
}
