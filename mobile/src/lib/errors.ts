/** Turns Firebase error codes into a sentence a person can act on. */
export function friendlyError(e: unknown): string {
  const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
  if (code.startsWith('auth/api-key-not-valid') || code === 'auth/invalid-api-key') {
    return 'The Firebase config in mobile/.env is not valid. Copy it again from Firebase console → Project settings → Your apps, then restart with npx expo start -c.';
  }
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Wrong email or password.';
    case 'auth/invalid-email':
      return 'That email address does not look right.';
    case 'auth/email-already-in-use':
      return 'There is already an account with this email. Sign in instead.';
    case 'auth/weak-password':
      return 'Use a password with at least 6 characters.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'This sign-in method is off. Turn it on in Firebase console → Authentication → Sign-in method.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'No connection to Firebase. Check the internet connection.';
    case 'permission-denied':
      return 'Firestore refused the request. Publish firestore.rules in Firebase console → Firestore → Rules.';
    default:
      return e instanceof Error ? e.message : 'Something went wrong.';
  }
}
