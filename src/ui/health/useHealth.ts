import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { saveExportDirUri, saveGadgetbridgeVariant } from '../../data/healthSettingsRepository';
import type { LocalDay } from '../../domain/dates';
import type { GadgetbridgeVariant } from '../../domain/gadgetbridge';
import { pickExportDirectory } from '../../integrations/gadgetbridge/exportFile';
import { requestReadPermissions } from '../../integrations/healthConnect/healthConnect';
import { reportError } from '../reportError';
import { useDatabase } from '../useDatabase';
import { loadHealth, type HealthSnapshot } from './loadHealth';

export interface HealthController {
  /** Seçili güne ait değilse (gün değişti, okuma sürüyor) null. */
  snapshot: HealthSnapshot | null;
  /** Hangi güne ait olursa olsun son başarılı okuma (kurulum bölümü güne bağlı değil); hiç okunmadıysa null. */
  lastSnapshot: HealthSnapshot | null;
  /** Son okuma tümden başarısız olduysa (ör. uygulamanın kendi veri tabanı) kullanıcıya gösterilecek metin. */
  loadError: string | null;
  refreshing: boolean;
  refresh: () => void;
  requestPermissions: () => void;
  pickExportFolder: () => void;
  setVariant: (variant: GadgetbridgeVariant) => void;
}

/**
 * Sekme açılınca, uygulama ön plana gelince ve aşağı çekince okur. Arka planda okuma yok.
 * Okuma hatası pencere açmaz (her odakta tekrar ederdi); ekranda durum olarak görünür.
 */
export function useHealth(day: LocalDay): HealthController {
  const db = useDatabase();
  const [snapshot, setSnapshot] = useState<HealthSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const applyLoaded = (loaded: HealthSnapshot) => {
    setSnapshot(loaded);
    setLoadError(null);
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const load = () => {
        loadHealth(db, day, false)
          .then((loaded) => {
            if (!active) return;
            setSnapshot(loaded);
            setLoadError(null);
          })
          .catch((error: unknown) => {
            if (active) setLoadError(loadFailureText(error));
          });
      };
      load();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') load();
      });
      return () => {
        active = false;
        subscription.remove();
      };
    }, [db, day]),
  );

  /** Kullanıcının başlattığı işin (izin, klasör seçimi) hatası pencereyle gösterilir; ardından yeniden okunur. */
  const runThenReload = (task: () => Promise<unknown>, forceCopy: boolean) => {
    setRefreshing(true);
    task()
      .catch(reportError)
      .then(() => loadHealth(db, day, forceCopy))
      .then(applyLoaded, (error: unknown) => setLoadError(loadFailureText(error)))
      .finally(() => setRefreshing(false));
  };

  return {
    snapshot: snapshot?.day === day ? snapshot : null,
    lastSnapshot: snapshot,
    loadError,
    refreshing,
    refresh: () => runThenReload(async () => undefined, true),
    requestPermissions: () => runThenReload(requestReadPermissions, false),
    pickExportFolder: () =>
      runThenReload(async () => {
        const uri = await pickExportDirectory();
        if (uri !== null) await saveExportDirUri(db, uri);
      }, true),
    setVariant: (variant) => runThenReload(() => saveGadgetbridgeVariant(db, variant), false),
  };
}

function loadFailureText(error: unknown): string {
  return `Sağlık verisi okunamadı: ${error instanceof Error ? error.message : String(error)}`;
}
