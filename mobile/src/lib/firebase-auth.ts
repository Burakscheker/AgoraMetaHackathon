import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FirebaseApp } from 'firebase/app';
import { getAuth, getReactNativePersistence, initializeAuth } from 'firebase/auth';
import type { Auth } from 'firebase/auth';

/** iOS and Android: keep the user signed in across app restarts with AsyncStorage. */
export function createAuth(app: FirebaseApp, first: boolean): Auth {
  return first ? initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) }) : getAuth(app);
}
