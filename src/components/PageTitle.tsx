import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { AppText } from '@/components/AppText';
import { colors, radius, spacing } from '@/theme/tokens';

export function PageTitle({
  title,
  subtitle,
  eyebrow,
  right
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.textCol}>
          {eyebrow ? (
            <View style={styles.eyebrowBadge}>
              <AppText variant="micro" color={colors.primaryDark}>
                {eyebrow.toUpperCase()}
              </AppText>
            </View>
          ) : null}
          <AppText variant="heading">{title}</AppText>
          {subtitle ? <AppText color={colors.muted}>{subtitle}</AppText> : null}
        </View>
        {right ? <View>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, marginTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  textCol: { flex: 1, gap: spacing.xs },
  eyebrowBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3
  }
});
