/**
 * Saatten gelen günlük sağlık verisinin tipleri ve saf hesapları. Kaynağa (Health Connect,
 * Gadgetbridge veri tabanı) bağlı değildir; dönüştürücüler kaynak kaydını buradaki tiplere çevirir.
 */
import { toLocalDay, type LocalDay } from './dates';

/** Epoch ms; bitiş hariç. */
export interface TimeRange {
  startMs: number;
  endMs: number;
}

export interface TimedValue {
  timeMs: number;
  value: number;
}

export interface NumberStats {
  min: number;
  avg: number;
  max: number;
  count: number;
}

export function isPresent<T>(value: T | null): value is T {
  return value !== null;
}

export function durationMinutes(range: TimeRange): number {
  return Math.max(0, range.endMs - range.startMs) / 60_000;
}

/**
 * Ölçüm değerlerinin min/ort/maks'ı. Sonlu olmayan ve 0 ya da altındaki değerler "ölçülmedi"
 * sayılıp atılır (nabız, SpO2, HRV, sıcaklık, stresin hiçbiri 0 olamaz). Geçerli değer yoksa null:
 * "veri yok" ile "0" karışmasın.
 */
export function summarizeMeasurements(values: readonly number[]): NumberStats | null {
  let count = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  // Bir günde on binlerce nabız örneği olabilir; Math.min(...dizi) yığını taşırabilir.
  for (const value of values) {
    if (!Number.isFinite(value) || value <= 0) continue;
    count += 1;
    sum += value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return count === 0 ? null : { min, avg: sum / count, max, count };
}

/** Verilen andan önceki en son değer (eşitlik dahil değil); yoksa null. */
export function latestValue(values: readonly TimedValue[], beforeMs: number = Infinity): TimedValue | null {
  let latest: TimedValue | null = null;
  for (const value of values) {
    if (value.timeMs >= beforeMs) continue;
    if (latest === null || value.timeMs > latest.timeMs) latest = value;
  }
  return latest;
}

// --- Uyku ---

/** 'asleep' = evresi bilinmeyen uyku (kaynak yalnız "uyuyor" dediğinde). */
export type SleepStage = 'deep' | 'light' | 'rem' | 'asleep' | 'awake' | 'unknown';

/** Ekranda gösterim sırası. */
export const SLEEP_STAGES: readonly SleepStage[] = ['deep', 'light', 'rem', 'asleep', 'awake', 'unknown'];

/**
 * Uyku süresine sayılan evreler. Evresi bilinmeyen dilim ('unknown') oturumun içinde olduğu için uyku
 * sayılır, ama evre dökümünde ayrı durur (oturumun tamamı bilinmeyen evreyle gelirse "0 dk" görünmesin).
 */
const ASLEEP_STAGES: ReadonlySet<SleepStage> = new Set<SleepStage>(['deep', 'light', 'rem', 'asleep', 'unknown']);

export interface SleepStageSpan extends TimeRange {
  stage: SleepStage;
}

export interface SleepSession extends TimeRange {
  stages: readonly SleepStageSpan[];
}

/**
 * Gün sınırı kuralı ("uyanılan gün"): bir uyku, BİTTİĞİ yerel takvim gününe yazılır.
 * 28 Kasım 23:40 – 29 Kasım 07:10 uykusu 29 Kasım'ındır; gündüz şekerlemesi de bittiği günün.
 */
export function sleepDayOf(sleep: TimeRange): LocalDay {
  return toLocalDay(new Date(sleep.endMs));
}

export function sleepsForDay<T extends TimeRange>(sleeps: readonly T[], day: LocalDay): T[] {
  return sleeps.filter((sleep) => sleepDayOf(sleep) === day);
}

export interface SleepSummary extends TimeRange {
  /** Birbirinden ayrı uyku dönemi sayısı (gece + şekerleme); iç içe ya da üst üste binen oturumlar tek sayılır. */
  sessionCount: number;
  /** Oturumların kapsadığı süre (uyanık evreler dahil). */
  inBedMinutes: number;
  /** Uyku evrelerinin kapsadığı süre; evre bilgisi olmayan oturumda oturum süresinin tamamı. */
  asleepMinutes: number;
  stageMinutes: Record<SleepStage, number>;
  /** En az bir oturumda evre bilgisi var mı. Yoksa evre dökümü gösterilmez. */
  hasStages: boolean;
}

/**
 * Aynı günün uyku oturumlarını (gece + şekerleme) tek özete toplar; oturum yoksa null.
 * Süreler aralıkların birleşimiyle hesaplanır: iç içe ya da üst üste binen oturumlardaki aynı dakika bir kez
 * sayılır (Gadgetbridge iç içe kısmi kayıt yazabiliyor; DB yolu da içtekileri atıyor: `dropNestedSleeps`).
 * Evre dilimleri kendi oturumunun sınırına kırpılır.
 */
export function summarizeSleep(sessions: readonly SleepSession[]): SleepSummary | null {
  if (sessions.length === 0) return null;
  const spans = sessions.flatMap((session) => session.stages.map((span) => clipToRange(span, session)));
  const asleepRanges = sessions.flatMap((session): TimeRange[] =>
    session.stages.length > 0
      ? session.stages.filter((span) => ASLEEP_STAGES.has(span.stage)).map((span) => clipToRange(span, session))
      : [session],
  );
  const stageMinutes = emptyStageMinutes();
  for (const stage of SLEEP_STAGES) stageMinutes[stage] = unionMinutes(spans.filter((span) => span.stage === stage));
  return {
    startMs: Math.min(...sessions.map((session) => session.startMs)),
    endMs: Math.max(...sessions.map((session) => session.endMs)),
    sessionCount: mergeRanges(sessions).length,
    inBedMinutes: unionMinutes(sessions),
    asleepMinutes: unionMinutes(asleepRanges),
    stageMinutes,
    hasStages: sessions.some((session) => session.stages.length > 0),
  };
}

/** Sıralı, birbirine değmeyen aralıklar; değen ya da üst üste binen aralıklar birleşir, boş aralıklar atılır. */
export function mergeRanges(ranges: readonly TimeRange[]): TimeRange[] {
  const sorted = ranges
    .filter((range) => range.endMs > range.startMs)
    .map((range) => ({ startMs: range.startMs, endMs: range.endMs }))
    .sort((a, b) => a.startMs - b.startMs);
  const merged: TimeRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.startMs <= last.endMs) last.endMs = Math.max(last.endMs, range.endMs);
    else merged.push(range);
  }
  return merged;
}

