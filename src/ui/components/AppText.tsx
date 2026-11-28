import type { ReactNode } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { fontSize, useTheme, type Palette } from '../theme';

type Variant = 'body' | 'title' | 'large' | 'muted' | 'small';

interface Props {
  children: ReactNode;
  variant?: Variant;
  color?: keyof Palette;
  style?: StyleProp<TextStyle>;
}

export function AppText({ children, variant = 'body', color, style }: Props) {
  const theme = useTheme();
  const defaultColor = variant === 'muted' || variant === 'small' ? theme.textMuted : theme.text;
  return <Text style={[styles[variant], { color: color ? theme[color] : defaultColor }, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  body: { fontSize: fontSize.body },
  title: { fontSize: fontSize.title, fontWeight: '600' },
  large: { fontSize: fontSize.large, fontWeight: '700' },
  muted: { fontSize: fontSize.body },
  small: { fontSize: fontSize.small },
});
