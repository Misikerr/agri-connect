import { useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { colors, radius, spacing } from '@/theme/tokens';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Props = TextInputProps & {
  label: string;
  error?: string;
  hint?: string;
  icon?: IconName;
};

export function FormField({ label, error, hint, icon, secureTextEntry, style, ...props }: Props) {
  const [secure, setSecure] = useState(Boolean(secureTextEntry));
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <AppText variant="label" color={colors.textSecondary}>{label}</AppText>
      <View style={[styles.inputWrap, focused && styles.focused, Boolean(error) && styles.invalid, props.multiline && styles.multilineWrap]}>
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={focused ? colors.primary : colors.muted}
            style={[styles.leftIcon, props.multiline && styles.leftIconMultiline]}
          />
        ) : null}
        <TextInput
          {...props}
          secureTextEntry={secure}
          onFocus={event => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={event => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          style={[styles.input, props.multiline && styles.multilineInput, style]}
          placeholderTextColor={colors.muted}
          accessibilityLabel={label}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setSecure(value => !value)}
            accessibilityRole="button"
            accessibilityLabel={secure ? 'Show password' : 'Hide password'}
            style={styles.toggle}
          >
            <Ionicons name={secure ? 'eye-outline' : 'eye-off-outline'} size={19} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {hint && !error ? <AppText variant="caption" color={colors.muted}>{hint}</AppText> : null}
      {error ? <AppText variant="caption" color={colors.danger}>{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs + 2 },
  inputWrap: {
    minHeight: 48,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surfaceCard,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  multilineWrap: { alignItems: 'flex-start', paddingVertical: spacing.sm },
  focused: { borderColor: colors.primary, backgroundColor: colors.white },
  invalid: { borderColor: colors.danger },
  leftIcon: { marginRight: 2 },
  leftIconMultiline: { marginTop: 4 },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    paddingVertical: 10
  },
  multilineInput: { minHeight: 88, textAlignVertical: 'top', paddingVertical: 2 },
  toggle: { padding: 4 }
});
