import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { migrate } from '../../src/data/migrations';
import type { RunResult, SqlDatabase, SqlValue } from '../../src/data/sqlDatabase';

/**
 * `SqlDatabase` arayüzünün Node 24 yerleşik `node:sqlite` uyarlaması (README "Testlerde sqlite").
 * Bellek içi gerçek sqlite: migration ve SQL'ler uygulamadakiyle aynı motorda koşar.
 */
export function fromNodeDatabase(raw: DatabaseSync): SqlDatabase {
  return {
    exec: async (sql) => {
      raw.exec(sql);
    },
    run: async (sql, params = []) => {
      const result = raw.prepare(sql).run(...toInput(params));
      const run: RunResult = { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
      return run;
    },
    getAll: async <T>(sql: string, params: readonly SqlValue[] = []) =>
      raw.prepare(sql).all(...toInput(params)) as unknown as T[],
    getFirst: async <T>(sql: string, params: readonly SqlValue[] = []) =>
      (raw.prepare(sql).get(...toInput(params)) ?? null) as unknown as T | null,
  };
}

function toInput(params: readonly SqlValue[]): SQLInputValue[] {
  return [...params];
}

export interface TestDb {
  raw: DatabaseSync;
  db: SqlDatabase;
}

/** Boş bellek içi veri tabanı (migration koşulmamış). */
export function emptyDb(): TestDb {
  const raw = new DatabaseSync(':memory:');
  return { raw, db: fromNodeDatabase(raw) };
}

/** Migration'ları uygulanmış bellek içi veri tabanı. */
export async function migratedDb(): Promise<TestDb> {
  const testDb = emptyDb();
  await migrate(testDb.db);
  return testDb;
}

export function userVersion(raw: DatabaseSync): number {
  const row = raw.prepare('PRAGMA user_version').get() as { user_version: number };
  return row.user_version;
}

export function tableNames(raw: DatabaseSync): string[] {
  const rows = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  return rows.map((row) => String((row as { name: unknown }).name));
}
