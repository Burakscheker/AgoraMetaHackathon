import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { SetupNeeded } from '@/components/SetupNeeded';
import { AuthProvider, useAuth } from '@/lib/auth';
import { firebaseConfigured } from '@/lib/firebase';
import { C } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      {firebaseConfigured ? (
        <AuthProvider>
          <RootStack />
        </AuthProvider>
      ) : (
        <SetupNeeded />
      )}
    </>
  );
}

/** Signed-in screens and signed-out screens are separate guarded groups. */
function RootStack() {
  const { ready, user } = useAuth();
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  if (!ready) return null;

  const signedIn = user !== null;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerTintColor: C.ink,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: C.bg },
      }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="post/new" options={{ presentation: 'modal', headerShown: true, title: 'New post' }} />
        <Stack.Screen name="night/new" options={{ presentation: 'modal', headerShown: true, title: 'Log a night' }} />
        <Stack.Screen name="leaderboard" options={{ headerShown: true, title: 'Leaderboard' }} />
        <Stack.Screen name="health/setup" options={{ presentation: 'modal', headerShown: true, title: 'Your health score' }} />
        <Stack.Screen name="health/checkin" options={{ presentation: 'modal', headerShown: true, title: 'Daily check-in' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" options={{ headerShown: true, title: 'Create account' }} />
      </Stack.Protected>
    </Stack>
  );
}
