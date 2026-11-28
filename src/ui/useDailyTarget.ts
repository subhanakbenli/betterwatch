import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadProfile, loadTargetSetting } from '../data/settingsRepository';
import { latestWeight } from '../data/weightRepository';
import { todayLocalDay, yearOf } from '../domain/dates';
import { resolveDailyTargetKcal } from '../domain/goals';
import { reportError } from './reportError';
import { useDatabase } from './useDatabase';

/** Güncel günlük kalori hedefi; profil/kilo eksikse null. Geçmiş günler için de bugünkü hedef kullanılır. */
export function useDailyTarget(): number | null {
  const db = useDatabase();
  const [target, setTarget] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      Promise.all([loadTargetSetting(db), loadProfile(db), latestWeight(db)])
        .then(([setting, profile, weight]) =>
          setTarget(resolveDailyTargetKcal(setting, profile, weight?.kg ?? null, yearOf(todayLocalDay()))),
        )
        .catch(reportError);
    }, [db]),
  );

  return target;
}
