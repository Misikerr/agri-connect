import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { useLanguage, type AppLocale } from '@/state/LanguageContext';
import { colors, radius, spacing } from '@/theme/tokens';

const options: Array<{ code: AppLocale; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'am', label: 'አማርኛ' },
  { code: 'om', label: 'Afaan Oromoo' }
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale } = useLanguage();

  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      {options.map(option => {
        const active = locale === option.code;
        return (
          <Pressable
            key={option.code}
            onPress={() => void setLocale(option.code)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.pill, active && styles.pillActive]}
          >
            <AppText variant="caption" color={active ? colors.white : colors.primaryDark} style={styles.label}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'center' },
  rowCompact: { justifyContent: 'flex-start' },
  pill: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceCard,
    paddingHorizontal: spacing.md,
    paddingVertical: 6
  },
  pillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary
  },
  label: { fontWeight: '600' }
});
