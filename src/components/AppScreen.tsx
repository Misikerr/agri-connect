import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { colors, layout, radius, spacing } from '@/theme/tokens';

type AppScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  headerTitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: ReactNode;
};

export function AppScreen({ children, scroll = true, headerTitle, showBack = false, onBack, rightAction }: AppScreenProps) {
  const showHeader = Boolean(headerTitle || showBack || rightAction);
  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      {showHeader ? (
        <View style={styles.headerOuter}>
          <View style={styles.headerInner}>
            <View style={styles.headerLeft}>
              {showBack ? (
                <Pressable
                  onPress={handleBack}
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                  style={({ pressed }) => [styles.backButton, pressed && styles.backPressed]}
                >
                  <Ionicons name="arrow-back" size={20} color={colors.text} />
                </Pressable>
              ) : null}
              {headerTitle ? (
                <AppText variant="title" numberOfLines={1} style={styles.headerTitle}>
                  {headerTitle}
                </AppText>
              ) : null}
            </View>
            {rightAction ? <View style={styles.headerRight}>{rightAction}</View> : null}
          </View>
        </View>
      ) : null}
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.container}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.scrollContent, styles.nonScroll]}>
          <View style={[styles.container, styles.nonScroll]}>{children}</View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  headerOuter: {
    backgroundColor: colors.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  headerInner: {
    width: '100%',
    maxWidth: layout.maxWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: 56,
    gap: spacing.sm
  },
  headerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerTitle: { flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center'
  },
  backPressed: { opacity: 0.7 },
  scrollContent: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingVertical: spacing.lg },
  nonScroll: { flex: 1 },
  container: {
    width: '100%',
    maxWidth: layout.maxWidth,
    alignSelf: 'center',
    gap: spacing.md,
    paddingBottom: spacing.xl
  }
});
