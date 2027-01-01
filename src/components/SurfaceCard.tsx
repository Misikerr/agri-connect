import type { ReactNode } from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, shadows, spacing } from '@/theme/tokens';

type Props = {
  children: ReactNode;
  variant?: 'elevated' | 'tinted' | 'outlined';
  style?: StyleProp<ViewStyle>;
};

export function SurfaceCard({ children, variant = 'elevated', style }: Props) {
  return <View style={[styles.base, styles[variant], style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm
  },
  elevated: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.border,
    borderWidth: 1,
    ...shadows.card
  },
  tinted: {
    backgroundColor: colors.surface,
    borderColor: colors.surfaceStrong,
    borderWidth: 1
  },
  outlined: {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.borderStrong,
    borderWidth: 1
  }
});
