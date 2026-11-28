import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Food } from '../../domain/food';
import { searchFoods, type IndexedFood } from '../../domain/foodSearch';
import { formatKcal } from '../../domain/numberFormat';
import { spacing, useTheme } from '../theme';
import { AppText } from './AppText';
import { Badge } from './Badge';
import { TextField } from './TextField';

const RESULT_LIMIT = 30;

interface Props {
  index: readonly IndexedFood[];
  onSelect: (food: Food) => void;
  initialQuery?: string;
  /** Sorgu boşken gösterilen kısayol listesi (ör. son eklenenler). */
  emptyFoods?: readonly Food[];
  emptyTitle?: string;
}

export function FoodSearch({ index, onSelect, initialQuery = '', emptyFoods = [], emptyTitle }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const searching = query.trim().length > 0;
  const foods = searching ? searchFoods(index, query, RESULT_LIMIT) : emptyFoods;
  return (
    <View style={styles.wrapper}>
      <TextField value={query} onChangeText={setQuery} placeholder="Yemek ara (ör. mercimek çorbası)" autoFocus />
      {!searching && emptyTitle && foods.length > 0 ? <AppText variant="small">{emptyTitle}</AppText> : null}
      {searching && foods.length === 0 ? <AppText variant="muted">Sonuç yok. Kendi yemeğini ekleyebilirsin.</AppText> : null}
      {foods.map((food) => (
        <FoodRow key={food.id} food={food} onPress={() => onSelect(food)} />
      ))}
    </View>
  );
}

function FoodRow({ food, onPress }: { food: Food; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} style={[styles.row, { borderBottomColor: theme.border }]}>
      <View style={styles.name}>
        <AppText>{food.name}</AppText>
        {food.estimated ? <Badge label="tahmini" color="warning" /> : null}
      </View>
      <AppText variant="small">{formatKcal(food.per100g.kcal)} kcal / 100 g</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sm },
  row: { paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  name: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
});
