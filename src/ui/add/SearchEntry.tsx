import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { listRecentFoodIds } from '../../data/logRepository';
import type { LocalDay } from '../../domain/dates';
import type { Food, Portion } from '../../domain/food';
import type { IndexedFood } from '../../domain/foodSearch';
import { newEntryFromFood, type NewLogEntry } from '../../domain/logEntry';
import type { MealType } from '../../domain/meal';
import { formatAmount, formatKcal, toInputText } from '../../domain/numberFormat';
import { nutrientsForGrams } from '../../domain/nutrition';
import { AppText } from '../components/AppText';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { FoodSearch } from '../components/FoodSearch';
import { TextField } from '../components/TextField';
import { parsePositiveGrams } from '../gramsInput';
import { reportError } from '../reportError';
import { spacing } from '../theme';
import { useDatabase } from '../useDatabase';

const RECENT_FOOD_LIMIT = 10;

interface Props {
  index: readonly IndexedFood[];
  findFood: (id: string) => Food | null;
  day: LocalDay;
  meal: MealType;
  onSave: (entries: NewLogEntry[]) => Promise<void>;
}

export function SearchEntry({ index, findFood, day, meal, onSave }: Props) {
  const recentFoods = useRecentFoods(findFood);
  const [selected, setSelected] = useState<Food | null>(null);

  if (selected) {
    return <PortionPicker food={selected} day={day} meal={meal} onSave={onSave} onCancel={() => setSelected(null)} />;
  }
  return (
    <View style={styles.wrapper}>
      <FoodSearch index={index} onSelect={setSelected} emptyFoods={recentFoods} emptyTitle="Son eklenenler" />
      <Button title="Kendi yemeğini ekle" variant="secondary" onPress={() => router.push('/custom-food')} />
      <Button title="Kendi tarifini ekle" variant="secondary" onPress={() => router.push('/recipe')} />
      <Button title="Kendi yemeklerim" variant="secondary" onPress={() => router.push('/my-foods')} />
    </View>
  );
}

function useRecentFoods(findFood: (id: string) => Food | null): Food[] {
  const db = useDatabase();
  const [foodIds, setFoodIds] = useState<string[]>([]);
  useEffect(() => {
    listRecentFoodIds(db, RECENT_FOOD_LIMIT).then(setFoodIds).catch(reportError);
  }, [db]);
  // Katalogdan kaldırılmış yemekler kısayolda gösterilmez.
  return foodIds.flatMap((id) => findFood(id) ?? []);
}

interface PickerProps {
  food: Food;
  day: LocalDay;
  meal: MealType;
  onSave: (entries: NewLogEntry[]) => Promise<void>;
  onCancel: () => void;
}

const DEFAULT_GRAMS_TEXT = '100';

function PortionPicker({ food, day, meal, onSave, onCancel }: PickerProps) {
  const firstPortion = food.portions[0];
  const [gramsText, setGramsText] = useState(firstPortion ? toInputText(firstPortion.grams) : DEFAULT_GRAMS_TEXT);
  const [gramsEstimated, setGramsEstimated] = useState(firstPortion?.estimated === true);
  const grams = parsePositiveGrams(gramsText);
  const valid = grams !== null;
  const nutrients = valid ? nutrientsForGrams(food.per100g, grams) : null;

  const add = () => {
    if (!valid) return;
    onSave([newEntryFromFood(food, { day, meal, grams, gramsEstimated })]).catch(reportError);
  };
  const choosePortion = (portion: Portion) => {
    setGramsText(toInputText(portion.grams));
    setGramsEstimated(portion.estimated === true);
  };
  const typeGrams = (text: string) => {
    setGramsText(text);
    setGramsEstimated(false);
  };

  return (
    <Card>
      <View style={styles.titleLine}>
        <AppText variant="title">{food.name}</AppText>
        {food.estimated ? <Badge label="tahmini" color="warning" /> : null}
      </View>
      <AppText variant="small">
        100 g: {formatKcal(food.per100g.kcal)} kcal · Kaynak: {food.source.name}
      </AppText>
      {food.portions.length > 0 ? (
        <View style={styles.portions}>
          {food.portions.map((portion, position) => (
            <Button
              key={`${position}-${portion.name}`}
              compact
              variant="secondary"
              title={`${portion.name} · ${formatAmount(portion.grams)} g${portion.estimated ? ' (tahmini)' : ''}`}
              onPress={() => choosePortion(portion)}
            />
          ))}
        </View>
      ) : null}
      <TextField label="Gram" value={gramsText} onChangeText={typeGrams} keyboardType="decimal-pad" />
      {nutrients ? (
        <AppText>
          {formatKcal(nutrients.kcal)} kcal · P {formatAmount(nutrients.protein)} g · K {formatAmount(nutrients.carbs)} g · Y{' '}
          {formatAmount(nutrients.fat)} g
        </AppText>
      ) : (
        <AppText color="danger">Geçerli bir gram gir.</AppText>
      )}
      <Button title="Ekle" onPress={add} disabled={!valid} />
      <Button title="Başka yemek seç" variant="secondary" onPress={onCancel} />
    </Card>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.md },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  portions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
