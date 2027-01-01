import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File as ExpoFile } from 'expo-file-system';
import { uploadImageAsset } from '@/services/api';

export interface PreparedImagePayload {
  dataUrl: string;
  filename?: string;
}

/** Ensure a base64 data URL carries an image/* MIME prefix so backend upload validation succeeds. */
export function ensureImageDataUrl(rawDataUrl: string, fallbackMime = 'image/jpeg'): string {
  const trimmed = rawDataUrl.trim();
  const match = /^data:([^;]*);base64,(.+)$/is.exec(trimmed);
  if (match && match[2]) {
    const mime = match[1]?.startsWith('image/') ? match[1] : fallbackMime;
    return `data:${mime};base64,${match[2]}`;
  }
  return trimmed;
}

export function readWebFileAsDataUrl(file: globalThis.File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const fallbackMime = file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg';
        resolve(ensureImageDataUrl(reader.result, fallbackMime));
      } else {
        reject(new Error('Could not read the selected file'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected file'));
    reader.readAsDataURL(file);
  });
}

export async function optimizeWebImage(file: globalThis.File): Promise<string> {
  const rawDataUrl = await readWebFileAsDataUrl(file);
  if (typeof document === 'undefined' || file.type === 'image/gif' || file.size <= 1_200_000) {
    return rawDataUrl;
  }

  return await new Promise(resolve => {
    const img = new window.Image();
    img.onload = () => {
      const maxDimension = 1600;
      const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round((img.width || 1) * scale));
      const height = Math.max(1, Math.round((img.height || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const targetType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      resolve(canvas.toDataURL(targetType, 0.84));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function nativeAssetToDataUrl(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const mimeType = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
  if (asset.base64) {
    return `data:${mimeType};base64,${asset.base64}`;
  }
  try {
    const file = new ExpoFile(asset.uri);
    const base64 = await file.base64();
    if (base64) return `data:${mimeType};base64,${base64}`;
  } catch {
    // Fall back to fetch + FileReader for content:// URIs on Android.
  }
  const response = await fetch(asset.uri);
  const blob = await response.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(ensureImageDataUrl(reader.result, mimeType));
      } else {
        reject(new Error('Could not read selected image'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.readAsDataURL(blob);
  });
}

export function pickWebImageFiles(maxCount: number): Promise<PreparedImagePayload[]> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || maxCount <= 0) {
      resolve([]);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = maxCount > 1;
    input.onchange = async () => {
      const files = Array.from(input.files ?? []).slice(0, maxCount);
      if (!files.length) {
        resolve([]);
        return;
      }
      try {
        const prepared = await Promise.all(
          files.map(async file => ({
            dataUrl: await optimizeWebImage(file),
            filename: file.name
          }))
        );
        resolve(prepared);
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}

/** Pick a single image from gallery or web file input and upload it to /api/uploads/image. */
export async function pickAndUploadSingleImage(): Promise<string | null> {
  if (Platform.OS === 'web') {
    const prepared = await pickWebImageFiles(1);
    if (!prepared[0]) return null;
    const uploaded = await uploadImageAsset(prepared[0]);
    return uploaded.url;
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Allow photo library access to upload an image.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: false,
    quality: 0.72,
    base64: true
  });
  if (result.canceled || !result.assets[0]) return null;
  const dataUrl = await nativeAssetToDataUrl(result.assets[0]);
  const uploaded = await uploadImageAsset({ dataUrl, filename: result.assets[0].fileName ?? undefined });
  return uploaded.url;
}
