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
        options={{ title: 'Today', tabBarIcon: ({ color }) => <Icon name={{ ios: 'moon.zzz', android: 'bedtime', web: 'bedtime' }} color={color} /> }}
      />
      <Tabs.Screen
        name="lab"
        options={{ title: 'Lab', tabBarIcon: ({ color }) => <Icon name={{ ios: 'flask', android: 'science', web: 'science' }} color={color} /> }}
      />
      <Tabs.Screen
        name="snap"
        options={{ title: 'Snap', tabBarIcon: ({ color }) => <Icon name={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} color={color} /> }}
      />
      <Tabs.Screen
        name="feed"
        options={{ title: 'Feed', tabBarIcon: ({ color }) => <Icon name={{ ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' }} color={color} /> }}
      />
      <Tabs.Screen
        name="me"
        options={{ title: 'Me', tabBarIcon: ({ color }) => <Icon name={{ ios: 'person.crop.circle', android: 'person', web: 'person' }} color={color} /> }}
      />
    </Tabs>
  );
}
