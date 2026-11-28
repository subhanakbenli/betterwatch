import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { listCustomFoodRecords, type CustomFoodRecord } from '../src/data/customFoodRepository';
import { formatKcal } from '../src/domain/numberFormat';
import { AppText } from '../src/ui/components/AppText';
import { Badge } from '../src/ui/components/Badge';
import { Button } from '../src/ui/components/Button';
import { Card } from '../src/ui/components/Card';
import { Screen } from '../src/ui/components/Screen';
import { reportError } from '../src/ui/reportError';
import { spacing, useTheme } from '../src/ui/theme';
import { useDatabase } from '../src/ui/useDatabase';

/** Kendi yemekleri ve tarifleri: düzenleme/silme buradan açılır. */
export default function MyFoodsScreen() {
  const db = useDatabase();
  const [records, setRecords] = useState<CustomFoodRecord[]>([]);

  useFocusEffect(
    useCallback(() => {
      listCustomFoodRecords(db).then(setRecords).catch(reportError);
    }, [db]),
  );

  return (
    <Screen>
      <Button title="Kendi yemeğini ekle (100 g değerleriyle)" variant="secondary" onPress={() => router.push('/custom-food')} />
      <Button title="Kendi tarifini ekle (malzemelerden)" variant="secondary" onPress={() => router.push('/recipe')} />
      <Card>
        {records.length === 0 ? <AppText variant="muted">Henüz kendi yemeğin yok.</AppText> : null}
        {records.map((record) => (
          <RecordRow key={record.rowId} record={record} />
        ))}
      </Card>
    </Screen>
  );
}

function RecordRow({ record }: { record: CustomFoodRecord }) {
  const theme = useTheme();
  const pathname = record.kind === 'recipe' ? '/recipe' : '/custom-food';
  return (
    <Pressable
      onPress={() => router.push({ pathname, params: { id: String(record.rowId) } })}
      style={[styles.row, { borderBottomColor: theme.border }]}
    >
      <View style={styles.name}>
        <AppText>{record.food.name}</AppText>
        {record.kind === 'recipe' ? <Badge label="tarif" color="primary" /> : null}
        {record.food.estimated ? <Badge label="tahmini" color="warning" /> : null}
      </View>
      <AppText variant="small">{formatKcal(record.food.per100g.kcal)} kcal / 100 g</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  name: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
});
