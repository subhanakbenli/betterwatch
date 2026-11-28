import { StyleSheet, View } from 'react-native';

import { formatKcal } from '../../domain/numberFormat';
import { AppText } from '../components/AppText';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { spacing, useTheme } from '../theme';
import type { IngredientDraft } from './recipeForm';

interface Props {
  drafts: readonly IngredientDraft[];
  /** Yeni eklenen malzemenin gram kutusu odaklanır. */
  focusKey: string | null;
  onChangeGrams: (key: string, gramsText: string) => void;
  onRemove: (key: string) => void;
}

export function IngredientList({ drafts, focusKey, onChangeGrams, onRemove }: Props) {
  const theme = useTheme();
  if (drafts.length === 0) return <AppText variant="muted">Henüz malzeme yok.</AppText>;
  return (
    <View>
      {drafts.map((draft) => (
        <View key={draft.key} style={[styles.row, { borderBottomColor: theme.border }]}>
          <View style={styles.titleLine}>
            <AppText>{draft.ingredient.foodName}</AppText>
            {draft.ingredient.estimated ? <Badge label="tahmini" color="warning" /> : null}
          </View>
          <AppText variant="small">{formatKcal(draft.ingredient.per100g.kcal)} kcal / 100 g</AppText>
          <View style={styles.inputLine}>
            <TextField
              label="Gram"
              value={draft.gramsText}
              onChangeText={(text) => onChangeGrams(draft.key, text)}
              keyboardType="decimal-pad"
              autoFocus={draft.key === focusKey}
            />
            <Button title="Çıkar" compact variant="danger" onPress={() => onRemove(draft.key)} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: spacing.xs },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  inputLine: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
});
