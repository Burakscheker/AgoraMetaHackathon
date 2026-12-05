import * as Clipboard from 'expo-clipboard';
import { Share } from 'react-native';

/**
 * Opens the system share sheet with `message`: Agora has no messaging of its own. Where there is
 * no share sheet (most desktop browsers) the text is copied instead and 'copied' comes back.
 */
export async function shareOrCopy(message: string): Promise<'sheet' | 'copied'> {
  try {
    await Share.share({ message });
    return 'sheet';
  } catch (e) {
    // The browser's own share dialog was closed without sharing.
    if (e instanceof Error && e.name === 'AbortError') return 'sheet';
    await Clipboard.setStringAsync(message);
    return 'copied';
  }
}
