import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import {
  ageFromBirthYear,
  calculateTarget,
  SAFE_MINIMUM_KCAL,
  WEIGHT_GOALS,
  type BodyProfile,
  type TargetSetting,
  type WeightGoal,
} from '../../domain/goals';
import { formatKcal, parseDecimal } from '../../domain/numberFormat';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { optionsFrom, SegmentedControl } from '../components/SegmentedControl';
import { TextField } from '../components/TextField';
import { GOAL_LABELS } from '../labels';

type Mode = TargetSetting['mode'];

const MODE_OPTIONS = [
  { value: 'calculated', label: 'Hesapla' },
  { value: 'manual', label: 'Elle gir' },
] as const;

const WEEKLY_KG_OPTIONS = [
  { value: '0.25', label: '0,25 kg' },
  { value: '0.5', label: '0,5 kg' },
  { value: '0.75', label: '0,75 kg' },
  { value: '1', label: '1 kg' },
] as const;
type WeeklyKgOption = (typeof WEEKLY_KG_OPTIONS)[number]['value'];

const MANUAL_RANGE_KCAL = { min: 500, max: 6000 };

interface Props {
  setting: TargetSetting;
  profile: BodyProfile | null;
  weightKg: number | null;
  currentYear: number;
  onSave: (setting: TargetSetting) => void;
}

export function TargetSection({ setting, profile, weightKg, currentYear, onSave }: Props) {
  const [mode, setMode] = useState<Mode>(setting.mode);
  const [goal, setGoal] = useState<WeightGoal>('maintain');
  const [weeklyKg, setWeeklyKg] = useState<WeeklyKgOption>('0.5');
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    setMode(setting.mode);
    if (setting.mode === 'manual') {
      setManualText(String(setting.kcal));
      return;
    }
    setGoal(setting.goal);
    setWeeklyKg(toWeeklyOption(setting.weeklyKg));
  }, [setting]);

  const save = () => {
    if (mode === 'calculated') {
      onSave({ mode, goal, weeklyKg: Number(weeklyKg) });
      return;
    }
    const kcal = parseDecimal(manualText);
    if (kcal === null || kcal < MANUAL_RANGE_KCAL.min || kcal > MANUAL_RANGE_KCAL.max) {
      Alert.alert('Hedef', `Hedefi ${MANUAL_RANGE_KCAL.min}-${MANUAL_RANGE_KCAL.max} kcal arasında gir.`);
      return;
    }
    onSave({ mode, kcal });
  };

  return (
    <Card>
      <AppText variant="title">Günlük kalori hedefi</AppText>
      <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={setMode} />
      {mode === 'calculated' ? (
        <>
          <SegmentedControl options={optionsFrom(WEIGHT_GOALS, GOAL_LABELS)} value={goal} onChange={setGoal} />
          {goal !== 'maintain' ? (
            <>
              <AppText variant="small">Haftalık hedef</AppText>
              <SegmentedControl options={WEEKLY_KG_OPTIONS} value={weeklyKg} onChange={setWeeklyKg} />
            </>
          ) : null}
          <CalculationDetails profile={profile} weightKg={weightKg} currentYear={currentYear} goal={goal} weeklyKg={Number(weeklyKg)} />
        </>
      ) : (
        <TextField label="Hedef (kcal)" value={manualText} onChangeText={setManualText} keyboardType="number-pad" />
      )}
      <Button title="Hedefi kaydet" onPress={save} />
    </Card>
  );
}

interface DetailsProps {
  profile: BodyProfile | null;
  weightKg: number | null;
  currentYear: number;
  goal: WeightGoal;
  weeklyKg: number;
}

function CalculationDetails({ profile, weightKg, currentYear, goal, weeklyKg }: DetailsProps) {
  if (!profile || weightKg === null) {
    return <AppText color="warning">Hesap için önce profili kaydet ve bir kilo gir.</AppText>;
  }
  const metrics = { sex: profile.sex, weightKg, heightCm: profile.heightCm, age: ageFromBirthYear(profile.birthYear, currentYear) };
  const result = calculateTarget(metrics, profile.activity, goal, weeklyKg);
  return (
    <>
      <AppText variant="small">
        Bazal metabolizma (Mifflin-St Jeor): {formatKcal(result.bmr)} kcal · Günlük harcama: {formatKcal(result.tdee)} kcal
      </AppText>
      <AppText variant="title">Hedef: {formatKcal(result.kcal)} kcal</AppText>
      {result.clampedToSafeMinimum ? (
        <AppText color="warning">
          Hesaplanan {formatKcal(result.unclampedKcal)} kcal, güvenli alt sınırın ({SAFE_MINIMUM_KCAL[profile.sex]} kcal) altında
          kaldığı için hedef bu sınıra çekildi. Daha yavaş bir haftalık hedef seçebilirsin.
        </AppText>
      ) : null}
    </>
  );
}

function toWeeklyOption(weeklyKg: number): WeeklyKgOption {
  return WEEKLY_KG_OPTIONS.find((option) => Number(option.value) === weeklyKg)?.value ?? '0.5';
}
