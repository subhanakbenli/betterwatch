import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fontSize, radius, spacing, useTheme } from '../theme';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({ options, value, onChange }: Props<T>) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderColor: theme.border }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && { backgroundColor: theme.primary }]}
          >
            <Text style={[styles.label, { color: selected ? theme.onPrimary : theme.text }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** `Record<değer, etiket>` tablosundan seçenek listesi. */
export function optionsFrom<T extends string>(values: readonly T[], labels: Record<T, string>): Option<T>[] {
  return values.map((value) => ({ value, label: labels[value] }));
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderRadius: radius, overflow: 'hidden' },
  segment: { flexGrow: 1, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, alignItems: 'center' },
  label: { fontSize: fontSize.small, fontWeight: '600' },
});
