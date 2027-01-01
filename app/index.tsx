import { useEffect } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { colors, radius, shadows, spacing } from '@/theme/tokens';

export default function WelcomeScreen() {
  const { user, loading } = useSession();
  const { t } = useLanguage();
  const isFocused = useIsFocused();

  useEffect(() => {
    if (!loading && user && isFocused) {
      router.replace(`/${user.role}` as never);
    }
  }, [isFocused, loading, user]);

  if (loading || user) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <AppScreen scroll={false}>
      <View style={styles.screen}>
        <View style={styles.center}>
          <View style={styles.brandRing}>
            <View style={styles.brandMark}>
              <Image source={require('../assets/icon.png')} style={styles.brandLogo} resizeMode="cover" />
            </View>
          </View>

          <AppText variant="micro" color={colors.primaryDark} style={styles.brandName}>
            {t('brandTag')}
          </AppText>

          <AppText variant="display" style={styles.title}>
            {t('heroTitle')}
          </AppText>

          <AppText color={colors.muted} style={styles.subtitle}>
            {t('heroSubtitle')}
          </AppText>

          <LanguageSwitcher />
        </View>

        <View style={styles.actions}>
          <PrimaryButton
            label={t('createAccount')}
            icon="arrow-forward"
            onPress={() => router.push('/register')}
          />
          <PrimaryButton
            label={t('signIn')}
            variant="outline"
            onPress={() => router.push('/login')}
          />
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background
  },
  screen: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: spacing.xl,
    paddingBottom: spacing.md
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.md
  },
  brandRing: {
    width: 96,
    height: 96,
    borderRadius: 30,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs
  },
  brandMark: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#126841',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.elevated
  },
  brandLogo: {
    width: '100%',
    height: '100%'
  },
  brandName: {
    letterSpacing: 1.8
  },
  title: {
    textAlign: 'center',
    letterSpacing: -0.5
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 22
  },
  actions: {
    gap: spacing.sm,
    width: '100%'
  }
});
