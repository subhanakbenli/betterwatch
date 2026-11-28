import type { LocalDay } from '../domain/dates';
import type { LogEntry, NewLogEntry } from '../domain/logEntry';
import type { MealType } from '../domain/meal';
import type { SqlDatabase } from './sqlDatabase';

interface LogEntryRow {
  id: number;
  day: string;
  meal: MealType;
  food_id: string;
  food_name: string;
  grams: number;
  kcal_100g: number;
  protein_100g: number;
  carbs_100g: number;
  fat_100g: number;
  fiber_100g: number | null;
  food_estimated: number;
  grams_estimated: number;
  created_at: number;
}

export interface DayKcal {
  day: LocalDay;
  kcal: number;
}

const SELECT_ENTRY = 'SELECT * FROM log_entries';

export async function addLogEntry(db: SqlDatabase, entry: NewLogEntry, now: number = Date.now()): Promise<number> {
  const result = await db.run(
    `INSERT INTO log_entries
      (day, meal, food_id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g,
      food_estimated, grams_estimated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.day,
      entry.meal,
      entry.foodId,
      entry.foodName,
      entry.grams,
      entry.per100g.kcal,
      entry.per100g.protein,
      entry.per100g.carbs,
      entry.per100g.fat,
      entry.per100g.fiber ?? null,
      entry.foodEstimated ? 1 : 0,
      entry.gramsEstimated ? 1 : 0,
      now,
    ],
  );
  return result.lastInsertRowId;
}

export async function getLogEntry(db: SqlDatabase, id: number): Promise<LogEntry | null> {
  const row = await db.getFirst<LogEntryRow>(`${SELECT_ENTRY} WHERE id = ?`, [id]);
  return row ? toLogEntry(row) : null;
}

export async function listLogEntriesForDay(db: SqlDatabase, day: LocalDay): Promise<LogEntry[]> {
  const rows = await db.getAll<LogEntryRow>(`${SELECT_ENTRY} WHERE day = ? ORDER BY created_at, id`, [day]);
  return rows.map(toLogEntry);
}

/** Gramı kullanıcı girdiği için artık varsayılan ölçü tahmini değildir. */
export async function updateLogEntryGrams(db: SqlDatabase, id: number, grams: number): Promise<void> {
  await db.run('UPDATE log_entries SET grams = ?, grams_estimated = 0 WHERE id = ?', [grams, id]);
}

export async function deleteLogEntry(db: SqlDatabase, id: number): Promise<void> {
  await db.run('DELETE FROM log_entries WHERE id = ?', [id]);
}

/** Kaydı olan son günlerin toplam kalorisi, en yeni gün önce. */
export async function listRecentDayTotals(db: SqlDatabase, dayLimit: number): Promise<DayKcal[]> {
  return db.getAll<DayKcal>(
    `SELECT day, SUM(grams * kcal_100g / 100.0) AS kcal
     FROM log_entries GROUP BY day ORDER BY day DESC LIMIT ?`,
    [dayLimit],
  );
}

/** En son eklenen farklı yemeklerin kimlikleri, en yeni önce (kısayol listesi için). */
export async function listRecentFoodIds(db: SqlDatabase, limit: number): Promise<string[]> {
  const rows = await db.getAll<{ food_id: string }>(
    `SELECT food_id FROM log_entries GROUP BY food_id ORDER BY MAX(created_at) DESC, MAX(id) DESC LIMIT ?`,
    [limit],
  );
  return rows.map((row) => row.food_id);
}

function toLogEntry(row: LogEntryRow): LogEntry {
  return {
    id: row.id,
    day: row.day,
    meal: row.meal,
    foodId: row.food_id,
    foodName: row.food_name,
    grams: row.grams,
    per100g: {
      kcal: row.kcal_100g,
      protein: row.protein_100g,
      carbs: row.carbs_100g,
      fat: row.fat_100g,
      fiber: row.fiber_100g ?? undefined,
    },
    foodEstimated: row.food_estimated === 1,
    gramsEstimated: row.grams_estimated === 1,
    createdAt: row.created_at,
  };
}

export async function addLogEntries(db: SqlDatabase, entries: readonly NewLogEntry[], now: number = Date.now()): Promise<void> {
  for (const entry of entries) await addLogEntry(db, entry, now);
}
