import { Pressable, StyleSheet, Text } from 'react-native';

import { fontSize, radius, spacing, useTheme } from '../theme';

type Variant = 'primary' | 'secondary' | 'danger';

interface Props {
  title: string;
  onPress: () => void;
  variant?: Variant;
  compact?: boolean;
  disabled?: boolean;
}

export function Button({ title, onPress, variant = 'primary', compact = false, disabled = false }: Props) {
  const theme = useTheme();
  const filled = variant === 'primary';
  const accent = variant === 'danger' ? theme.danger : theme.primary;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        { borderColor: accent, backgroundColor: filled ? accent : 'transparent' },
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Text style={[styles.title, { color: filled ? theme.onPrimary : accent }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, borderRadius: radius, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, alignItems: 'center' },
  compact: { paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.md },
  title: { fontSize: fontSize.body, fontWeight: '600' },
  dimmed: { opacity: 0.5 },
});
