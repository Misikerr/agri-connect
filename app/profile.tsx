import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RoleGuard } from '@/components/RoleGuard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ApiError, resolveMediaUrl } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { pickAndUploadSingleImage } from '@/utils/uploadImage';
import { colors, radius, spacing } from '@/theme/tokens';

const profileRoles = ['farmer', 'buyer', 'transporter', 'admin'] as const;

export default function ProfilePage() {
  return (
    <RoleGuard role={[...profileRoles]}>
      <ProfileForm />
    </RoleGuard>
  );
}

function ProfileForm() {
  const { user, updateProfile, signOut } = useSession();
  const { t, tRole, tStatus } = useLanguage();
  const [values, setValues] = useState({
    fullName: '',
    email: '',
    region: '',
    zone: '',
    woreda: '',
    address: '',
    farmName: '',
    businessName: '',
    vehicleType: '',
    vehicleCapacity: '',
    operatingAreas: '',
    verificationDocLabel: '',
    verificationDocUrl: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  useEffect(() => {
    if (!user) return;
    setValues({
      fullName: user.fullName,
      email: user.email ?? '',
      region: user.region ?? '',
      zone: user.zone ?? '',
      woreda: user.woreda ?? '',
      address: user.address ?? '',
      farmName: user.farmName ?? '',
      businessName: user.businessName ?? '',
      vehicleType: user.vehicleType ?? '',
      vehicleCapacity: user.vehicleCapacity?.toString() ?? '',
      operatingAreas: user.operatingAreas?.join(', ') ?? '',
      verificationDocLabel: user.verificationDocLabel ?? '',
      verificationDocUrl: user.verificationDocUrl ?? ''
    });
  }, [user]);

  const field = (key: keyof typeof values) => (value: string) =>
    setValues(previous => ({ ...previous, [key]: value }));

  async function uploadVerificationDocument() {
    setError('');
    setSuccess('');
    setUploadingDoc(true);
    try {
      const url = await pickAndUploadSingleImage();
      if (url) {
        setValues(previous => ({ ...previous, verificationDocUrl: url }));
        setSuccess('Document uploaded. Tap Save profile to attach it to your account.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Document upload failed');
    } finally {
      setUploadingDoc(false);
    }
  }

  async function save() {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await updateProfile({
        ...values,
        email: values.email.trim() || undefined,
        vehicleCapacity: values.vehicleCapacity ? Number(values.vehicleCapacity) : undefined,
        operatingAreas: values.operatingAreas
          .split(',')
          .map(area => area.trim())
          .filter(Boolean),
        verificationDocLabel: values.verificationDocLabel.trim() || undefined,
        verificationDocUrl: values.verificationDocUrl.trim() || undefined
      });
      setSuccess('Profile saved.');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Profile could not be saved');
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const docPreviewUri = resolveMediaUrl(values.verificationDocUrl);

  return (
    <AppScreen headerTitle={t('profile')} showBack>
      <PageTitle
        eyebrow={tRole(user.role)}
        title={t('profile')}
        subtitle={`${t('phoneNumber')}: ${user.phoneNumber}`}
      />
      <Notice
        message={t('verificationNotice', { status: tStatus(user.accountStatus) })}
        tone={user.accountStatus === 'verified' ? 'success' : 'warning'}
      />
      {error ? <Notice tone="error" message={error} /> : null}
      {success ? <Notice tone="success" message={success} /> : null}

      <SurfaceCard>
        <AppText variant="title">{t('language')}</AppText>
        <LanguageSwitcher compact />
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">{t('personalLocationDetails')}</AppText>
        <FormField label={t('fullName')} value={values.fullName} onChangeText={field('fullName')} icon="person-outline" />
        <FormField
          label={t('email')}
          value={values.email}
          onChangeText={field('email')}
          keyboardType="email-address"
          autoCapitalize="none"
          icon="mail-outline"
        />
        <FormField label={t('region')} value={values.region} onChangeText={field('region')} icon="location-outline" />
        <View style={styles.row}>
          <View style={styles.half}>
            <FormField label={t('zone')} value={values.zone} onChangeText={field('zone')} />
          </View>
          <View style={styles.half}>
            <FormField label={t('woreda')} value={values.woreda} onChangeText={field('woreda')} />
          </View>
        </View>
        <FormField label={t('addressLabel')} value={values.address} onChangeText={field('address')} multiline />
      </SurfaceCard>

      {user.role !== 'admin' ? (
        <>
          <SurfaceCard>
            <AppText variant="title">{t('roleDetails')}</AppText>
            {user.role === 'farmer' ? (
              <FormField label={t('farmName')} value={values.farmName} onChangeText={field('farmName')} icon="leaf-outline" />
            ) : null}
            {user.role === 'buyer' ? (
              <FormField label={t('businessName')} value={values.businessName} onChangeText={field('businessName')} icon="storefront-outline" />
            ) : null}
            {user.role === 'transporter' ? (
              <>
                <FormField label={t('vehicleType')} value={values.vehicleType} onChangeText={field('vehicleType')} icon="car-outline" />
                <FormField
                  label={t('vehicleCapacityKg')}
                  value={values.vehicleCapacity}
                  onChangeText={field('vehicleCapacity')}
                  keyboardType="numeric"
                />
                <FormField
                  label={t('operatingRegionsComma')}
                  value={values.operatingAreas}
                  onChangeText={field('operatingAreas')}
                  placeholder="Oromia, Addis Ababa"
                />
              </>
            ) : null}
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="title">{t('verificationDoc')}</AppText>
            <AppText variant="caption" color={colors.muted}>
              {t('verificationDocSub')}
            </AppText>
            <FormField
              label={t('documentTypeLabel')}
              value={values.verificationDocLabel}
              onChangeText={field('verificationDocLabel')}
              placeholder={t('documentTypeLabel')}
              icon="document-text-outline"
            />
            {docPreviewUri ? (
              <Image source={{ uri: docPreviewUri }} style={styles.docPreview} resizeMode="cover" />
            ) : null}
            <PrimaryButton
              label={uploadingDoc ? t('uploading') : values.verificationDocUrl ? t('replaceDoc') : t('uploadDoc')}
              icon="cloud-upload-outline"
              variant="secondary"
              size="sm"
              loading={uploadingDoc}
              disabled={uploadingDoc || busy}
              onPress={() => void uploadVerificationDocument()}
            />
          </SurfaceCard>
        </>
      ) : null}

      <PrimaryButton
        label={busy ? t('saving') : t('saveProfile')}
        icon="checkmark-circle-outline"
        loading={busy}
        disabled={busy || !values.fullName.trim()}
        onPress={() => void save()}
      />
      <AppText variant="caption" color={colors.muted}>
        {t('profileRoleNote')}
      </AppText>
      <PrimaryButton label={t('signOut')} variant="outline" icon="log-out-outline" onPress={() => void signOut()} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  half: { flex: 1, minWidth: 140 },
  docPreview: { width: '100%', height: 180, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }
});
