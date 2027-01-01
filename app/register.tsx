import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ApiError } from '@/services/api';
import { colors, radius, spacing } from '@/theme/tokens';
import { useLanguage } from '@/state/LanguageContext';
import { useSession, type RegistrationData } from '@/state/SessionContext';
import type { UserRole } from '@/types/account';

const roles: Array<{
  value: Exclude<UserRole, 'admin'>;
  titleKey: 'roleFarmerTitle' | 'roleBuyerTitle' | 'roleTransporterTitle';
  descKey: 'roleFarmerDesc' | 'roleBuyerDesc' | 'roleTransporterDesc';
  icon: 'leaf-outline' | 'cart-outline' | 'car-outline';
}> = [
  { value: 'farmer', titleKey: 'roleFarmerTitle', descKey: 'roleFarmerDesc', icon: 'leaf-outline' },
  { value: 'buyer', titleKey: 'roleBuyerTitle', descKey: 'roleBuyerDesc', icon: 'cart-outline' },
  { value: 'transporter', titleKey: 'roleTransporterTitle', descKey: 'roleTransporterDesc', icon: 'car-outline' }
];

export default function RegisterScreen() {
  const { signUp } = useSession();
  const { t } = useLanguage();
  const [role, setRole] = useState<RegistrationData['role']>('buyer');
  const [values, setValues] = useState({
    fullName: '',
    phoneNumber: '',
    email: '',
    password: '',
    region: '',
    farmName: '',
    businessName: '',
    vehicleType: '',
    vehicleCapacity: ''
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const field = (key: keyof typeof values) => (value: string) =>
    setValues(previous => ({ ...previous, [key]: value }));

  async function submit() {
    setError('');
    const fullName = values.fullName.trim();
    const phoneNumber = values.phoneNumber.trim();
    const region = values.region.trim();
    const email = values.email.trim();
    const rawCapacity = values.vehicleCapacity.trim();

    if (fullName.length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (phoneNumber.length < 7) {
      setError('Enter a valid phone number (at least 7 digits).');
      return;
    }
    if (!region) {
      setError('Enter your region.');
      return;
    }
    if (values.password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }

    let parsedCapacity: number | undefined;
    if (role === 'transporter' && rawCapacity) {
      parsedCapacity = Number(rawCapacity);
      if (!Number.isFinite(parsedCapacity) || parsedCapacity <= 0) {
        setError('Vehicle capacity must be a positive number.');
        return;
      }
    }

    setBusy(true);
    const data: RegistrationData = {
      fullName,
      phoneNumber,
      email: email || undefined,
      password: values.password,
      role,
      region,
      farmName: role === 'farmer' ? values.farmName.trim() || undefined : undefined,
      businessName: role === 'buyer' ? values.businessName.trim() || undefined : undefined,
      vehicleType: role === 'transporter' ? values.vehicleType.trim() || undefined : undefined,
      vehicleCapacity: parsedCapacity
    };
    try {
      const account = await signUp(data);
      router.replace(`/${account.role}` as never);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : 'Could not create your account. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppScreen headerTitle={t('createAccount')} showBack onBack={() => router.replace('/')}>
      <PageTitle
        eyebrow={t('getStarted')}
        title={t('joinAgriConnect')}
        subtitle={t('registerSubtitle')}
      />

      <View style={styles.roles}>
        {roles.map(item => {
          const selected = role === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setRole(item.value)}
              style={[styles.role, selected && styles.selected]}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <View style={[styles.roleIcon, selected && styles.roleIconSelected]}>
                <Ionicons name={item.icon} size={20} color={selected ? colors.white : colors.primary} />
              </View>
              <View style={styles.roleText}>
                <AppText variant="label" color={selected ? colors.primaryDark : colors.text}>
                  {t(item.titleKey)}
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  {t(item.descKey)}
                </AppText>
              </View>
              <Ionicons
                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                size={20}
                color={selected ? colors.primary : colors.borderStrong}
              />
            </Pressable>
          );
        })}
      </View>

      <SurfaceCard>
        <FormField label={t('fullName')} value={values.fullName} onChangeText={field('fullName')} autoComplete="name" icon="person-outline" />
        <FormField label={t('phoneNumber')} value={values.phoneNumber} onChangeText={field('phoneNumber')} keyboardType="phone-pad" autoComplete="tel" icon="call-outline" placeholder="09… or +251…" />
        <FormField label={t('emailOptional')} value={values.email} onChangeText={field('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" icon="mail-outline" />
        <FormField label={t('region')} value={values.region} onChangeText={field('region')} autoCapitalize="words" icon="location-outline" />
        {role === 'farmer' ? <FormField label={t('farmNameOptional')} value={values.farmName} onChangeText={field('farmName')} icon="leaf-outline" /> : null}
        {role === 'buyer' ? <FormField label={t('businessNameOptional')} value={values.businessName} onChangeText={field('businessName')} icon="storefront-outline" /> : null}
        {role === 'transporter' ? (
          <>
            <FormField label={t('vehicleTypeOptional')} value={values.vehicleType} onChangeText={field('vehicleType')} icon="car-outline" />
            <FormField label={t('capacityKgOptional')} value={values.vehicleCapacity} onChangeText={field('vehicleCapacity')} keyboardType="numeric" />
          </>
        ) : null}
        <FormField label={t('passwordMin4')} value={values.password} onChangeText={field('password')} secureTextEntry autoComplete="new-password" icon="lock-closed-outline" />
        {error ? <Notice tone="error" message={error} /> : null}
        <PrimaryButton
          label={busy ? t('creatingAccount') : t('createAccount')}
          icon="checkmark-circle-outline"
          loading={busy}
          disabled={busy}
          onPress={() => void submit()}
        />
      </SurfaceCard>

      <View style={styles.footer}>
        <AppText color={colors.muted}>{t('alreadyRegistered')} </AppText>
        <AppText variant="label" color={colors.primary} onPress={() => router.replace('/login')}>
          {t('signIn')}
        </AppText>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  roles: { gap: spacing.sm },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1.2,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.md,
    padding: spacing.md
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.surface },
  roleIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  roleIconSelected: { backgroundColor: colors.primary },
  roleText: { flex: 1, gap: 2 },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: spacing.sm }
});
