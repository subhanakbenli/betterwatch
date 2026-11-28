import type { SQLiteDatabase } from 'expo-sqlite';

import { deleteLegacyBackupStatus } from './backupRepository';
import { migrate } from './migrations';
import type { SqlDatabase, SqlValue } from './sqlDatabase';

export const DATABASE_NAME = 'kalori.db';

export function fromExpoDatabase(db: SQLiteDatabase): SqlDatabase {
  return {
    exec: (sql) => db.execAsync(sql),
    run: (sql, params = []) => db.runAsync(sql, toBindParams(params)),
    getAll: <T>(sql: string, params: readonly SqlValue[] = []) => db.getAllAsync<T>(sql, toBindParams(params)),
    getFirst: <T>(sql: string, params: readonly SqlValue[] = []) => db.getFirstAsync<T>(sql, toBindParams(params)),
  };
}

/** `SQLiteProvider`'ın `onInit`'i: açılışta bir kez çalışır. */
export async function initExpoDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL');
  const database = fromExpoDatabase(db);
  await migrate(database);
  await deleteLegacyBackupStatus(database);
}

function toBindParams(params: readonly SqlValue[]): SqlValue[] {
  return [...params];
}
