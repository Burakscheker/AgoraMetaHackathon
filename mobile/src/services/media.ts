import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/**
 * Photos for posts and meals. The free Firebase plan has no Cloud Storage, so a photo is shrunk
 * and kept inside its Firestore document as a data URI (documents max out at 1 MiB).
 * Moving to Cloud Storage or another image host only changes this file.
 */

export interface PickedImage {
  /** data:image/jpeg;base64,… — usable directly as an <Image> source and as a Firestore field. */
  uri: string;
  base64: string;
  bytes: number;
  /** A 160px-wide data URI (a few KB) for lists. Saved meals keep this, so a month of meals stays a small read. */
  thumb: string;
}

const MAX_BYTES = 300_000;
const STEPS = [
  { width: 720, quality: 0.5 },
  { width: 560, quality: 0.4 },
  { width: 420, quality: 0.35 },
] as const;

/** Opens the camera or the photo library; null if the person cancels. */
export async function pickImage(source: 'camera' | 'library'): Promise<PickedImage | null> {
  if (Platform.OS === 'web') return pickWebFile(source);
  const permission =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(source === 'camera' ? 'Camera access is off. Turn it on in your phone settings.' : 'Photo access is off. Turn it on in your phone settings.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  return compress(result.assets[0].uri);
}

async function jpeg(uri: string, width: number, quality: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG, base64: true });
  return saved.base64 ?? '';
}

/** Resizes to a JPEG and steps the size down until it fits under MAX_BYTES; also makes the list thumbnail. */
export async function compress(uri: string): Promise<PickedImage> {
  for (const step of STEPS) {
    const base64 = await jpeg(uri, step.width, step.quality);
    const bytes = Math.ceil((base64.length * 3) / 4);
    if (base64 && bytes <= MAX_BYTES) {
      const thumb = await jpeg(uri, 160, 0.5);
      return { uri: `data:image/jpeg;base64,${base64}`, base64, bytes, thumb: `data:image/jpeg;base64,${thumb}` };
    }
  }
  throw new Error('The photo is still too large after shrinking. Try another photo.');
}

/**
 * On the web the browser's own file input: phones offer "Take photo" for capture="environment".
 * It needs no camera permission, so it also works on a plain-HTTP site, where the live camera is blocked.
 */
function pickWebFile(source: 'camera' | 'library'): Promise<PickedImage | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (source === 'camera') input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    input.onchange = () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return resolve(null);
      compress(URL.createObjectURL(file)).then(resolve, reject);
    };
    // Closing the picker without a photo: 'cancel' where the browser has it.
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    document.body.appendChild(input);
    input.click();
  });
}

/** The live camera works only on HTTPS (or localhost) in a browser. */
export const liveCameraBlocked = () => Platform.OS === 'web' && typeof window !== 'undefined' && !window.isSecureContext;
