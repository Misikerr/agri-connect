import { useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ApiError, resolveMediaUrl, uploadImageAsset } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { nativeAssetToDataUrl, pickWebImageFiles, type PreparedImagePayload } from '@/utils/uploadImage';
import { colors, radius, spacing } from '@/theme/tokens';

type Props = {
  images: string[];
  onChange: (next: string[]) => void;
  maxImages?: number;
};

type InputMode = 'file' | 'link';

export function ProductImagePicker({ images, onChange, maxImages = 8 }: Props) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<InputMode>('file');
  const [linkInput, setLinkInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [localPreviews, setLocalPreviews] = useState<Record<string, string>>({});
  const [failedRemote, setFailedRemote] = useState<Record<string, boolean>>({});

  const remaining = Math.max(0, maxImages - images.length);
  const coverUri = images[0];
  const coverPreviewUri = coverUri ? (failedRemote[coverUri] ? localPreviews[coverUri] : (localPreviews[coverUri] || resolveMediaUrl(coverUri))) : undefined;

  async function uploadPrepared(items: PreparedImagePayload[], asCover: boolean) {
    if (!items.length) return;
    setUploading(true);
    setError('');
    try {
      const uploadedUrls: string[] = [];
      const previewUpdates: Record<string, string> = {};
      const limit = asCover ? 1 : remaining;
      for (const item of items.slice(0, limit)) {
        const result = await uploadImageAsset(item);
        uploadedUrls.push(result.url);
        previewUpdates[result.url] = item.dataUrl;
      }
      if (Object.keys(previewUpdates).length) {
        setLocalPreviews(prev => ({ ...prev, ...previewUpdates }));
      }
      if (uploadedUrls.length) {
        if (asCover) {
          const rest = images.slice(1).filter(u => u !== uploadedUrls[0]);
          onChange([uploadedUrls[0]!, ...rest].slice(0, maxImages));
        } else {
          onChange([...images, ...uploadedUrls].slice(0, maxImages));
        }
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : 'Image upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function pickImages(asCover: boolean) {
    if (uploading || (!asCover && remaining === 0)) return;
    setError('');

    if (Platform.OS === 'web') {
      try {
        setUploading(true);
        const prepared = await pickWebImageFiles(asCover ? 1 : remaining);
        if (!prepared.length) {
          setUploading(false);
          return;
        }
        await uploadPrepared(prepared, asCover);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Could not read the selected image');
        setUploading(false);
      }
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError('Allow photo library access so you can attach product photos from your device.');
      return;
    }

    const allowMulti = !asCover && remaining > 1;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: allowMulti,
      ...(allowMulti ? { selectionLimit: remaining } : {}),
      quality: 0.72,
      base64: true
    });

    if (result.canceled || !result.assets.length) return;
    setUploading(true);
    try {
      const prepared = await Promise.all(
        result.assets.slice(0, asCover ? 1 : remaining).map(async asset => ({
          dataUrl: await nativeAssetToDataUrl(asset),
          filename: asset.fileName ?? undefined
        }))
      );
      await uploadPrepared(prepared, asCover);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not read the selected photo');
      setUploading(false);
    }
  }

  async function takePhoto(asCover: boolean) {
    if (uploading || Platform.OS === 'web' || (!asCover && remaining === 0)) return;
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
      await uploadPrepared([{ dataUrl, filename: asset.fileName ?? undefined }], asCover);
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
          <AppText variant="title">{t('coverPhotosTitle')}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {t('coverPhotosSub', { count: images.length, max: maxImages })}
          </AppText>
        </View>
      </View>

      {coverUri && coverPreviewUri ? (
        <View style={styles.coverCard}>
          <Image
            source={{ uri: coverPreviewUri }}
            style={styles.coverImage}
            resizeMode="cover"
            onError={() => setFailedRemote(prev => ({ ...prev, [coverUri]: true }))}
          />
          <View style={styles.coverOverlay}>
            <View style={[styles.badge, styles.coverBadge]}>
              <AppText variant="micro" color={colors.white}>
                COVER PHOTO
              </AppText>
            </View>
            <Pressable
              onPress={() => removeAt(0)}
              accessibilityRole="button"
              accessibilityLabel="Remove cover photo"
              style={styles.removeBtn}
            >
              <Ionicons name="close" size={14} color={colors.white} />
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.tabs}>
        <Pressable
          onPress={() => { setMode('file'); setError(''); }}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'file' }}
          style={[styles.tab, mode === 'file' && styles.tabActive]}
        >
          <Ionicons name="cloud-upload-outline" size={16} color={mode === 'file' ? colors.white : colors.primaryDark} />
          <AppText variant="label" color={mode === 'file' ? colors.white : colors.primaryDark}>
            {t('uploadFileTab')}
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
            {t('imageLinkTab')}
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
            {uploading
              ? t('uploadingPhoto')
              : coverUri
                ? t('replaceOrAddPhotos')
                : t('attachYourCoverPhoto')}
          </AppText>
          <AppText variant="caption" color={colors.muted} style={styles.dropSub}>
            Supports JPEG, PNG, WebP, or GIF (up to 10 MB each)
          </AppText>
          <View style={styles.uploadButtons}>
            <PrimaryButton
              label={coverUri ? t('replaceCoverPhotoBtn') : t('attachCoverPhotoBtn')}
              icon="image-outline"
              size="sm"
              disabled={uploading}
              onPress={() => void pickImages(true)}
            />
            {coverUri && remaining > 0 ? (
              <PrimaryButton
                label={t('addMorePhotosBtn')}
                icon="add-circle-outline"
                variant="secondary"
                size="sm"
                disabled={uploading}
                onPress={() => void pickImages(false)}
              />
            ) : null}
            {Platform.OS !== 'web' ? (
              <PrimaryButton
                label={t('takePhotoBtn')}
                icon="camera-outline"
                variant="outline"
                size="sm"
                disabled={uploading || (Boolean(coverUri) && remaining === 0)}
                onPress={() => void takePhoto(!coverUri)}
              />
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.linkPanel}>
          <FormField
            label={t('pasteImageUrl')}
            value={linkInput}
            onChangeText={setLinkInput}
            placeholder="https://example.com/harvest-photo.jpg"
            autoCapitalize="none"
            keyboardType="url"
            icon="link-outline"
            onSubmitEditing={addImageLink}
          />
          <PrimaryButton
            label={coverUri ? t('addImageLink') : t('setLinkAsCover')}
            icon="add-circle-outline"
            variant="secondary"
            size="sm"
            disabled={!linkInput.trim() || remaining === 0}
            onPress={addImageLink}
          />
        </View>
      )}

      {error ? <Notice tone="error" message={error} /> : null}

      {images.length > 1 ? (
        <View style={styles.gallery}>
          {images.map((uri, index) => {
            if (index === 0) return null;
            const previewUri = failedRemote[uri] ? localPreviews[uri] : (localPreviews[uri] || resolveMediaUrl(uri));
            const isUploaded = uri.startsWith('/uploads/');
            return (
              <View key={`${uri}-${index}`} style={styles.thumbCard}>
                {previewUri ? (
                  <Image
                    source={{ uri: previewUri }}
                    style={styles.thumbImage}
                    resizeMode="cover"
                    onError={() => setFailedRemote(prev => ({ ...prev, [uri]: true }))}
                  />
                ) : null}
                <View style={styles.thumbTop}>
                  <View style={[styles.badge, styles.sourceBadge]}>
                    <AppText variant="micro" color={colors.textSecondary}>
                      {isUploaded ? 'FILE' : 'LINK'}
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
                <Pressable onPress={() => makeCover(index)} style={styles.coverAction}>
                  <AppText variant="micro" color={colors.white}>
                    {t('setAsCover')}
                  </AppText>
                </Pressable>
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
  coverCard: {
    width: '100%',
    height: 186,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1.5,
    borderColor: colors.primary,
    position: 'relative'
  },
  coverImage: { width: '100%', height: '100%' },
  coverOverlay: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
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
  badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  coverBadge: { backgroundColor: colors.primary },
  sourceBadge: { backgroundColor: 'rgba(255,255,255,0.92)' },
  removeBtn: {
    width: 24,
    height: 24,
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
