import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { autoBackupIfDue } from './backupRunner';

/**
 * Uygulama açılınca ve öne gelince günlük yedeğin zamanı gelmişse arka planda sessizce yedekler.
 * Uygulama kapalıyken çalışan görev yok: veri yalnız uygulama açıkken değişir.
 */
export function AutoBackup() {
  const sqlite = useSQLiteContext();
  useEffect(() => {
    autoBackupIfDue(sqlite);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') autoBackupIfDue(sqlite);
    });
    return () => subscription.remove();
  }, [sqlite]);
  return null;
}
