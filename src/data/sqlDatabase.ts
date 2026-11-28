/**
 * Veri katmanının sqlite'a eriştiği tek dar arayüz. Uygulamada expo-sqlite
 * (`expoSqlDatabase.ts`), testlerde Node'un yerleşik `node:sqlite` modülü bu arayüzü uygular;
 * böylece aynı SQL ve migration'lar Node'da gerçek bir veri tabanında koşar.
 */
export type SqlValue = string | number | null;

export interface RunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface SqlDatabase {
  /** Parametresiz, birden çok deyim içerebilen SQL (şema, PRAGMA, BEGIN/COMMIT). */
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<RunResult>;
  getAll<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  getFirst<T>(sql: string, params?: readonly SqlValue[]): Promise<T | null>;
}
