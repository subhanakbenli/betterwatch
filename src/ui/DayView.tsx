import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { listLogEntriesForDay } from '../data/logRepository';
import { addDays, formatDayLong, todayLocalDay, type LocalDay } from '../domain/dates';
import {
  entryNutrients,
  groupByMeal,
  isEntryEstimated,
  remainingKcal,
  totalNutrients,
  type LogEntry,
} from '../domain/logEntry';
import { MEAL_TYPES, type MealType } from '../domain/meal';
import { formatAmount, formatKcal } from '../domain/numberFormat';
import type { Nutrients } from '../domain/nutrition';
import { AppText } from './components/AppText';
import { Badge } from './components/Badge';
import { Button } from './components/Button';
import { Card } from './components/Card';
import { Screen } from './components/Screen';
import { MEAL_LABELS } from './labels';
import { reportError } from './reportError';
import { spacing, useTheme } from './theme';
import { useActiveKcal } from './health/useActiveKcal';
import { useDailyTarget } from './useDailyTarget';
import { useDatabase } from './useDatabase';

/** `initialDay` null ise gün "bugün"ü izler (uygulama gece yarısını geçince ekran öne gelince güncellenir). */
export function DayView({ initialDay }: { initialDay: LocalDay | null }) {
  const db = useDatabase();
  const target = useDailyTarget();
  const [today, setToday] = useState(todayLocalDay);
  const [pickedDay, setPickedDay] = useState<LocalDay | null>(initialDay);
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const day = pickedDay ?? today;
  const activeKcal = useActiveKcal(day);

  useFocusEffect(useCallback(() => setToday(todayLocalDay()), []));
  useFocusEffect(
    useCallback(() => {
      listLogEntriesForDay(db, day).then(setEntries).catch(reportError);
    }, [db, day]),
  );

  const byMeal = groupByMeal(entries);
  return (
    <Screen>
      <DayNavigator day={day} today={today} onChange={setPickedDay} />
      <DaySummary consumed={totalNutrients(entries)} target={target} activeKcal={activeKcal} />
      {MEAL_TYPES.map((meal) => (
        <MealCard key={meal} day={day} meal={meal} entries={byMeal[meal]} />
      ))}
    </Screen>
  );
}

export function DayNavigator({ day, today, onChange }: { day: LocalDay; today: LocalDay; onChange: (day: LocalDay) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.navigator}>
      <Pressable accessibilityLabel="Önceki gün" onPress={() => onChange(addDays(day, -1))} hitSlop={12}>
        <Ionicons name="chevron-back" size={24} color={theme.text} />
      </Pressable>
      <View style={styles.navigatorCenter}>
        <AppText variant="title">{formatDayLong(day)}</AppText>
        {day !== today ? (
          <Pressable onPress={() => onChange(today)}>
            <AppText variant="small" color="primary">Bugüne dön</AppText>
          </Pressable>
        ) : null}
      </View>
      <Pressable accessibilityLabel="Sonraki gün" onPress={() => onChange(addDays(day, 1))} hitSlop={12}>
        <Ionicons name="chevron-forward" size={24} color={theme.text} />
      </Pressable>
    </View>
  );
}

interface DaySummaryProps {
  consumed: Nutrients;
  target: number | null;
  /** Saatin o gün yaktığı aktif kalori (Health Connect); yoksa satır gösterilmez. */
  activeKcal: number | null;
}

function DaySummary({ consumed, target, activeKcal }: DaySummaryProps) {
  const remaining = target === null ? null : remainingKcal(target, consumed.kcal);
  return (
    <Card>
      <View style={styles.summaryRow}>
        <SummaryValue label="Alınan" value={formatKcal(consumed.kcal)} />
        <SummaryValue label="Hedef" value={target === null ? '—' : formatKcal(target)} />
        {remaining !== null && remaining < 0 ? (
          <SummaryValue label="Fazla" value={formatKcal(-remaining)} danger />
        ) : (
          <SummaryValue label="Kalan" value={remaining === null ? '—' : formatKcal(remaining)} />
        )}
      </View>
      <AppText variant="small">
        Protein {formatAmount(consumed.protein)} g · Karbonhidrat {formatAmount(consumed.carbs)} g · Yağ{' '}
        {formatAmount(consumed.fat)} g
      </AppText>
      {activeKcal !== null ? (
        <AppText variant="small">Saatle yakılan aktif kalori: {formatKcal(activeKcal)} kcal</AppText>
      ) : null}
      {target === null ? (
        <AppText variant="small" color="warning">{"Hedef için Ayarlar'dan profil ve kilo gir."}</AppText>
      ) : null}
    </Card>
  );
}

function SummaryValue({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={styles.summaryValue}>
      <AppText variant="large" color={danger ? 'danger' : undefined}>{value}</AppText>
      <AppText variant="small">{label} (kcal)</AppText>
    </View>
  );
}

function MealCard({ day, meal, entries }: { day: LocalDay; meal: MealType; entries: LogEntry[] }) {
  const kcal = totalNutrients(entries).kcal;
  return (
    <Card>
      <View style={styles.mealHeader}>
        <AppText variant="title">{MEAL_LABELS[meal]}</AppText>
        <AppText variant="muted">{formatKcal(kcal)} kcal</AppText>
        <Button title="Ekle" compact variant="secondary" onPress={() => router.push({ pathname: '/add', params: { day, meal } })} />
      </View>
      {entries.map((entry) => (
        <EntryRow key={entry.id} entry={entry} />
      ))}
    </Card>
  );
}

function EntryRow({ entry }: { entry: LogEntry }) {
  return (
    <Pressable
      style={styles.entryRow}
      onPress={() => router.push({ pathname: '/edit-entry', params: { id: String(entry.id) } })}
    >
      <View style={styles.entryName}>
        <AppText>{entry.foodName}</AppText>
        <View style={styles.entryMeta}>
          <AppText variant="small">{formatAmount(entry.grams)} g</AppText>
          {isEntryEstimated(entry) ? <Badge label="tahmini" color="warning" /> : null}
        </View>
      </View>
      <AppText>{formatKcal(entryNutrients(entry).kcal)} kcal</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  navigator: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navigatorCenter: { alignItems: 'center', gap: spacing.xs },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryValue: { alignItems: 'center', flex: 1 },
  mealHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, justifyContent: 'space-between' },
  entryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xs },
  entryName: { flex: 1, gap: 2 },
  entryMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
