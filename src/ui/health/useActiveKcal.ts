import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { loadHealthSettings } from '../../data/healthSettingsRepository';
import type { LocalDay } from '../../domain/dates';
import { GADGETBRIDGE_PACKAGES } from '../../domain/gadgetbridge';
import { readActiveKcalIfPermitted } from '../../integrations/healthConnect/healthConnect';
import { useDatabase } from '../useDatabase';

/** Saatin o gün yaktığı aktif kalori. Health Connect yoksa, izin yoksa, veri yoksa ya da okunamazsa null; izin istemez. */
export function useActiveKcal(day: LocalDay): number | null {
  const db = useDatabase();
  const [activeKcal, setActiveKcal] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setActiveKcal(null);
      loadHealthSettings(db)
        .then((settings) => readActiveKcalIfPermitted(day, GADGETBRIDGE_PACKAGES[settings.variant]))
        .then((kcal) => {
          if (active) setActiveKcal(kcal);
        })
        // İsteğe bağlı bir bilgi satırı: okunamazsa satır gizli kalır, her odakta uyarı penceresi açılmaz.
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, [db, day]),
  );

  return activeKcal;
}
