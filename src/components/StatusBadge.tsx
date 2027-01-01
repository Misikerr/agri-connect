import { View, StyleSheet } from 'react-native';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/state/LanguageContext';
import type { OrderStatus } from '@/types/order';
import { colors, radius, spacing } from '@/theme/tokens';

const statusColors: Record<OrderStatus, { background: string; foreground: string; dot: string }> = {
  requested: { background: colors.accentSoft, foreground: '#7D5100', dot: colors.accent },
  accepted: { background: colors.successSoft, foreground: colors.primaryDark, dot: colors.primary },
  processing: { background: colors.infoSoft, foreground: colors.info, dot: colors.info },
  ready_for_pickup: { background: colors.infoSoft, foreground: colors.info, dot: colors.info },
  in_transit: { background: colors.infoSoft, foreground: colors.info, dot: colors.info },
  delivered: { background: colors.successSoft, foreground: colors.primaryDark, dot: colors.secondary },
  completed: { background: colors.successSoft, foreground: colors.primaryDark, dot: colors.primary },
  cancelled: { background: colors.dangerSoft, foreground: colors.danger, dot: colors.danger },
  rejected: { background: colors.dangerSoft, foreground: colors.danger, dot: colors.danger },
  disputed: { background: colors.dangerSoft, foreground: colors.danger, dot: colors.danger }
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { tStatus } = useLanguage();
  const palette = statusColors[status];
  return (
    <View style={[styles.badge, { backgroundColor: palette.background }]}>
      <View style={[styles.dot, { backgroundColor: palette.dot }]} />
      <AppText variant="caption" color={palette.foreground} style={styles.text}>
        {tStatus(status)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.xs + 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  dot: { width: 7, height: 7, borderRadius: radius.pill },
  text: { fontWeight: '700', textTransform: 'capitalize' }
});
