import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { listRecentDayTotals, type DayKcal } from '../../src/data/logRepository';
import { formatDayShort } from '../../src/domain/dates';
import { targetStatus } from '../../src/domain/goals';
import { formatKcal } from '../../src/domain/numberFormat';
import { AppText } from '../../src/ui/components/AppText';
import { Card } from '../../src/ui/components/Card';
import { Screen } from '../../src/ui/components/Screen';
import { reportError } from '../../src/ui/reportError';
import { spacing } from '../../src/ui/theme';
import { useDailyTarget } from '../../src/ui/useDailyTarget';
import { useDatabase } from '../../src/ui/useDatabase';

const DAY_LIMIT = 60;

export default function HistoryScreen() {
  const db = useDatabase();
  const target = useDailyTarget();
  const [days, setDays] = useState<DayKcal[]>([]);

  useFocusEffect(
    useCallback(() => {
      listRecentDayTotals(db, DAY_LIMIT).then(setDays).catch(reportError);
    }, [db]),
  );

  return (
    <Screen>
      {target !== null ? (
        <AppText variant="small">Durum bugünkü hedefe ({formatKcal(target)} kcal) göre gösterilir.</AppText>
      ) : null}
      {days.length === 0 ? (
        <AppText variant="muted">Henüz kayıt yok.</AppText>
      ) : (
        <Card>
          {days.map((item) => (
            <DayRow key={item.day} item={item} target={target} />
          ))}
        </Card>
      )}
    </Screen>
  );
}

function DayRow({ item, target }: { item: DayKcal; target: number | null }) {
  return (
    <Pressable style={styles.row} onPress={() => router.push({ pathname: '/day/[day]', params: { day: item.day } })}>
      <View style={styles.dayColumn}>
        <AppText>{formatDayShort(item.day)}</AppText>
        {target !== null ? <StatusText kcal={item.kcal} target={target} /> : null}
      </View>
      <AppText variant="title">{formatKcal(item.kcal)} kcal</AppText>
    </Pressable>
  );
}

function StatusText({ kcal, target }: { kcal: number; target: number }) {
  const difference = formatKcal(Math.abs(kcal - target));
  switch (targetStatus(kcal, target)) {
    case 'on_target':
      return <AppText variant="small" color="success">Hedefte</AppText>;
    case 'under':
      return <AppText variant="small">Hedefin {difference} kcal altında</AppText>;
    case 'over':
      return <AppText variant="small" color="danger">Hedefin {difference} kcal üstünde</AppText>;
  }
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  dayColumn: { gap: 2 },
});
