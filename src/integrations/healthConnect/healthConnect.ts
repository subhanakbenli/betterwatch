/**
 * Health Connect'e ince erişim katmanı (react-native-health-connect 4.1.3). Yalnız okuma, yalnız ön planda.
 * Okumalar `dataOriginFilter` ile tek kaynağa (Gadgetbridge) sınırlanır: READ_STEPS izni Android 14+'ta
 * telefonun kendi adım sayımını da açar, süzülmezse toplam karışır.
 */
import {
  SdkAvailabilityStatus,
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  type ReadRecordsOptions,
  type RecordResult,
  type RecordType,
} from 'react-native-health-connect';

import { addDays, localDayRangeMs, type LocalDay } from '../../domain/dates';
import {
  recentWorkouts,
  sleepsForDay,
  summarizeSleep,
  type HealthConnectDay,
  type HealthConnectMetric,
  type TimeRange,
} from '../../domain/health';
import {
  aggregateOrNull,
  heartRateStats,
  hrvStats,
  latestVo2Max,
  oxygenSaturationStats,
  skinTemperatureStats,
  toSleepSession,
  toWorkout,
} from './mappers';

/** Okunan kayıt türleri. app.json'daki `android.permission.health.READ_*` izinleriyle birebir eşleşmeli. */
export const READ_RECORD_TYPES = [
  'Steps',
  'Distance',
  'ActiveCaloriesBurned',
  'HeartRate',
  'SleepSession',
  'ExerciseSession',
  'OxygenSaturation',
  'HeartRateVariabilityRmssd',
  'SkinTemperature',
  'Vo2Max',
] as const satisfies readonly RecordType[];

export type HealthReadType = (typeof READ_RECORD_TYPES)[number];

type TimeRangeFilter = ReadRecordsOptions['timeRangeFilter'];

export type HealthConnectAvailability = 'available' | 'update_required' | 'unavailable';

/** "Son antrenmanlar" kartı için geriye bakılan gün sayısı ve gösterilen en çok antrenman. */
export const WORKOUT_LOOKBACK_DAYS = 7;
const WORKOUT_LIMIT = 5;
/** VO2 max her gün ölçülmez; seçili günden geriye bu kadar gün içindeki en son ölçüm gösterilir. */
const VO2_MAX_LOOKBACK_DAYS = 90;

export { openHealthConnectSettings };

export async function healthConnectAvailability(): Promise<HealthConnectAvailability> {
  const status = await getSdkStatus();
  if (status === SdkAvailabilityStatus.SDK_AVAILABLE) return 'available';
  if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'update_required';
  return 'unavailable';
}

export async function grantedReadTypes(): Promise<Set<HealthReadType>> {
  await ensureInitialized();
  return readTypesIn(await getGrantedPermissions());
}

/**
 * İzin ekranını açar. `ReadHealthDataHistory` de istenir: yoksa ilk izinden 30 günden eski veri okunamaz.
 * (Yerel modül bu özel izni dönüş listesine koymuyor; dönen küme yalnız kayıt türlerini içerir.)
 */
export async function requestReadPermissions(): Promise<Set<HealthReadType>> {
  await ensureInitialized();
  const granted = await requestPermission([
    ...READ_RECORD_TYPES.map((recordType) => ({ accessType: 'read' as const, recordType })),
    { accessType: 'read', recordType: 'ReadHealthDataHistory' },
  ]);
  return readTypesIn(granted);
}

/**
 * Bir günün verisi. İzni olmayan tür okunmaz, "veri yok" (null / boş) döner. Türler bağımsız okunur:
 * birinin hatası (ör. istek kotası, okurken geri alınan izin) yalnız o ölçümü `unreadable` yapar.
 */
export async function readHealthConnectDay(
  day: LocalDay,
  dataOrigin: string,
  granted: ReadonlySet<HealthReadType>,
): Promise<HealthConnectDay> {
  const range = localDayRangeMs(day);
  const origin = [dataOrigin];
  const unreadable: HealthConnectMetric[] = [];
  const read = async <T>(metric: HealthConnectMetric, type: HealthReadType, reader: () => Promise<T>, fallback: T): Promise<T> => {
    if (!granted.has(type)) return fallback;
    try {
      return await reader();
    } catch {
      unreadable.push(metric);
      return fallback;
    }
  };

  const [steps, distanceMeters, activeKcal, heartRate, sleep, spo2, hrvMs, skinTemperatureC, vo2Max, workouts] =
    await Promise.all([
      read('steps', 'Steps', () => readSteps(range, origin), null),
      read('distanceMeters', 'Distance', () => readDistanceMeters(range, origin), null),
      read('activeKcal', 'ActiveCaloriesBurned', () => readActiveKcalIn(range, origin), null),
      read('heartRate', 'HeartRate', async () => heartRateStats(await readAll('HeartRate', range, origin)), null),
      read('sleep', 'SleepSession', () => readSleep(day, origin), null),
      read('spo2', 'OxygenSaturation', async () => oxygenSaturationStats(await readAll('OxygenSaturation', range, origin)), null),
      read('hrvMs', 'HeartRateVariabilityRmssd', async () => hrvStats(await readAll('HeartRateVariabilityRmssd', range, origin)), null),
      read('skinTemperatureC', 'SkinTemperature', async () => skinTemperatureStats(await readAll('SkinTemperature', range, origin)), null),
      read('vo2Max', 'Vo2Max', () => readLatestVo2Max(day, origin), null),
      read('workouts', 'ExerciseSession', () => readRecentWorkouts(day, origin), []),
    ]);
  return { steps, distanceMeters, activeKcal, heartRate, sleep, spo2, hrvMs, skinTemperatureC, vo2Max, workouts, unreadable };
}

