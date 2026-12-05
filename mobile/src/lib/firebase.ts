import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, initializeFirestore } from 'firebase/firestore';
import { Platform } from 'react-native';

import { createAuth } from './firebase-auth';

/**
 * Firebase web config from mobile/.env (template: .env.example). These values identify the
 * project and are not secrets (the security rules protect the data), but they stay out of git.
 * Expo inlines EXPO_PUBLIC_* at bundle time: restart with `npx expo start -c` after editing.
 */
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);

// Without a config the root layout shows a setup screen and nothing calls Firebase.
// The placeholder only keeps these exports non-null so the rest of the code needs no checks.
const first = getApps().length === 0;

export const app = first
  ? initializeApp(firebaseConfigured ? config : { apiKey: 'missing', projectId: 'missing', appId: 'missing' })
  : getApp();

export const auth = createAuth(app, first);

// React Native cannot hold Firestore's streaming connection open reliably; long polling can.
export const db = first
  ? initializeFirestore(app, {
      // Optional fields left undefined (e.g. a day without exercise minutes) are skipped, not rejected.
      ignoreUndefinedProperties: true,
      ...(Platform.OS === 'web' ? {} : { experimentalForceLongPolling: true }),
    })
  : getFirestore(app);

// Offline development against the local Firebase emulators (README → "Offline development").
// From a phone, use the laptop's LAN IP; the emulators listen on all interfaces.
const emulatorHost = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;
if (first && emulatorHost) {
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8080);
}
