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
  const { t } = useLanguage();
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
        eyebrow={user.role}
        title={t('profile')}
        subtitle={`Phone: ${user.phoneNumber}`}
      />
      <Notice
        message={`Verification status: ${user.accountStatus}. Verified accounts can place orders, publish listings, or claim deliveries.`}
        tone={user.accountStatus === 'verified' ? 'success' : 'warning'}
      />
      {error ? <Notice tone="error" message={error} /> : null}
      {success ? <Notice tone="success" message={success} /> : null}

      <SurfaceCard>
        <AppText variant="title">{t('language')}</AppText>
        <LanguageSwitcher compact />
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">Personal & location details</AppText>
        <FormField label="Full name" value={values.fullName} onChangeText={field('fullName')} icon="person-outline" />
        <FormField
          label="Email"
          value={values.email}
          onChangeText={field('email')}
          keyboardType="email-address"
          autoCapitalize="none"
          icon="mail-outline"
        />
        <FormField label="Region" value={values.region} onChangeText={field('region')} icon="location-outline" />
        <View style={styles.row}>
          <View style={styles.half}>
            <FormField label="Zone" value={values.zone} onChangeText={field('zone')} />
          </View>
          <View style={styles.half}>
            <FormField label="Woreda" value={values.woreda} onChangeText={field('woreda')} />
          </View>
        </View>
        <FormField label="Farm, business, or pickup address" value={values.address} onChangeText={field('address')} multiline />
      </SurfaceCard>

      {user.role !== 'admin' ? (
        <>
          <SurfaceCard>
            <AppText variant="title">Role details</AppText>
            {user.role === 'farmer' ? (
              <FormField label="Farm name" value={values.farmName} onChangeText={field('farmName')} icon="leaf-outline" />
            ) : null}
            {user.role === 'buyer' ? (
              <FormField label="Business name" value={values.businessName} onChangeText={field('businessName')} icon="storefront-outline" />
            ) : null}
            {user.role === 'transporter' ? (
              <>
                <FormField label="Vehicle type" value={values.vehicleType} onChangeText={field('vehicleType')} icon="car-outline" />
                <FormField
                  label="Vehicle capacity in kg"
                  value={values.vehicleCapacity}
                  onChangeText={field('vehicleCapacity')}
                  keyboardType="numeric"
                />
                <FormField
                  label="Operating regions (comma separated)"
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
              Attach a trade license, cooperative certificate, ID, or vehicle registration for administrator trust review.
            </AppText>
            <FormField
              label="Document type"
              value={values.verificationDocLabel}
              onChangeText={field('verificationDocLabel')}
              placeholder={
                user.role === 'farmer'
                  ? 'Cooperative certificate / Farm ID'
                  : user.role === 'transporter'
                    ? 'Driver license / Libre'
                    : 'Business trade license'
              }
              icon="document-text-outline"
            />
            {docPreviewUri ? (
              <Image source={{ uri: docPreviewUri }} style={styles.docPreview} resizeMode="cover" />
            ) : null}
            <PrimaryButton
              label={uploadingDoc ? 'Uploading…' : values.verificationDocUrl ? 'Replace document' : t('uploadDoc')}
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
        label={busy ? 'Saving…' : 'Save profile'}
        icon="checkmark-circle-outline"
        loading={busy}
        disabled={busy || !values.fullName.trim()}
        onPress={() => void save()}
      />
      <AppText variant="caption" color={colors.muted}>
        Changing details doesn’t change your assigned account role. Contact an administrator if you need role correction.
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
