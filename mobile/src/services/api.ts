import { auth } from '@/lib/firebase';

/** Base URL of the server in server/ (EXPO_PUBLIC_AI_URL in mobile/.env), or undefined when not set. */
export const SERVER_URL = process.env.EXPO_PUBLIC_AI_URL?.replace(/\/$/, '');

/** Calls `server/app/api` as the signed-in user; the server verifies the Firebase ID token. */
export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  if (!SERVER_URL) throw new Error('The server is not connected. Set EXPO_PUBLIC_AI_URL in mobile/.env.');
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(`${SERVER_URL}/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  // The server's error messages are written to be shown to the person.
  if (!res.ok || !data) throw new Error(data?.error ?? `Server ${path} answered ${res.status}.`);
  return data;
}
