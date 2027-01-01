import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useSession } from '@/state/SessionContext';
import { colors, radius, shadows, spacing } from '@/theme/tokens';

export default function WelcomeScreen() {
  const { user, loading } = useSession();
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
              <Ionicons name="leaf" size={30} color={colors.white} />
            </View>
          </View>

          <AppText variant="micro" color={colors.primaryDark} style={styles.brandName}>
            AGRI CONNECT
          </AppText>

          <AppText variant="display" style={styles.title}>
            Fresh harvest,{'\n'}direct trade.
          </AppText>

          <AppText color={colors.muted} style={styles.subtitle}>
            Direct wholesale trade for Ethiopian cooperatives, commercial farms, and B2B buyers.
          </AppText>
        </View>

        <View style={styles.actions}>
          <PrimaryButton
            label="Create an account"
            icon="arrow-forward"
            onPress={() => router.push('/register')}
          />
          <PrimaryButton
            label="Sign in"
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
    width: 88,
    height: 88,
    borderRadius: 28,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs
  },
  brandMark: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.elevated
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
