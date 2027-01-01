import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { colors, radius, spacing } from '@/theme/tokens';

export function Notice({ message, tone = 'info' }: { message: string; tone?: 'info' | 'error' | 'success' | 'warning' }) {
  const palette =
    tone === 'error'
      ? { background: colors.dangerSoft, border: '#F5C4C0', foreground: colors.danger, icon: 'alert-circle-outline' as const }
      : tone === 'success'
        ? { background: colors.successSoft, border: colors.surfaceStrong, foreground: colors.primaryDark, icon: 'checkmark-circle-outline' as const }
        : tone === 'warning'
          ? { background: colors.accentSoft, border: '#F5DFAA', foreground: '#7D5100', icon: 'warning-outline' as const }
          : { background: colors.infoSoft, border: '#C9DDF6', foreground: colors.info, icon: 'information-circle-outline' as const };

  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: palette.background, borderColor: palette.border }]}>
      <Ionicons name={palette.icon} size={19} color={palette.foreground} style={styles.icon} />
      <AppText variant="label" color={palette.foreground} style={styles.text}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm
  },
  icon: { marginTop: 1 },
  text: { flex: 1, fontWeight: '500', lineHeight: 20 }
});
