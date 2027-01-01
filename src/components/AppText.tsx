import { Text, StyleSheet, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { colors, typography } from '@/theme/tokens';

type TextVariant = 'display' | 'heading' | 'title' | 'body' | 'label' | 'caption' | 'micro';

type Props = TextProps & {
  variant?: TextVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
};

export function AppText({ variant = 'body', color = colors.text, style, ...props }: Props) {
  return <Text {...props} style={[styles[variant], { color }, style]} />;
}

const styles = StyleSheet.create({
  display: { fontSize: typography.display, lineHeight: 38, fontWeight: '800', letterSpacing: -0.6 },
  heading: { fontSize: typography.heading, lineHeight: 29, fontWeight: '700', letterSpacing: -0.3 },
  title: { fontSize: typography.title, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: typography.body, lineHeight: 23, fontWeight: '400' },
  label: { fontSize: typography.label, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: typography.caption, lineHeight: 18, fontWeight: '400' },
  micro: { fontSize: typography.micro, lineHeight: 15, fontWeight: '600', letterSpacing: 0.4 }
});
