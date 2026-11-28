import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { addLogEntries } from '../src/data/logRepository';
import { formatDayLong, isLocalDay, todayLocalDay } from '../src/domain/dates';
import type { NewLogEntry } from '../src/domain/logEntry';
import { defaultMealForHour, isMealType, MEAL_TYPES, type MealType } from '../src/domain/meal';
import { SearchEntry } from '../src/ui/add/SearchEntry';
import { TextEntry } from '../src/ui/add/TextEntry';
import { AppText } from '../src/ui/components/AppText';
import { Screen } from '../src/ui/components/Screen';
import { optionsFrom, SegmentedControl } from '../src/ui/components/SegmentedControl';
import { MEAL_LABELS } from '../src/ui/labels';
import { useDatabase } from '../src/ui/useDatabase';
import { useFoods } from '../src/ui/useFoods';

type Mode = 'text' | 'search';

const MODE_OPTIONS = [
  { value: 'text', label: 'Yazarak' },
  { value: 'search', label: 'Arayarak' },
] as const;

export default function AddScreen() {
  const params = useLocalSearchParams<{ day?: string; meal?: string }>();
  const day = params.day && isLocalDay(params.day) ? params.day : todayLocalDay();
  const [meal, setMeal] = useState<MealType>(isMealType(params.meal) ? params.meal : defaultMealForHour(new Date().getHours()));
  const [mode, setMode] = useState<Mode>('text');
  const { index, findFood } = useFoods();
  const db = useDatabase();

  const save = async (entries: NewLogEntry[]) => {
    await addLogEntries(db, entries);
    router.back();
  };

  return (
    <Screen>
      <AppText variant="muted">{formatDayLong(day)}</AppText>
      <SegmentedControl options={optionsFrom(MEAL_TYPES, MEAL_LABELS)} value={meal} onChange={setMeal} />
      <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={setMode} />
      {mode === 'text' ? (
        <TextEntry index={index} day={day} meal={meal} onSave={save} />
      ) : (
        <SearchEntry index={index} findFood={findFood} day={day} meal={meal} onSave={save} />
      )}
    </Screen>
  );
}
