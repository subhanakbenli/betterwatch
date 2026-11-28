import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { ACTIVITY_LEVELS, SEXES, type ActivityLevel, type BodyProfile, type Sex } from '../../domain/goals';
import { parseDecimal, toInputText } from '../../domain/numberFormat';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { optionsFrom, SegmentedControl } from '../components/SegmentedControl';
import { TextField } from '../components/TextField';
import { ACTIVITY_LABELS, SEX_LABELS } from '../labels';

const MIN_BIRTH_YEAR = 1900;
const HEIGHT_RANGE_CM = { min: 100, max: 250 };

interface Props {
  profile: BodyProfile | null;
  currentYear: number;
  onSave: (profile: BodyProfile) => void;
}

export function ProfileSection({ profile, currentYear, onSave }: Props) {
  const [sex, setSex] = useState<Sex>('female');
  const [activity, setActivity] = useState<ActivityLevel>('light');
  const [birthYear, setBirthYear] = useState('');
  const [height, setHeight] = useState('');

  useEffect(() => {
    if (!profile) return;
    setSex(profile.sex);
    setActivity(profile.activity);
    setBirthYear(String(profile.birthYear));
    setHeight(toInputText(profile.heightCm));
  }, [profile]);

  const save = () => {
    const year = Number(birthYear);
    const heightCm = parseDecimal(height);
    if (!Number.isInteger(year) || year < MIN_BIRTH_YEAR || year > currentYear) {
      Alert.alert('Doğum yılı', `${MIN_BIRTH_YEAR} ile ${currentYear} arasında bir yıl gir.`);
      return;
    }
    if (heightCm === null || heightCm < HEIGHT_RANGE_CM.min || heightCm > HEIGHT_RANGE_CM.max) {
      Alert.alert('Boy', `Boyu ${HEIGHT_RANGE_CM.min}-${HEIGHT_RANGE_CM.max} cm arasında gir.`);
      return;
    }
    onSave({ sex, birthYear: year, heightCm, activity });
  };

  return (
    <Card>
      <AppText variant="title">Profil</AppText>
      <SegmentedControl options={optionsFrom(SEXES, SEX_LABELS)} value={sex} onChange={setSex} />
      <TextField label="Doğum yılı" value={birthYear} onChangeText={setBirthYear} keyboardType="number-pad" />
      <TextField label="Boy (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" />
      <AppText variant="small">Aktivite</AppText>
      <SegmentedControl options={optionsFrom(ACTIVITY_LEVELS, ACTIVITY_LABELS)} value={activity} onChange={setActivity} />
      <Button title="Profili kaydet" onPress={save} />
    </Card>
  );
}
