import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { deleteLogEntry, getLogEntry, updateLogEntryGrams } from '../src/data/logRepository';
import { formatDayLong } from '../src/domain/dates';
import { isEntryEstimated, type LogEntry } from '../src/domain/logEntry';
import { formatAmount, formatKcal, toInputText } from '../src/domain/numberFormat';
import { nutrientsForGrams } from '../src/domain/nutrition';
import { AppText } from '../src/ui/components/AppText';
import { Badge } from '../src/ui/components/Badge';
import { Button } from '../src/ui/components/Button';
import { Card } from '../src/ui/components/Card';
import { Screen } from '../src/ui/components/Screen';
import { TextField } from '../src/ui/components/TextField';
import { isGramsChanged, parsePositiveGrams } from '../src/ui/gramsInput';
import { MEAL_LABELS } from '../src/ui/labels';
import { reportError } from '../src/ui/reportError';
import { useDatabase } from '../src/ui/useDatabase';

export default function EditEntryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDatabase();
  // undefined = yükleniyor, null = bulunamadı.
  const [entry, setEntry] = useState<LogEntry | null | undefined>(undefined);
  const [gramsText, setGramsText] = useState('');

  useEffect(() => {
    getLogEntry(db, Number(id))
      .then((loaded) => {
        setEntry(loaded);
        if (loaded) setGramsText(toInputText(loaded.grams));
      })
      .catch(reportError);
  }, [db, id]);

  if (entry === undefined) return <Screen>{null}</Screen>;
  if (entry === null) {
    return (
      <Screen>
        <AppText variant="muted">Kalem bulunamadı.</AppText>
      </Screen>
    );
  }

  const grams = parsePositiveGrams(gramsText);
  const valid = grams !== null;

  // Kutudaki değer açılıştaki (yuvarlanmış) değerse kullanıcı gramı düzeltmemiştir: hiçbir şey yazılmaz,
  // böylece "tahmini" işareti kalkmaz ve gram yuvarlanmış değerle ezilmez.
  const changed = isGramsChanged(gramsText, entry.grams);

  const save = () => {
    if (!valid) return;
    if (!changed) {
      router.back();
      return;
    }
    updateLogEntryGrams(db, entry.id, grams)
      .then(() => router.back())
      .catch(reportError);
  };
  const remove = () =>
    Alert.alert('Kalemi sil', `${entry.foodName} silinsin mi?`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () =>
          deleteLogEntry(db, entry.id)
            .then(() => router.back())
            .catch(reportError),
      },
    ]);

  return (
    <Screen>
      <Card>
        <AppText variant="title">{entry.foodName}</AppText>
        <AppText variant="small">
          {formatDayLong(entry.day)} · {MEAL_LABELS[entry.meal]} · 100 g: {formatKcal(entry.per100g.kcal)} kcal
        </AppText>
        {isEntryEstimated(entry) ? <Badge label="tahmini" color="warning" /> : null}
        <TextField label="Gram" value={gramsText} onChangeText={setGramsText} keyboardType="decimal-pad" />
        {valid ? (
          <AppText>
            {formatKcal(nutrientsForGrams(entry.per100g, grams).kcal)} kcal · {formatAmount(grams)} g
          </AppText>
        ) : (
          <AppText color="danger">Geçerli bir gram gir.</AppText>
        )}
      </Card>
      <Button title="Kaydet" onPress={save} disabled={!valid} />
      <Button title="Sil" variant="danger" onPress={remove} />
    </Screen>
  );
}
