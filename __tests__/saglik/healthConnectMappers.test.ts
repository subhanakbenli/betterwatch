import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { RecordResult } from 'react-native-health-connect';

import {
  aggregateOrNull,
  heartRateStats,
  hrvStats,
  latestVo2Max,
  oxygenSaturationStats,
  skinTemperatureReadings,
  skinTemperatureStats,
  sleepStageFromCode,
  toSleepSession,
  toWorkout,
} from '../../src/integrations/healthConnect/mappers';

/**
 * Gereksinim: Health Connect kayıtları domain tiplerine çevrilir. Uyku evre kodları androidx
 * `SleepSessionRecord` sabitleri: 0 bilinmiyor, 1 uyanık, 2 uyku, 3 yatak dışı, 4 hafif, 5 derin, 6 REM,
 * 7 yatakta uyanık (STAGE_TYPE_AWAKE_IN_BED). Cilt sıcaklığı = baseline + delta. Toplama sonucu veri yokken
 * 0 dönüyor: "veri yok" sayılmalı, gerçek 0 adım ile karışmamalı.
 *
 * Kayıt nesneleri yalnız eşleyicinin baktığı alanlarla kuruldu (`as unknown as RecordResult<…>`).
 */
function record<T = RecordResult<'SleepSession'>>(value: object): T {
  return value as unknown as T;
}

/** Kütüphanenin tip tanımındaki `SleepStageType` bloğu → { AD: sayı }. */
function libraryStageConstants(): Record<string, number> {
  const file = join(__dirname, '../../node_modules/react-native-health-connect/lib/typescript/constants.d.ts');
  const block = /SleepStageType: \{([^}]*)\}/.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
  return Object.fromEntries([...block.matchAll(/readonly (\w+): (\d+);/g)].map((match) => [match[1], Number(match[2])]));
}

const ISO = (clock: string) => `2026-11-29T${clock}:00.000Z`;

describe('uyku evre kodları', () => {
  test('androidx sabitleri kütüphanenin tip tanımıyla uyuşuyor (0-6; 7 tip tanımında yok)', () => {
    expect(libraryStageConstants()).toEqual({ UNKNOWN: 0, AWAKE: 1, SLEEPING: 2, OUT_OF_BED: 3, LIGHT: 4, DEEP: 5, REM: 6 });
  });

  test.each([
    [0, 'unknown'],
    [1, 'awake'],
    [2, 'asleep'],
    [3, 'awake'],
    [4, 'light'],
    [5, 'deep'],
    [6, 'rem'],
  ] as const)('%p → %p', (code, stage) => {
    expect(sleepStageFromCode(code)).toBe(stage);
  });

  test.each([-1, 8, 99, 1.5])('tanımsız kod %p → bilinmiyor (uydurma evre yok)', (code) => {
    expect(sleepStageFromCode(code)).toBe('unknown');
  });

  // S2-05 (düzeldi, 3. tur; ürün kararı "evre 7 = uyanık"): androidx'te STAGE_TYPE_AWAKE_IN_BED = 7; kütüphanenin
  // tip tanımında yok. Gadgetbridge 7 yazmıyor (SleepSyncer yalnız DEEP/LIGHT/REM/AWAKE/SLEEPING).
  test('7 (yatakta uyanık) → uyanık [S2-05]', () => {
    expect(sleepStageFromCode(7)).toBe('awake');
  });
});

describe('toSleepSession', () => {
  test('zamanlar ve evreler çevrilir', () => {
    const session = toSleepSession(
      record({
        startTime: ISO('20:00'),
        endTime: ISO('23:00'),
        stages: [
          { startTime: ISO('20:00'), endTime: ISO('21:00'), stage: 5 },
          { startTime: ISO('21:00'), endTime: ISO('22:30'), stage: 4 },
          { startTime: ISO('22:30'), endTime: ISO('23:00'), stage: 1 },
        ],
      }),
    );
    expect(session).toEqual({
      startMs: Date.parse(ISO('20:00')),
      endMs: Date.parse(ISO('23:00')),
      stages: [
        { startMs: Date.parse(ISO('20:00')), endMs: Date.parse(ISO('21:00')), stage: 'deep' },
        { startMs: Date.parse(ISO('21:00')), endMs: Date.parse(ISO('22:30')), stage: 'light' },
        { startMs: Date.parse(ISO('22:30')), endMs: Date.parse(ISO('23:00')), stage: 'awake' },
      ],
    });
  });

  test('evresiz oturum (stages yok ya da boş) → boş evre listesi', () => {
    expect(toSleepSession(record({ startTime: ISO('20:00'), endTime: ISO('23:00') })).stages).toEqual([]);
    expect(toSleepSession(record({ startTime: ISO('20:00'), endTime: ISO('23:00'), stages: [] })).stages).toEqual([]);
  });
});

