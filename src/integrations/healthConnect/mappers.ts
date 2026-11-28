/**
 * Health Connect kayıtlarını domain tiplerine çeviren saf fonksiyonlar. react-native-health-connect'ten
 * yalnız TİP alınır (`import type`, derlemede silinir); böylece bu dosya yerel modül olmadan Node'da
 * (jest) test edilebilir.
 */
import type { RecordResult } from 'react-native-health-connect';

import {
  latestValue,
  summarizeMeasurements,
  type NumberStats,
  type SleepSession,
  type SleepStage,
  type TimedValue,
  type Workout,
} from '../../domain/health';

/**
 * `SleepStageType` sabitleri (react-native-health-connect `constants.d.ts`): UNKNOWN 0, AWAKE 1,
 * SLEEPING 2, OUT_OF_BED 3, LIGHT 4, DEEP 5, REM 6. Yataktan çıkma uyanık sayılır.
 * 7 kütüphanenin tip tanımında yok; androidx connect-client 1.1.0'da `SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED`
 * (yatakta uyanık, `javap -constants` ile okundu).
 */
const SLEEP_STAGE_BY_CODE: Readonly<Record<number, SleepStage>> = {
  0: 'unknown',
  1: 'awake',
  2: 'asleep',
  3: 'awake',
  4: 'light',
  5: 'deep',
  6: 'rem',
  7: 'awake',
};

export function sleepStageFromCode(code: number): SleepStage {
  return SLEEP_STAGE_BY_CODE[code] ?? 'unknown';
}

/**
 * Yerel modül toplama sonucunu veri yokken 0 döndürüyor (`?: 0.0`). "Veri yok" ile "0"ı ayırmanın
 * yolu katkı veren kaynak listesinin (`dataOrigins`) boş olması.
 */
// DOĞRULANMADI: Health Connect'in `dataOriginFilter` verilince veri olan günde `dataOrigins`'i dolu döndürdüğü
// cihazda denenmedi (androidx AggregationResult.dataOrigins belgesine dayanıyor).
export function aggregateOrNull(dataOrigins: readonly string[], value: number): number | null {
  return dataOrigins.length === 0 ? null : value;
}

export function toSleepSession(record: RecordResult<'SleepSession'>): SleepSession {
  return {
    startMs: Date.parse(record.startTime),
    endMs: Date.parse(record.endTime),
    stages: (record.stages ?? []).map((stage) => ({
      startMs: Date.parse(stage.startTime),
      endMs: Date.parse(stage.endTime),
      stage: sleepStageFromCode(stage.stage),
    })),
  };
}

export function heartRateStats(records: readonly RecordResult<'HeartRate'>[]): NumberStats | null {
  return summarizeMeasurements(records.flatMap((record) => record.samples.map((sample) => sample.beatsPerMinute)));
}

export function oxygenSaturationStats(records: readonly RecordResult<'OxygenSaturation'>[]): NumberStats | null {
  return summarizeMeasurements(records.map((record) => record.percentage));
}

export function hrvStats(records: readonly RecordResult<'HeartRateVariabilityRmssd'>[]): NumberStats | null {
  return summarizeMeasurements(records.map((record) => record.heartRateVariabilityMillis));
}

/**
 * Health Connect cilt sıcaklığını mutlak değil `baseline + delta` olarak tutar. Baseline yoksa mutlak
 * değer bilinemez; o kaydın okumaları atılır (uydurma değer gösterilmez).
 */
// DOĞRULANMADI: Gadgetbridge'in GT 6 için baseline'ı her kayıtta doldurduğu (rapor TemperatureSyncer.kt'ye dayanıyor).
export function skinTemperatureReadings(record: RecordResult<'SkinTemperature'>): number[] {
  const baseline = record.baseline?.inCelsius;
  if (baseline === undefined) return [];
  return record.deltas.map((delta) => baseline + delta.delta.inCelsius);
}

export function skinTemperatureStats(records: readonly RecordResult<'SkinTemperature'>[]): NumberStats | null {
  return summarizeMeasurements(records.flatMap(skinTemperatureReadings));
}

export function latestVo2Max(records: readonly RecordResult<'Vo2Max'>[]): TimedValue | null {
  return latestValue(
    records.map((record) => ({ timeMs: Date.parse(record.time), value: record.vo2MillilitersPerMinuteKilogram })),
  );
}

export function toWorkout(record: RecordResult<'ExerciseSession'>): Workout {
  return {
    startMs: Date.parse(record.startTime),
    endMs: Date.parse(record.endTime),
    exerciseType: record.exerciseType,
    title: record.title ? record.title : null,
  };
}
