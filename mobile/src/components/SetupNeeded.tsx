import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { Body, Card, H1, Mono, Screen, Small } from '@/ui/components';

/** Shown instead of the app when mobile/.env has no Firebase config. */
export function SetupNeeded() {
  useEffect(() => {
    SplashScreen.hide();
  }, []);
  return (
    <Screen>
      <Mono>Setup</Mono>
      <H1>Firebase is not configured yet.</H1>
      <Card>
        <Body>1. Copy mobile/.env.example to mobile/.env.</Body>
        <Body>2. Paste the web app config from Firebase console → Project settings → Your apps.</Body>
        <Body>3. Restart with npx expo start -c (Expo reads .env only at start).</Body>
      </Card>
      <Small>Full steps are in the README under “Firebase setup”.</Small>
    </Screen>
  );
}
