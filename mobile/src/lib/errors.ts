/** Turns Firebase error codes into a sentence a person can act on. */
export function friendlyError(e: unknown): string {
  const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
  if (code.startsWith('auth/api-key-not-valid') || code === 'auth/invalid-api-key') {
    return 'mobile/.env içindeki Firebase ayarları geçersiz. Firebase console → Project settings → Your apps kısmından tekrar kopyala, sonra npx expo start -c ile yeniden başlat.';
  }
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-posta ya da şifre yanlış.';
    case 'auth/invalid-email':
      return 'E-posta adresi geçerli görünmüyor.';
    case 'auth/email-already-in-use':
      return 'Bu e-postayla zaten bir hesap var. Giriş yap.';
    case 'auth/weak-password':
      return 'Şifre en az 6 karakter olmalı.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Bu giriş yöntemi kapalı. Firebase console → Authentication → Sign-in method kısmından aç.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return "Firebase'e bağlanılamadı. İnternet bağlantını kontrol et.";
    case 'permission-denied':
      return 'Firestore isteği reddetti. firestore.rules dosyasını Firebase console → Firestore → Rules kısmında yayınla.';
    default:
      // A fetch outside services/api.ts: React Native says "Network request failed", browsers "Failed to fetch".
      if (e instanceof TypeError && /network request failed|failed to fetch|load failed/i.test(e.message)) {
        return 'Bağlantı kurulamadı. İnternet bağlantını kontrol et.';
      }
      return e instanceof Error ? e.message : 'Bir şeyler ters gitti.';
  }
}
