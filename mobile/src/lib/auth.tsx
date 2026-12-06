import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { ensureProfile, watchProfile } from '@/data/profile';
import { seedDemoPersona } from '@/data/seed';
import { seedDemoExtras } from '@/data/seedExtras';
import type { UserProfile, WithId } from '@/data/types';
import { useLive } from '@/data/useLive';

import { auth } from './firebase';

interface AuthState {
  /** False until Firebase has restored (or ruled out) a saved session. */
  ready: boolean;
  user: User | null;
  /** users/{uid}; briefly null right after sign-up while it is being created. */
  profile: WithId<UserProfile> | null;
}

const AuthContext = createContext<AuthState>({ ready: false, user: null, profile: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ ready: boolean; user: User | null }>({ ready: false, user: null });
  useEffect(() => onAuthStateChanged(auth, (user) => setSession({ ready: true, user })), []);

  const uid = session.user?.uid ?? null;
  const { data: profile } = useLive(uid, watchProfile(uid ?? ''), null);

  return <AuthContext.Provider value={{ ...session, profile }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** For screens behind the sign-in guard, where a user always exists. */
export function useSignedIn() {
  const { user, profile } = useContext(AuthContext);
  if (!user) throw new Error('useSignedIn() used outside the signed-in area.');
  const name = profile?.displayName ?? user.displayName ?? 'You';
  return {
    uid: user.uid,
    profile,
    author: { uid: user.uid, displayName: name, avatar: profile?.avatar ?? name.charAt(0).toUpperCase() },
  };
}

export async function signUp(name: string, email: string, password: string): Promise<void> {
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(user, { displayName: name.trim() });
  await ensureProfile(user.uid, name);
}

export async function signIn(email: string, password: string): Promise<void> {
  const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
  await ensureProfile(user.uid, user.displayName || email.split('@')[0]);
}

/** An anonymous account filled with the Ece persona: nothing to type on stage. */
export async function signInDemo(): Promise<void> {
  const { user } = await signInAnonymously(auth);
  await ensureProfile(user.uid, 'Ece · demo', 'ece');
  await seedDemoPersona(user.uid);
  await seedDemoExtras(user.uid);
}

export const signOutUser = () => signOut(auth);
