/**
 * Gadgetbridge'in dışa aktardığı veri tabanı (`Gadgetbridge.db`) satırlarını domain tiplerine çeviren
 * saf dönüştürücüler. Birim ve kodlama tuzakları yalnız burada çözülür
 * (kaynak: docs/arastirma/saat-verisi.md §3.3):
 * - "activity" tablolarında TIMESTAMP saniye, diğer Huawei tablolarında milisaniye,
 * - -1 = ölçülmedi,
 * - nabız sütunları işaretli bayt (okurken `& 255`),
 * - activity tablosunda her ölçüm başlangıç/bitiş satır çifti; asıl satır TIMESTAMP <= OTHER_TIMESTAMP.
 */
import type { LocalDay } from './dates';
import {
  durationMinutes,
  isPresent,
  latestValue,
  sleepsForDay,
  type StressSample,
  type TimeRange,
  type TimedValue,
} from './health';

export type GadgetbridgeVariant = 'stable' | 'nightly' | 'nightly_nopebble';

export const GADGETBRIDGE_VARIANTS: readonly GadgetbridgeVariant[] = ['stable', 'nightly', 'nightly_nopebble'];

/**
 * Health Connect `dataOriginFilter` ve paket görünürlüğü için Gadgetbridge paket adları
 * (saat-verisi.md §1; Pebble'sız nightly: kadran.md).
 */
export const GADGETBRIDGE_PACKAGES: Record<GadgetbridgeVariant, string> = {
  stable: 'nodomain.freeyourgadget.gadgetbridge',
  nightly: 'nodomain.freeyourgadget.gadgetbridge.nightly',
  nightly_nopebble: 'nodomain.freeyourgadget.gadgetbridge.nightly_nopebble',
};

/** `DEVICE.TYPE_NAME` değeri (Gadgetbridge `DeviceType.HUAWEIWATCHGT6`). */
// DOĞRULANMADI: GT 6 Pro'nun da aynı TYPE_NAME ile kaydedildiği (rapor yalnız bu sabiti gösteriyor).
export const WATCH_DEVICE_TYPE_NAME = 'HUAWEIWATCHGT6';

const NOT_MEASURED = -1;
const STRESS_SCORE_MIN = 1;
const STRESS_SCORE_MAX = 99;
// DOĞRULANMADI: uyku skorunun aralığı raporda yok; 1-100 dışı "ölçülmedi" sayılıyor.
const SLEEP_SCORE_MIN = 1;
const SLEEP_SCORE_MAX = 100;

export function secondsToMs(seconds: number): number {
  return seconds * 1000;
}

/** İşaretli bayt olarak saklanan değeri 0-255'e çevirir; -1 (ölçülmedi) ve null → null. */
export function unsignedByte(value: number | null): number | null {
  if (value === null || value === NOT_MEASURED) return null;
  return value & 0xff;
}

// --- HUAWEI_STRESS_SAMPLE (ms) ---

export interface StressRow {
  /** Ölçüm aralığının bitişi, ms. */
  TIMESTAMP: number;
  /** Ölçüm aralığının başlangıcı, ms. */
  START_TIME: number | null;
  STRESS: number | null;
}

export function toStressSample(row: StressRow): StressSample | null {
  const score = row.STRESS;
  if (score === null || score < STRESS_SCORE_MIN || score > STRESS_SCORE_MAX) return null;
  return { startMs: row.START_TIME ?? row.TIMESTAMP, endMs: row.TIMESTAMP, score };
}

// --- HUAWEI_ACTIVITY_SAMPLE (saniye) ---

export interface ActivityRow {
  /** Saniye. */
  TIMESTAMP: number;
  OTHER_TIMESTAMP: number | null;
  RESTING_HEART_RATE: number | null;
}

/**
 * Her kayıt bir başlangıç + bitiş satır çifti; asıl satır TIMESTAMP <= OTHER_TIMESTAMP olandır.
 * OTHER_TIMESTAMP boşsa SQL'deki gibi (NULL karşılaştırması yanlış) asıl satır sayılmaz.
 */
