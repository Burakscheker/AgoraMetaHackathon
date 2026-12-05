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
      <Mono>Kurulum</Mono>
      <H1>Firebase henüz ayarlanmadı.</H1>
      <Card>
        <Body>1. mobile/.env.example dosyasını mobile/.env olarak kopyala.</Body>
        <Body>2. Firebase console → Project settings → Your apps kısmındaki web ayarlarını yapıştır.</Body>
        <Body>3. npx expo start -c ile yeniden başlat (Expo .env’i sadece açılışta okur).</Body>
      </Card>
      <Small>Tüm adımlar README’de, “Firebase setup” başlığında.</Small>
    </Screen>
  );
}