/**
 * Bugün ekranı için yalnız aktif kalori. Health Connect yoksa ya da izin verilmemişse null döner;
 * izin ekranı açmaz.
 */
export async function readActiveKcalIfPermitted(day: LocalDay, dataOrigin: string): Promise<number | null> {
  if ((await healthConnectAvailability()) !== 'available') return null;
  if (!(await grantedReadTypes()).has('ActiveCaloriesBurned')) return null;
  return readActiveKcalIn(localDayRangeMs(day), [dataOrigin]);
}

let initialization: Promise<void> | null = null;

/** İzin ve okuma çağrılarından önce bir kez gerekir: yerel modül istemciyi `initialize` ile kurar. */
function ensureInitialized(): Promise<void> {
  initialization ??= initialize()
    .then((ok) => {
      if (!ok) throw new Error('Health Connect başlatılamadı.');
    })
    .catch((error: unknown) => {
      initialization = null;
      throw error;
    });
  return initialization;
}

function readTypesIn(permissions: readonly { accessType: string; recordType: string }[]): Set<HealthReadType> {
  return new Set(
    READ_RECORD_TYPES.filter((type) =>
      permissions.some((permission) => permission.accessType === 'read' && permission.recordType === type),
    ),
  );
}

async function readSteps(range: TimeRange, origin: string[]): Promise<number | null> {
  await ensureInitialized();
  const result = await aggregateRecord({ recordType: 'Steps', timeRangeFilter: between(range), dataOriginFilter: origin });
  return aggregateOrNull(result.dataOrigins, result.COUNT_TOTAL);
}

async function readDistanceMeters(range: TimeRange, origin: string[]): Promise<number | null> {
  await ensureInitialized();
  const result = await aggregateRecord({ recordType: 'Distance', timeRangeFilter: between(range), dataOriginFilter: origin });
  return aggregateOrNull(result.dataOrigins, result.DISTANCE.inMeters);
}

// DOĞRULANMADI: Gadgetbridge küçük kalori (`Energy.calories`) yazıyor; `inKilocalories` dönüşümünün doğru
// büyüklük verdiği cihazda denenmedi.
async function readActiveKcalIn(range: TimeRange, origin: string[]): Promise<number | null> {
  await ensureInitialized();
  const result = await aggregateRecord({
    recordType: 'ActiveCaloriesBurned',
    timeRangeFilter: between(range),
    dataOriginFilter: origin,
  });
  return aggregateOrNull(result.dataOrigins, result.ACTIVE_CALORIES_TOTAL.inKilocalories);
}

/** Uyku uyanılan güne yazılır (`sleepDayOf`); önceki akşam başlayan uyku için bir gün geriden okunur. */
async function readSleep(day: LocalDay, origin: string[]) {
  const range = { startMs: localDayRangeMs(addDays(day, -1)).startMs, endMs: localDayRangeMs(day).endMs };
  const sessions = (await readAll('SleepSession', range, origin)).map(toSleepSession);
  return summarizeSleep(sleepsForDay(sessions, day));
}

async function readRecentWorkouts(day: LocalDay, origin: string[]) {
  const end = localDayRangeMs(day).endMs;
  const range = { startMs: localDayRangeMs(addDays(day, -(WORKOUT_LOOKBACK_DAYS - 1))).startMs, endMs: end };
  return recentWorkouts((await readAll('ExerciseSession', range, origin)).map(toWorkout), end, WORKOUT_LIMIT);
}

async function readLatestVo2Max(day: LocalDay, origin: string[]) {
  const range = {
    startMs: localDayRangeMs(addDays(day, -(VO2_MAX_LOOKBACK_DAYS - 1))).startMs,
    endMs: localDayRangeMs(day).endMs,
  };
  return latestVo2Max(await readAll('Vo2Max', range, origin));
}

/** Tüm sayfaları okur (yerel modülün varsayılan sayfa boyu 1000; dakikalık kayıtlarda bir gün aşar). */
async function readAll<T extends RecordType>(recordType: T, range: TimeRange, origin: string[]): Promise<RecordResult<T>[]> {
  await ensureInitialized();
  const records: RecordResult<T>[] = [];
  let pageToken: string | undefined;
  do {
    const page = await readRecords(recordType, {
      timeRangeFilter: between(range),
      dataOriginFilter: origin,
      ...(pageToken ? { pageToken } : {}),
    });
    records.push(...page.records);
    pageToken = page.pageToken;
  } while (pageToken);
  return records;
}

function between(range: TimeRange): TimeRangeFilter {
  return {
    operator: 'between',
    startTime: new Date(range.startMs).toISOString(),
    endTime: new Date(range.endMs).toISOString(),
  };
}
