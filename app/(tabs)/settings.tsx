import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadProfile, loadTargetSetting, saveProfile, saveTargetSetting } from '../../src/data/settingsRepository';
import { listRecentWeights, saveWeight, type WeightEntry } from '../../src/data/weightRepository';
import { todayLocalDay, yearOf } from '../../src/domain/dates';
import { DEFAULT_TARGET_SETTING, type BodyProfile, type TargetSetting } from '../../src/domain/goals';
import { Button } from '../../src/ui/components/Button';
import { Screen } from '../../src/ui/components/Screen';
import { reportError } from '../../src/ui/reportError';
import { BackupSection } from '../../src/ui/settings/BackupSection';
import { ProfileSection } from '../../src/ui/settings/ProfileSection';
import { TargetSection } from '../../src/ui/settings/TargetSection';
import { WeightSection } from '../../src/ui/settings/WeightSection';
import { useDatabase } from '../../src/ui/useDatabase';

const RECENT_WEIGHT_LIMIT = 10;

export default function SettingsScreen() {
  const db = useDatabase();
  const [profile, setProfile] = useState<BodyProfile | null>(null);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [target, setTarget] = useState<TargetSetting>(DEFAULT_TARGET_SETTING);
  const currentYear = yearOf(todayLocalDay());

  const reloadProfile = useCallback(() => loadProfile(db).then(setProfile), [db]);
  const reloadWeights = useCallback(() => listRecentWeights(db, RECENT_WEIGHT_LIMIT).then(setWeights), [db]);
  const reloadTarget = useCallback(() => loadTargetSetting(db).then(setTarget), [db]);
  const reloadAll = useCallback(() => {
    Promise.all([reloadProfile(), reloadWeights(), reloadTarget()]).catch(reportError);
  }, [reloadProfile, reloadWeights, reloadTarget]);
  useFocusEffect(reloadAll);

  // Kayıttan sonra yalnız o bölüm yeniden okunur: diğer bölümlerin formu yeni nesne alıp kaydedilmemiş
  // değişikliklerini kaybetmesin.
  const persist = (task: Promise<void>, reloadSection: () => Promise<void>) => task.then(reloadSection).catch(reportError);

  return (
    <Screen>
      <ProfileSection profile={profile} currentYear={currentYear} onSave={(value) => persist(saveProfile(db, value), reloadProfile)} />
      <WeightSection weights={weights} onSave={(kg) => persist(saveWeight(db, { day: todayLocalDay(), kg }), reloadWeights)} />
      <TargetSection
        setting={target}
        profile={profile}
        weightKg={weights[0]?.kg ?? null}
        currentYear={currentYear}
        onSave={(value) => persist(saveTargetSetting(db, value), reloadTarget)}
      />
      <Button title="Kendi yemeklerim ve tariflerim" variant="secondary" onPress={() => router.push('/my-foods')} />
      <BackupSection onRestored={reloadAll} />
    </Screen>
  );
}
