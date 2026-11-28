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
  /** Parola/token gibi gizli değer: yazılanı gösterme, otomatik düzeltme ve büyük harf kapalı. */
  secret?: boolean;
  /** Adres gibi düz metin: otomatik düzeltme ve büyük harf kapalı. */
  plain?: boolean;
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline = false,
  autoFocus,
  secret = false,
  plain = false,
}: Props) {
  const theme = useTheme();
  const literal = secret || plain;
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
        secureTextEntry={secret}
        autoCapitalize={literal ? 'none' : undefined}
        autoCorrect={literal ? false : undefined}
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
  // flexShrink: yan yana düğmeli satırda uzun değer (adres, token) alanı büyütüp düğmeyi ekran dışına itmesin.
  wrapper: { gap: spacing.xs, flexGrow: 1, flexShrink: 1 },
  input: { borderWidth: 1, borderRadius: radius, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: fontSize.body },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
});
