import { StyleSheet, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { fontSize, radius, spacing, useTheme } from '../theme';
import { AppText } from './AppText';

interface Props {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  autoFocus?: boolean;
}

export function TextField({ label, value, onChangeText, placeholder, keyboardType, multiline = false, autoFocus }: Props) {
  const theme = useTheme();
  return (
    <View style={styles.wrapper}>
      {label ? <AppText variant="small">{label}</AppText> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        keyboardType={keyboardType}
        multiline={multiline}
        autoFocus={autoFocus}
        style={[
          styles.input,
          multiline && styles.multiline,
          { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs, flexGrow: 1 },
  input: { borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: fontSize.body },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
});
