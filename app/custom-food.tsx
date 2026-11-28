import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { addCustomFood, deleteCustomFood, getCustomFoodRecord, updateCustomFood } from '../src/data/customFoodRepository';
import { AppText } from '../src/ui/components/AppText';
import { Button } from '../src/ui/components/Button';
import { Card } from '../src/ui/components/Card';
import { Screen } from '../src/ui/components/Screen';
import { TextField } from '../src/ui/components/TextField';
import { confirm } from '../src/ui/confirm';
import {
  EMPTY_CUSTOM_FOOD_FORM,
  toCustomFoodForm,
  toNewCustomFood,
  type CustomFoodForm,
} from '../src/ui/customFoodForm';
import { reportError } from '../src/ui/reportError';
import { spacing } from '../src/ui/theme';
import { useDatabase } from '../src/ui/useDatabase';

export default function CustomFoodScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const rowId = params.id ? Number(params.id) : null;
  const db = useDatabase();
  const [form, setForm] = useState<CustomFoodForm>(EMPTY_CUSTOM_FOOD_FORM);
  const field = (key: keyof CustomFoodForm) => ({ value: form[key], onChangeText: (text: string) => setForm({ ...form, [key]: text }) });

  useEffect(() => {
    if (rowId === null) return;
    getCustomFoodRecord(db, rowId)
      .then((record) => {
        // Tarifler malzemeleriyle kendi ekranında düzenlenir.
        if (record?.kind === 'recipe') router.replace({ pathname: '/recipe', params: { id: String(rowId) } });
        else if (record) setForm(toCustomFoodForm(record.food));
      })
      .catch(reportError);
  }, [db, rowId]);

  const save = () => {
    const result = toNewCustomFood(form);
    if (typeof result === 'string') {
      Alert.alert('Eksik bilgi', result);
      return;
    }
    const task = rowId === null ? addCustomFood(db, result) : updateCustomFood(db, rowId, result);
    task.then(() => router.back()).catch(reportError);
  };
  const remove = async () => {
    if (rowId === null) return;
    const message = `${form.name} silinsin mi? Geçmiş günlük kayıtların değişmez.`;
    if (!(await confirm('Yemeği sil', message, 'Sil', true))) return;
    await deleteCustomFood(db, rowId);
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: rowId === null ? 'Kendi yemeğini ekle' : 'Yemeği düzenle' }} />
      <Card>
        <TextField label="Ad" placeholder="ör. Annemin mercimek köftesi" {...field('name')} />
        <AppText variant="small">100 g için değerler</AppText>
        <View style={styles.row}>
          <TextField label="Kalori (kcal)" keyboardType="decimal-pad" {...field('kcal')} />
          <TextField label="Protein (g)" keyboardType="decimal-pad" {...field('protein')} />
        </View>
        <View style={styles.row}>
          <TextField label="Karbonhidrat (g)" keyboardType="decimal-pad" {...field('carbs')} />
          <TextField label="Yağ (g)" keyboardType="decimal-pad" {...field('fat')} />
        </View>
        <TextField label="Lif (g, isteğe bağlı)" keyboardType="decimal-pad" {...field('fiber')} />
      </Card>
      <Card>
        <AppText variant="small">Porsiyon (isteğe bağlı)</AppText>
        <View style={styles.row}>
          <TextField label="Porsiyon adı" placeholder="ör. 1 dilim" {...field('portionName')} />
          <TextField label="Gram" keyboardType="decimal-pad" {...field('portionGrams')} />
        </View>
      </Card>
      <Button title="Kaydet" onPress={save} />
      {rowId !== null ? <Button title="Sil" variant="danger" onPress={() => remove().catch(reportError)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
});