/** Aralıkların birleşiminin süresi (dk). */
export function unionMinutes(ranges: readonly TimeRange[]): number {
  return mergeRanges(ranges).reduce((sum, range) => sum + durationMinutes(range), 0);
}

function clipToRange<T extends TimeRange>(span: T, range: TimeRange): T {
  return { ...span, startMs: Math.max(span.startMs, range.startMs), endMs: Math.min(span.endMs, range.endMs) };
}

function emptyStageMinutes(): Record<SleepStage, number> {
  return { deep: 0, light: 0, rem: 0, asleep: 0, awake: 0, unknown: 0 };
}

// --- Stres ---

export type StressLevel = 'relaxed' | 'mild' | 'moderate' | 'high';

/** Gadgetbridge'in Huawei stres skoru (1-99) için kullandığı sınırlar: 1-29, 30-59, 60-79, 80+. */
export function stressLevel(score: number): StressLevel {
  if (score >= 80) return 'high';
  if (score >= 60) return 'moderate';
  if (score >= 30) return 'mild';
  return 'relaxed';
}

export interface StressSample extends TimeRange {
  score: number;
}

export interface StressSummary {
  stats: NumberStats;
  /** Günlük ortalamanın seviyesi. */
  level: StressLevel;
  latest: StressSample;
}

export function summarizeStress(samples: readonly StressSample[]): StressSummary | null {
  const stats = summarizeMeasurements(samples.map((sample) => sample.score));
  if (stats === null) return null;
  const latest = samples.reduce((a, b) => (b.endMs > a.endMs ? b : a));
  return { stats, level: stressLevel(Math.round(stats.avg)), latest };
}

// --- Antrenman ---

export interface Workout extends TimeRange {
  /** Health Connect `ExerciseType` kodu. */
  exerciseType: number;
  title: string | null;
}

/** `beforeMs`'den önce başlamış antrenmanlar, en yenisi başta, en çok `limit` tane. */
export function recentWorkouts(workouts: readonly Workout[], beforeMs: number, limit: number): Workout[] {
  return workouts
    .filter((workout) => workout.startMs < beforeMs)
    .sort((a, b) => b.startMs - a.startMs)
    .slice(0, limit);
}

// --- Günlük özet ---

/** Health Connect'ten (Gadgetbridge kaynağı) bir gün için okunanlar. null = veri yok ya da izin yok. */
export interface HealthConnectDay {
  steps: number | null;
  distanceMeters: number | null;
  activeKcal: number | null;
  heartRate: NumberStats | null;
  sleep: SleepSummary | null;
  spo2: NumberStats | null;
  hrvMs: NumberStats | null;
  skinTemperatureC: NumberStats | null;
  /** Seçili günün sonuna kadarki en son ölçüm (VO2 max her gün ölçülmez). */
  vo2Max: TimedValue | null;
  workouts: Workout[];
  /** Okunurken hata veren ölçümler: kartları "okunamadı" der ("veri yok" değil). Yoksa hepsi okundu. */
  unreadable?: readonly HealthConnectMetric[];
}

export type HealthConnectMetric = Exclude<keyof HealthConnectDay, 'unreadable'>;

/** Health Connect'te olmayıp Gadgetbridge veri tabanından okunanlar. */
export interface GadgetbridgeDay {
  stress: StressSummary | null;
  restingHeartRate: number | null;
  sleepScore: number | null;
}