describe('ölçüm özetleri', () => {
  test('nabız: tüm kayıtların örnekleri birlikte; 0 bpm ölçülmedi', () => {
    const stats = heartRateStats([
      record<RecordResult<'HeartRate'>>({ samples: [{ beatsPerMinute: 60 }, { beatsPerMinute: 0 }] }),
      record<RecordResult<'HeartRate'>>({ samples: [{ beatsPerMinute: 90 }, { beatsPerMinute: 75 }] }),
    ]);
    expect(stats).toEqual({ min: 60, avg: 75, max: 90, count: 3 });
  });

  test('nabız: kayıt yok ya da örneksiz kayıt → null', () => {
    expect(heartRateStats([])).toBeNull();
    expect(heartRateStats([record<RecordResult<'HeartRate'>>({ samples: [] })])).toBeNull();
  });

  test('SpO2 ve HRV', () => {
    const spo2 = oxygenSaturationStats([{ percentage: 95 }, { percentage: 98 }] as unknown as RecordResult<'OxygenSaturation'>[]);
    expect(spo2).toEqual({ min: 95, avg: 96.5, max: 98, count: 2 });
    const hrv = hrvStats([{ heartRateVariabilityMillis: 40 }] as unknown as RecordResult<'HeartRateVariabilityRmssd'>[]);
    expect(hrv).toEqual({ min: 40, avg: 40, max: 40, count: 1 });
    expect(oxygenSaturationStats([])).toBeNull();
  });
});

describe('cilt sıcaklığı: baseline + delta', () => {
  const skin = (value: object) => value as unknown as RecordResult<'SkinTemperature'>;

  test('33,0 + [0,5, -0,3] → [33,5, 32,7]', () => {
    const readings = skinTemperatureReadings(
      skin({ baseline: { inCelsius: 33 }, deltas: [{ time: ISO('01:00'), delta: { inCelsius: 0.5 } }, { time: ISO('02:00'), delta: { inCelsius: -0.3 } }] }),
    );
    expect(readings[0]).toBeCloseTo(33.5, 9);
    expect(readings[1]).toBeCloseTo(32.7, 9);
  });

  test('baseline yoksa mutlak değer bilinemez: okumalar atılır (delta mutlak sanılmaz)', () => {
    expect(skinTemperatureReadings(skin({ deltas: [{ time: ISO('01:00'), delta: { inCelsius: 0.5 } }] }))).toEqual([]);
  });

  test('delta 0 → baseline değeri (0 "ölçülmedi" sayılmaz)', () => {
    expect(skinTemperatureReadings(skin({ baseline: { inCelsius: 34 }, deltas: [{ time: ISO('01:00'), delta: { inCelsius: 0 } }] }))).toEqual([34]);
  });

  test('istatistik baseline\'sız kaydı atlar', () => {
    const stats = skinTemperatureStats([
      skin({ baseline: { inCelsius: 33 }, deltas: [{ time: ISO('01:00'), delta: { inCelsius: 1 } }] }),
      skin({ deltas: [{ time: ISO('02:00'), delta: { inCelsius: 2 } }] }),
    ]);
    expect(stats).toEqual({ min: 34, avg: 34, max: 34, count: 1 });
    expect(skinTemperatureStats([])).toBeNull();
  });
});

describe('toplama sonucu: "veri yok" ile gerçek 0', () => {
  test('kaynak listesi boşsa (yerel modül 0 döndürse de) → null', () => {
    expect(aggregateOrNull([], 0)).toBeNull();
    expect(aggregateOrNull([], 1234)).toBeNull();
  });

  test('Gadgetbridge kaynaklı gerçek 0 adım → 0 (veri yok değil)', () => {
    expect(aggregateOrNull(['nodomain.freeyourgadget.gadgetbridge'], 0)).toBe(0);
    expect(aggregateOrNull(['nodomain.freeyourgadget.gadgetbridge'], 8432)).toBe(8432);
  });
});

describe('VO2 max ve antrenman', () => {
  test('en son VO2 max ölçümü; yoksa null', () => {
    const records = [
      { time: '2026-11-20T08:00:00.000Z', vo2MillilitersPerMinuteKilogram: 44.1 },
      { time: '2026-11-27T08:00:00.000Z', vo2MillilitersPerMinuteKilogram: 45.3 },
      { time: '2026-11-25T08:00:00.000Z', vo2MillilitersPerMinuteKilogram: 46 },
    ] as unknown as RecordResult<'Vo2Max'>[];
    expect(latestVo2Max(records)).toEqual({ timeMs: Date.parse('2026-11-27T08:00:00.000Z'), value: 45.3 });
    expect(latestVo2Max([])).toBeNull();
  });

  test('antrenman: boş başlık null olur, tür kodu korunur', () => {
    const workout = toWorkout({ startTime: ISO('06:00'), endTime: ISO('06:45'), exerciseType: 56, title: '' } as unknown as RecordResult<'ExerciseSession'>);
    expect(workout).toEqual({ startMs: Date.parse(ISO('06:00')), endMs: Date.parse(ISO('06:45')), exerciseType: 56, title: null });
    expect(toWorkout({ startTime: ISO('06:00'), endTime: ISO('06:45'), exerciseType: 56, title: 'Sabah koşusu' } as unknown as RecordResult<'ExerciseSession'>).title).toBe(
      'Sabah koşusu',
    );
  });
});
