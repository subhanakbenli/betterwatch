import type { LocalDay } from '../domain/dates';
import type { SqlDatabase } from './sqlDatabase';

export interface WeightEntry {
  day: LocalDay;
  kg: number;
}

/** Günde tek kilo kaydı: aynı güne yeniden girilirse eskisinin yerine geçer. */
export async function saveWeight(db: SqlDatabase, entry: WeightEntry, now: number = Date.now()): Promise<void> {
  await db.run(
    `INSERT INTO weight_entries (day, kg, created_at) VALUES (?, ?, ?)
     ON CONFLICT (day) DO UPDATE SET kg = excluded.kg, created_at = excluded.created_at`,
    [entry.day, entry.kg, now],
  );
}

export async function listRecentWeights(db: SqlDatabase, limit: number): Promise<WeightEntry[]> {
  return db.getAll<WeightEntry>('SELECT day, kg FROM weight_entries ORDER BY day DESC LIMIT ?', [limit]);
}

export async function latestWeight(db: SqlDatabase): Promise<WeightEntry | null> {
  return db.getFirst<WeightEntry>('SELECT day, kg FROM weight_entries ORDER BY day DESC LIMIT 1');
}
