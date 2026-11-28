import { StyleSheet, Text, View } from 'react-native';

import { fontSize, spacing, useTheme, type Palette } from '../theme';

export function Badge({ label, color }: { label: string; color: keyof Palette }) {
  const theme = useTheme();
  return (
    <View style={[styles.badge, { borderColor: theme[color] }]}>
      <Text style={[styles.text, { color: theme[color] }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.sm, alignSelf: 'flex-start' },
  text: { fontSize: fontSize.small - 1, fontWeight: '600' },
});
