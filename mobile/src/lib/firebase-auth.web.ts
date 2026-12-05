import type { FirebaseApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import type { Auth } from 'firebase/auth';

/** Web: the default getAuth() already keeps the session in IndexedDB. */
export function createAuth(app: FirebaseApp): Auth {
  return getAuth(app);
}
