import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File as ExpoFile } from 'expo-file-system';
import { uploadImageAsset } from '@/services/api';

async function assetToDataUrl(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const mimeType = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
  if (asset.base64) return `data:${mimeType};base64,${asset.base64}`;
  try {
    const file = new ExpoFile(asset.uri);
    const base64 = await file.base64();
    return `data:${mimeType};base64,${base64}`;
  } catch {
    const response = await fetch(asset.uri);
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Could not read selected image'));
      };
      reader.onerror = () => reject(new Error('Could not read selected image'));
      reader.readAsDataURL(blob);
    });
  }
}

/** Pick a single image from gallery or web file input and upload it to /api/uploads/image. */
export async function pickAndUploadSingleImage(): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') return null;
    return await new Promise<string | null>((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp,image/gif';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) { resolve(null); return; }
        try {
          const dataUrl = await new Promise<string>((res, rej) => {
            const reader = new FileReader();
            reader.onload = () => (typeof reader.result === 'string' ? res(reader.result) : rej(new Error('Could not read file')));
            reader.onerror = () => rej(new Error('Could not read file'));
            reader.readAsDataURL(file);
          });
          const uploaded = await uploadImageAsset({ dataUrl, filename: file.name });
          resolve(uploaded.url);
        } catch (err) {
          reject(err);
        }
      };
      input.click();
    });
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Allow photo library access to upload a verification document.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.72,
    base64: true
  });
  if (result.canceled || !result.assets[0]) return null;
  const dataUrl = await assetToDataUrl(result.assets[0]);
  const uploaded = await uploadImageAsset({ dataUrl, filename: result.assets[0].fileName ?? undefined });
  return uploaded.url;
}
