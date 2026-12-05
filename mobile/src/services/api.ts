import { auth } from '@/lib/firebase';

/** Base URL of the server in server/ (EXPO_PUBLIC_AI_URL in mobile/.env), or undefined when not set. */
export const SERVER_URL = process.env.EXPO_PUBLIC_AI_URL?.replace(/\/$/, '');

/** The error of every server feature while EXPO_PUBLIC_AI_URL is empty. */
export const SERVER_MISSING = 'Sunucu bağlı değil. mobile/.env içinde EXPO_PUBLIC_AI_URL ayarlı olmalı; ekledikten sonra npx expo start -c ile yeniden başlat.';

/** Calls `server/app/api` as the signed-in user; the server verifies the Firebase ID token. Errors are Turkish sentences. */
export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  if (!SERVER_URL) throw new Error(SERVER_MISSING);
  const token = await auth.currentUser?.getIdToken();
  let res: Response;
  try {
    res = await fetch(`${SERVER_URL}/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Sunucuya bağlanılamadı. İnternet bağlantını ve sunucunun açık olduğunu kontrol et.');
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  // The server's error messages are written to be shown to the person.
  if (!res.ok || !data) throw new Error(data?.error ?? `Sunucu bir hata verdi (${res.status}). Biraz sonra tekrar dene.`);
  return data;
}
