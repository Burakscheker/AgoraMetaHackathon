// @firebase/auth lists the "types" condition before "react-native" in its package exports, so
// TypeScript only sees the browser typings. Metro still loads the React Native build, which
// exports this function (see lib/firebase-auth.ts).
import type { Persistence, ReactNativeAsyncStorage } from 'firebase/auth';

declare module 'firebase/auth' {
  export function getReactNativePersistence(storage: ReactNativeAsyncStorage): Persistence;
}
