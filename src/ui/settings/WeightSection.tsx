import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import type { WeightEntry } from '../../data/weightRepository';
import { formatDayShort } from '../../domain/dates';
import { formatKg, parseDecimal } from '../../domain/numberFormat';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { TextField } from '../components/TextField';
import { spacing } from '../theme';

const WEIGHT_RANGE_KG = { min: 20, max: 400 };

interface Props {
  weights: WeightEntry[];
  onSave: (kg: number) => void;
}

export function WeightSection({ weights, onSave }: Props) {
  const [kgText, setKgText] = useState('');

  const save = () => {
    const kg = parseDecimal(kgText);
    if (kg === null || kg < WEIGHT_RANGE_KG.min || kg > WEIGHT_RANGE_KG.max) {
      Alert.alert('Kilo', `Kiloyu ${WEIGHT_RANGE_KG.min}-${WEIGHT_RANGE_KG.max} kg arasında gir.`);
      return;
    }
    onSave(kg);
    setKgText('');
  };

  return (
    <Card>
      <AppText variant="title">Kilo</AppText>
      <View style={styles.inputRow}>
        <TextField label="Bugünkü kilo (kg)" value={kgText} onChangeText={setKgText} keyboardType="decimal-pad" />
        <Button title="Kaydet" onPress={save} />
      </View>
      <AppText variant="small">Aynı güne yeniden girilen kilo öncekinin yerine geçer.</AppText>
      {weights.map((weight) => (
        <View key={weight.day} style={styles.weightRow}>
          <AppText>{formatDayShort(weight.day)}</AppText>
          <AppText>{formatKg(weight.kg)} kg</AppText>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  weightRow: { flexDirection: 'row', justifyContent: 'space-between' },
});
