import { useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File as ExpoFile } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ApiError, resolveMediaUrl, uploadImageAsset } from '@/services/api';
import { colors, radius, spacing } from '@/theme/tokens';

type Props = {
  images: string[];
  onChange: (next: string[]) => void;
  maxImages?: number;
};

type InputMode = 'file' | 'link';

function readFileAsDataUrlWeb(file: globalThis.File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected file'));
    };
    reader.onerror = () => reject(new Error('Could not read the selected file'));
    reader.readAsDataURL(file);
  });
}

async function optimizeWebImage(file: globalThis.File): Promise<string> {
  const rawDataUrl = await readFileAsDataUrlWeb(file);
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

async function nativeAssetToDataUrl(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  const mimeType = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
  if (asset.base64) {
    return `data:${mimeType};base64,${asset.base64}`;
  }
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

export function ProductImagePicker({ images, onChange, maxImages = 8 }: Props) {
  const [mode, setMode] = useState<InputMode>('file');
  const [linkInput, setLinkInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const remaining = Math.max(0, maxImages - images.length);

  async function uploadDataUrls(items: Array<{ dataUrl: string; filename?: string }>) {
    if (!items.length) return;
    setUploading(true);
    setError('');
    try {
      const uploadedUrls: string[] = [];
      for (const item of items.slice(0, remaining)) {
        const result = await uploadImageAsset(item);
        uploadedUrls.push(result.url);
      }
      if (uploadedUrls.length) {
        onChange([...images, ...uploadedUrls].slice(0, maxImages));
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : 'Image upload failed');
    } finally {
      setUploading(false);
    }
  }

  function pickFilesOnWeb() {
    if (typeof document === 'undefined' || remaining === 0 || uploading) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp,image/gif';
    input.multiple = remaining > 1;
    input.onchange = async () => {
      const files = Array.from(input.files ?? []).slice(0, remaining);
      if (!files.length) return;
      setUploading(true);
      setError('');
      try {
        const prepared = await Promise.all(
          files.map(async file => ({
            dataUrl: await optimizeWebImage(file),
            filename: file.name
          }))
        );
        await uploadDataUrls(prepared);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Could not prepare the selected image');
        setUploading(false);
      }
    };
    input.click();
  }

  async function pickFromLibrary() {
    if (remaining === 0 || uploading) return;
    if (Platform.OS === 'web') {
      pickFilesOnWeb();
      return;
    }

    setError('');
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Allow photo library access so you can attach product photos from your device.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: remaining > 1,
      selectionLimit: remaining,
      quality: 0.72,
      base64: true
    });

    if (result.canceled || !result.assets.length) return;
    setUploading(true);
    try {
      const prepared = await Promise.all(
        result.assets.slice(0, remaining).map(async asset => ({
          dataUrl: await nativeAssetToDataUrl(asset),
          filename: asset.fileName ?? undefined
        }))
      );
      await uploadDataUrls(prepared);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not read the selected photo');
      setUploading(false);
    }
  }

  async function takePhoto() {
    if (remaining === 0 || uploading || Platform.OS === 'web') return;
    setError('');
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setError('Allow camera access to take a product photo.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.72,
      base64: true
    });

    if (result.canceled || !result.assets.length) return;
    const asset = result.assets[0];
    if (!asset) return;
    setUploading(true);
    try {
      const dataUrl = await nativeAssetToDataUrl(asset);
      await uploadDataUrls([{ dataUrl, filename: asset.fileName ?? undefined }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not capture photo');
      setUploading(false);
    }
  }

  function addImageLink() {
    setError('');
    const trimmed = linkInput.trim();
    if (!trimmed) return;
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      setError('Enter a valid image URL starting with https:// or http://');
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      setError('Image link must start with https:// or http://');
      return;
    }
    if (images.includes(trimmed)) {
      setError('This image link is already added.');
      return;
    }
    if (images.length >= maxImages) {
      setError(`You can attach up to ${maxImages} images.`);
      return;
    }
    onChange([...images, trimmed]);
    setLinkInput('');
  }

  function removeAt(index: number) {
    onChange(images.filter((_, idx) => idx !== index));
  }

  function makeCover(index: number) {
    if (index === 0) return;
    const target = images[index];
    if (!target) return;
    onChange([target, ...images.filter((_, idx) => idx !== index)]);
  }

  return (
    <SurfaceCard style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <AppText variant="title">Product photos</AppText>
          <AppText variant="caption" color={colors.muted}>
            Upload directly from your device or paste an image link ({images.length}/{maxImages})
          </AppText>
        </View>
      </View>

      <View style={styles.tabs}>
        <Pressable
          onPress={() => { setMode('file'); setError(''); }}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'file' }}
          style={[styles.tab, mode === 'file' && styles.tabActive]}
        >
          <Ionicons name="cloud-upload-outline" size={16} color={mode === 'file' ? colors.white : colors.primaryDark} />
          <AppText variant="label" color={mode === 'file' ? colors.white : colors.primaryDark}>
            Upload file
          </AppText>
        </Pressable>
        <Pressable
          onPress={() => { setMode('link'); setError(''); }}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'link' }}
          style={[styles.tab, mode === 'link' && styles.tabActive]}
        >
          <Ionicons name="link-outline" size={16} color={mode === 'link' ? colors.white : colors.primaryDark} />
          <AppText variant="label" color={mode === 'link' ? colors.white : colors.primaryDark}>
            Image link
          </AppText>
        </Pressable>
      </View>

      {mode === 'file' ? (
        <View style={styles.dropZone}>
          <View style={styles.dropIcon}>
            {uploading ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Ionicons name="images-outline" size={26} color={colors.primary} />
            )}
          </View>
          <AppText variant="label" color={colors.text}>
            {uploading ? 'Uploading photo…' : remaining === 0 ? `Maximum of ${maxImages} photos reached` : 'Add photos directly from your device'}
          </AppText>
          <AppText variant="caption" color={colors.muted} style={styles.dropSub}>
            Supports JPEG, PNG, WebP, or GIF (up to 10 MB each)
          </AppText>
          <View style={styles.uploadButtons}>
            <PrimaryButton
              label={Platform.OS === 'web' ? 'Choose image file' : 'Choose from gallery'}
              icon="folder-open-outline"
              size="sm"
              disabled={uploading || remaining === 0}
              onPress={() => void pickFromLibrary()}
            />
            {Platform.OS !== 'web' ? (
              <PrimaryButton
                label="Take photo"
                icon="camera-outline"
                variant="secondary"
                size="sm"
                disabled={uploading || remaining === 0}
                onPress={() => void takePhoto()}
              />
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.linkPanel}>
          <FormField
            label="Paste public image URL"
            value={linkInput}
            onChangeText={setLinkInput}
            placeholder="https://example.com/harvest-photo.jpg"
            autoCapitalize="none"
            keyboardType="url"
            icon="link-outline"
            onSubmitEditing={addImageLink}
          />
          <PrimaryButton
            label="Add image link"
            icon="add-circle-outline"
            variant="secondary"
            size="sm"
            disabled={!linkInput.trim() || remaining === 0}
            onPress={addImageLink}
          />
        </View>
      )}

      {error ? <Notice tone="error" message={error} /> : null}

      {images.length > 0 ? (
        <View style={styles.gallery}>
          {images.map((uri, index) => {
            const previewUri = resolveMediaUrl(uri);
            const isUploaded = uri.startsWith('/uploads/');
            return (
              <View key={`${uri}-${index}`} style={styles.thumbCard}>
                <Image source={{ uri: previewUri }} style={styles.thumbImage} resizeMode="cover" />
                <View style={styles.thumbTop}>
                  <View style={[styles.badge, index === 0 ? styles.coverBadge : styles.sourceBadge]}>
                    <AppText variant="micro" color={index === 0 ? colors.white : colors.textSecondary}>
                      {index === 0 ? 'COVER' : isUploaded ? 'FILE' : 'LINK'}
                    </AppText>
                  </View>
                  <Pressable
                    onPress={() => removeAt(index)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove photo ${index + 1}`}
                    style={styles.removeBtn}
                  >
                    <Ionicons name="close" size={14} color={colors.white} />
                  </Pressable>
                </View>
                {index > 0 ? (
                  <Pressable onPress={() => makeCover(index)} style={styles.coverAction}>
                    <AppText variant="micro" color={colors.white}>
                      Set as cover
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerText: { flex: 1, gap: 2 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    padding: 4,
    borderRadius: radius.md,
    gap: 4
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.sm
  },
  tabActive: { backgroundColor: colors.primary },
  dropZone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs + 2
  },
  dropIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2
  },
  dropSub: { textAlign: 'center' },
  uploadButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.xs },
  linkPanel: { gap: spacing.sm },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumbCard: {
    width: 112,
    height: 112,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative'
  },
  thumbImage: { width: '100%', height: '100%' },
  thumbTop: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  badge: { borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 },
  coverBadge: { backgroundColor: colors.primary },
  sourceBadge: { backgroundColor: 'rgba(255,255,255,0.92)' },
  removeBtn: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(17, 28, 22, 0.72)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  coverAction: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(17, 28, 22, 0.68)',
    paddingVertical: 4,
    alignItems: 'center'
  }
});
