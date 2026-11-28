import { useSQLiteContext } from 'expo-sqlite';
import { useMemo } from 'react';

import { fromExpoDatabase } from '../data/expoSqlDatabase';
import type { SqlDatabase } from '../data/sqlDatabase';

export function useDatabase(): SqlDatabase {
  const sqlite = useSQLiteContext();
  return useMemo(() => fromExpoDatabase(sqlite), [sqlite]);
}
