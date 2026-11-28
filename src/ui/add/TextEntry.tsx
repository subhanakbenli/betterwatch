import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import type { LocalDay } from '../../domain/dates';
import type { Food } from '../../domain/food';
import type { IndexedFood } from '../../domain/foodSearch';
import type { NewLogEntry } from '../../domain/logEntry';
import type { MealType } from '../../domain/meal';
import { createRuleBasedParser, isSuspiciousItem, matchedDraft, type DraftItem } from '../../domain/mealTextParser';
import { formatKcal, toInputText } from '../../domain/numberFormat';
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
import { isRowEstimated, toEntry, type DraftRow } from './draftRows';

interface Props {
  index: readonly IndexedFood[];
  day: LocalDay;
  meal: MealType;
  onSave: (entries: NewLogEntry[]) => Promise<void>;
}

export function TextEntry({ index, day, meal, onSave }: Props) {
  const parser = useMemo(() => createRuleBasedParser(index), [index]);
  const [text, setText] = useState('');
  const [rows, setRows] = useState<DraftRow[]>([]);

  const parse = () => {
    parser
      .parse(text)
      .then((drafts) => setRows(drafts.map(toRow)))
      .catch(reportError);
  };
  const updateRow = (key: number, change: (row: DraftRow) => DraftRow) =>
    setRows((current) => current.map((row) => (row.key === key ? change(row) : row)));
  const removeRow = (key: number) => setRows((current) => current.filter((row) => row.key !== key));

  const save = () => {
    const entries = rows.flatMap((row) => toEntry(row, day, meal) ?? []);
    const skipped = rows.length - entries.length;
    if (entries.length === 0) {
      Alert.alert('Kaydedilecek kalem yok', 'Bulunamayan kalemler için yemek seç ya da gramı düzelt.');
      return;
    }
    const submit = () => onSave(entries).catch(reportError);
    if (skipped === 0) {
      submit();
      return;
    }
    Alert.alert('Bazı kalemler eksik', `${skipped} kalem (yemek seçilmemiş ya da gram geçersiz) kaydedilmeyecek.`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Kaydet', onPress: submit },
    ]);
  };

  return (
    <View style={styles.wrapper}>
      <TextField
        value={text}
        onChangeText={setText}
        multiline
        placeholder="ör. 1 tabak kuru fasulye, yarım porsiyon pilav, 2 dilim ekmek, 1 ayran"
      />
      <Button title="Ayrıştır" onPress={parse} disabled={text.trim().length === 0} />
      {rows.map((row) => (
        <DraftRowCard
          key={row.key}
          row={row}
          index={index}
          onChange={(change) => updateRow(row.key, change)}
          onRemove={() => removeRow(row.key)}
        />
      ))}
      {rows.length > 0 ? <Button title="Kaydet" onPress={save} /> : null}
    </View>
  );
}

interface RowProps {
  row: DraftRow;
  index: readonly IndexedFood[];
  onChange: (change: (row: DraftRow) => DraftRow) => void;
  onRemove: () => void;
}

function DraftRowCard({ row, index, onChange, onRemove }: RowProps) {
  const { draft } = row;
  const selectFood = (food: Food) =>
    onChange((current) => toRow(matchedDraft(draft.sourceText, draft.amount, draft.unit, food), current.key));
  return (
    <Card>
      <AppText variant="small">“{draft.sourceText}”</AppText>
      {draft.status === 'matched' ? (
        <MatchedDetails row={row} food={draft.food} onGramsChange={(gramsText) => onChange((current) => ({ ...current, gramsText, gramsEdited: true }))} />
      ) : (
        <Badge label="bulunamadı" color="danger" />
      )}
      <View style={styles.actions}>
        <Button
          compact
          variant="secondary"
          title={row.picking ? 'Vazgeç' : draft.status === 'matched' ? 'Yemeği değiştir' : 'Yemek seç'}
          onPress={() => onChange((current) => ({ ...current, picking: !current.picking }))}
        />
        <Button compact variant="danger" title="Çıkar" onPress={onRemove} />
      </View>
      {row.picking ? (
        <FoodSearch index={index} onSelect={selectFood} initialQuery={draft.status === 'not_found' ? draft.query : ''} />
      ) : null}
    </Card>
  );
}

function MatchedDetails({ row, food, onGramsChange }: { row: DraftRow; food: Food; onGramsChange: (text: string) => void }) {
  const grams = parsePositiveGrams(row.gramsText);
  const kcal = grams === null ? null : nutrientsForGrams(food.per100g, grams).kcal;
  const estimated = isRowEstimated(row, food);
  return (
    <>
      <View style={styles.foodLine}>
        <AppText variant="title">{food.name}</AppText>
        {estimated ? <Badge label="tahmini" color="warning" /> : null}
      </View>
      <View style={styles.gramsLine}>
        <View style={styles.gramsInput}>
          <TextField label="Gram" value={row.gramsText} onChangeText={onGramsChange} keyboardType="decimal-pad" />
        </View>
        <AppText>{kcal === null ? '—' : `${formatKcal(kcal)} kcal`}</AppText>
      </View>
      {grams !== null && kcal !== null && isSuspiciousItem(grams, kcal) ? (
        <AppText variant="small" color="warning">
          Miktar çok yüksek görünüyor; gramı kontrol et.
        </AppText>
      ) : null}
    </>
  );
}

let nextRowKey = 1;

function toRow(draft: DraftItem, key: number = nextRowKey++): DraftRow {
  const gramsText = draft.status === 'matched' ? toInputText(draft.grams) : '';
  return { key, draft, gramsText, gramsEdited: false, picking: false };
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm },
  foodLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  gramsLine: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  gramsInput: { width: 120 },
});
