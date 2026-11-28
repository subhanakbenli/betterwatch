/**
 * Gadgetbridge veri tabanı kopyasından günlük okuma. Yalnız `SqlDatabase` dar arayüzünü kullanır;
 * testte aynı sorgular `node:sqlite` ile gerçek bir test DB'sinde koşturulabilir.
 * Yalnız Health Connect'te olmayanlar okunur: stres, dinlenme nabzı, uyku skoru.
 *
 * Şema Gadgetbridge sürümüyle değişebilir: her sorgudan önce `PRAGMA table_info` ile tablo ve sütun
 * kontrol edilir; eksikse o metrik "veri yok" (null) sayılır, hata atılmaz.
 */
import { schemaVersion } from '../../data/migrations';
import type { SqlDatabase, SqlValue } from '../../data/sqlDatabase';
import { addDays, localDayRangeMs, type LocalDay } from '../../domain/dates';
import {
  WATCH_DEVICE_TYPE_NAME,
  latestRestingHeartRate,
  sleepScoreForDay,
  toStressSample,
  type ActivityRow,
  type SleepStatsRow,
  type StressRow,
} from '../../domain/gadgetbridge';
import { isPresent, summarizeStress, type GadgetbridgeDay, type StressSummary } from '../../domain/health';

export interface GadgetbridgeReadResult {
  /** Dışa aktarılan DB'nin `PRAGMA user_version` değeri (Gadgetbridge şema sürümü; 2026.11.1'de 160). */
  schemaVersion: number;
  /** `DEVICE` tablosunda saat (GT 6) kaydı bulundu mu. */
  watchFound: boolean;
  day: GadgetbridgeDay;
}

const EMPTY_DAY: GadgetbridgeDay = { stress: null, restingHeartRate: null, sleepScore: null };

export async function readGadgetbridgeDay(db: SqlDatabase, day: LocalDay): Promise<GadgetbridgeReadResult> {
  const version = await schemaVersion(db);
  const deviceIds = await watchDeviceIds(db);
  if (deviceIds.length === 0) return { schemaVersion: version, watchFound: false, day: EMPTY_DAY };
  const [stress, restingHeartRate, sleepScore] = await Promise.all([
    readStress(db, deviceIds, day),
    readRestingHeartRate(db, deviceIds, day),
    readSleepScore(db, deviceIds, day),
  ]);
  return { schemaVersion: version, watchFound: true, day: { stress, restingHeartRate, sleepScore } };
}

/** Saat silinmeden yeniden eklenirse birden çok `DEVICE` satırı olabilir; hepsi alınır. */
export async function watchDeviceIds(db: SqlDatabase): Promise<number[]> {
  if (!(await hasColumns(db, 'DEVICE', ['_id', 'TYPE_NAME']))) return [];
  const rows = await db.getAll<{ _id: number }>('SELECT _id FROM DEVICE WHERE TYPE_NAME = ?', [WATCH_DEVICE_TYPE_NAME]);
  return rows.map((row) => row._id);
}

async function readStress(db: SqlDatabase, deviceIds: number[], day: LocalDay): Promise<StressSummary | null> {
  if (!(await hasColumns(db, 'HUAWEI_STRESS_SAMPLE', ['DEVICE_ID', 'TIMESTAMP', 'START_TIME', 'STRESS']))) return null;
  const { startMs, endMs } = localDayRangeMs(day);
  const rows = await db.getAll<StressRow>(
    `SELECT TIMESTAMP, START_TIME, STRESS FROM HUAWEI_STRESS_SAMPLE
     WHERE DEVICE_ID IN (${placeholders(deviceIds)}) AND TIMESTAMP >= ? AND TIMESTAMP < ?
     ORDER BY TIMESTAMP`,
    [...deviceIds, startMs, endMs],
  );
  return summarizeStress(rows.map(toStressSample).filter(isPresent));
}

async function readRestingHeartRate(db: SqlDatabase, deviceIds: number[], day: LocalDay): Promise<number | null> {
  const columns = ['DEVICE_ID', 'TIMESTAMP', 'OTHER_TIMESTAMP', 'RESTING_HEART_RATE'];
  if (!(await hasColumns(db, 'HUAWEI_ACTIVITY_SAMPLE', columns))) return null;
  const { startMs, endMs } = localDayRangeMs(day);
  // Bu tabloda TIMESTAMP saniye.
  const rows = await db.getAll<ActivityRow>(
    `SELECT TIMESTAMP, OTHER_TIMESTAMP, RESTING_HEART_RATE FROM HUAWEI_ACTIVITY_SAMPLE
     WHERE DEVICE_ID IN (${placeholders(deviceIds)}) AND TIMESTAMP >= ? AND TIMESTAMP < ?`,
    [...deviceIds, Math.floor(startMs / 1000), Math.floor(endMs / 1000)],
  );
  return latestRestingHeartRate(rows);
}

async function readSleepScore(db: SqlDatabase, deviceIds: number[], day: LocalDay): Promise<number | null> {
  const columns = ['DEVICE_ID', 'TIMESTAMP', 'WAKEUP_TIME', 'SLEEP_SCORE'];
  if (!(await hasColumns(db, 'HUAWEI_SLEEP_STATS_SAMPLE', columns))) return null;
  // Uyku uyanılan güne yazılır; önceki akşam başlayan uykuyu kaçırmamak için bir gün geriden başlanır.
  const startMs = localDayRangeMs(addDays(day, -1)).startMs;
  const endMs = localDayRangeMs(day).endMs;
  const rows = await db.getAll<SleepStatsRow>(
    `SELECT TIMESTAMP, WAKEUP_TIME, SLEEP_SCORE FROM HUAWEI_SLEEP_STATS_SAMPLE
     WHERE DEVICE_ID IN (${placeholders(deviceIds)}) AND TIMESTAMP >= ? AND TIMESTAMP < ?`,
    [...deviceIds, startMs, endMs],
  );
  return sleepScoreForDay(rows, day);
}

/** Tablo yoksa `PRAGMA table_info` boş döner; o durumda da false. Tablo adı yalnız sabitlerden gelir. */
async function hasColumns(db: SqlDatabase, table: string, columns: readonly string[]): Promise<boolean> {
  const rows = await db.getAll<{ name: string }>(`PRAGMA table_info(${table})`);
  const names = new Set(rows.map((row) => row.name));
  return columns.every((column) => names.has(column));
}

function placeholders(values: readonly SqlValue[]): string {
  return values.map(() => '?').join(', ');
}