export function isPrimaryActivityRow(row: ActivityRow): boolean {
  return row.OTHER_TIMESTAMP !== null && row.TIMESTAMP <= row.OTHER_TIMESTAMP;
}

export function toRestingHeartRate(row: ActivityRow): TimedValue | null {
  if (!isPrimaryActivityRow(row)) return null;
  const bpm = unsignedByte(row.RESTING_HEART_RATE);
  if (bpm === null || bpm === 0) return null;
  return { timeMs: secondsToMs(row.TIMESTAMP), value: bpm };
}

/** Günün en son geçerli dinlenme nabzı; yoksa null. */
export function latestRestingHeartRate(rows: readonly ActivityRow[]): number | null {
  return latestValue(rows.map(toRestingHeartRate).filter(isPresent))?.value ?? null;
}

// --- HUAWEI_SLEEP_STATS_SAMPLE (ms) ---

export interface SleepStatsRow {
  /** Uyku başlangıcı, ms. */
  TIMESTAMP: number;
  /** Uyanma, ms. */
  WAKEUP_TIME: number | null;
  SLEEP_SCORE: number | null;
}

export interface ScoredSleep extends TimeRange {
  score: number | null;
}

export function toScoredSleep(row: SleepStatsRow): ScoredSleep | null {
  if (row.WAKEUP_TIME === null || row.WAKEUP_TIME <= row.TIMESTAMP) return null;
  const score = row.SLEEP_SCORE;
  const valid = score !== null && score >= SLEEP_SCORE_MIN && score <= SLEEP_SCORE_MAX;
  return { startMs: row.TIMESTAMP, endMs: row.WAKEUP_TIME, score: valid ? score : null };
}

/**
 * Aynı gece için iç içe kısmi kayıtlar olabiliyor; Gadgetbridge en uzununu alıp içindekileri atıyor.
 * Burada da başka bir kaydın içinde kalanlar atılır; birebir aynı aralıklardan ilki kalır.
 */
export function dropNestedSleeps<T extends TimeRange>(sleeps: readonly T[]): T[] {
  return sleeps.filter((sleep, index) => !sleeps.some((other, otherIndex) => covers(other, otherIndex, sleep, index)));
}

function covers(outer: TimeRange, outerIndex: number, inner: TimeRange, innerIndex: number): boolean {
  if (outerIndex === innerIndex) return false;
  if (outer.startMs > inner.startMs || outer.endMs < inner.endMs) return false;
  const sameRange = outer.startMs === inner.startMs && outer.endMs === inner.endMs;
  return !sameRange || outerIndex < innerIndex;
}

/** Günün (uyanılan gün kuralı) en uzun uykusunun skoru; yoksa ya da ölçülmemişse null. */
export function sleepScoreForDay(rows: readonly SleepStatsRow[], day: LocalDay): number | null {
  const sleeps = sleepsForDay(dropNestedSleeps(rows.map(toScoredSleep).filter(isPresent)), day);
  if (sleeps.length === 0) return null;
  const longest = sleeps.reduce((a, b) => (durationMinutes(b) > durationMinutes(a) ? b : a));
  return longest.score;
}

// --- Kopya ne zaman yenilenir ---

/**
 * Gadgetbridge dışa aktarımı saatler arayla yazar; dosya yüzlerce MB olabilir. Her sekme açılışında
 * kopyalamamak için son kopyadan bu kadar süre geçmeden yeniden kopyalanmaz (aşağı çekince zorlanır).
 */
export const EXPORT_COPY_MIN_INTERVAL_MS = 15 * 60_000;

export function shouldCopyExport(copiedAtMs: number | null, nowMs: number, force: boolean): boolean {
  return force || copiedAtMs === null || nowMs - copiedAtMs >= EXPORT_COPY_MIN_INTERVAL_MS;
}
