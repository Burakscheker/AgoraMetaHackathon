import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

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
}

const MAX_BYTES = 300_000;
const STEPS = [
  { width: 720, quality: 0.5 },
  { width: 560, quality: 0.4 },
  { width: 420, quality: 0.35 },
] as const;

/** Opens the camera or the photo library; null if the person cancels. */
export async function pickImage(source: 'camera' | 'library'): Promise<PickedImage | null> {
  const permission =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error(source === 'camera' ? 'Camera access is off. Allow it in the phone settings.' : 'Photo access is off. Allow it in the phone settings.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  return compress(result.assets[0].uri);
}

/** Resizes to a JPEG and steps the size down until it fits under MAX_BYTES. */
export async function compress(uri: string): Promise<PickedImage> {
  for (const step of STEPS) {
    const context = ImageManipulator.manipulate(uri);
    context.resize({ width: step.width });
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ compress: step.quality, format: SaveFormat.JPEG, base64: true });
    const base64 = saved.base64 ?? '';
    const bytes = Math.ceil((base64.length * 3) / 4);
    if (base64 && bytes <= MAX_BYTES) return { uri: `data:image/jpeg;base64,${base64}`, base64, bytes };
  }
  throw new Error('This photo is too large even after shrinking it. Try another one.');
}
