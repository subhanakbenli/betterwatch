/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "Europe/Istanbul"}
 */
import {
  dropNestedSleeps,
  EXPORT_COPY_MIN_INTERVAL_MS,
  GADGETBRIDGE_PACKAGES,
  isPrimaryActivityRow,
  latestRestingHeartRate,
  secondsToMs,
  shouldCopyExport,
  sleepScoreForDay,
  toRestingHeartRate,
  toScoredSleep,
  toStressSample,
  unsignedByte,
  WATCH_DEVICE_TYPE_NAME,
} from '../../src/domain/gadgetbridge';

/** Gereksinim: docs/arastirma/saat-verisi.md §3.3 ve "Tuzaklar". */

function at(day: string, clock: string): number {
  return new Date(`${day}T${clock}:00+03:00`).getTime();
}

describe('sabitler (rapordan)', () => {
  test('paket adları ve cihaz türü', () => {
    expect(GADGETBRIDGE_PACKAGES).toEqual({
      stable: 'nodomain.freeyourgadget.gadgetbridge',
      nightly: 'nodomain.freeyourgadget.gadgetbridge.nightly',
      nightly_nopebble: 'nodomain.freeyourgadget.gadgetbridge.nightly_nopebble',
    });
    expect(WATCH_DEVICE_TYPE_NAME).toBe('HUAWEIWATCHGT6');
  });
});

describe('işaretli bayt nabız', () => {
  test.each([
    [72, 72],
    [127, 127],
    [-128, 128],
    [-56, 200],
    [-2, 254],
    [0, 0],
  ])('%p → %p', (stored, expected) => {
    expect(unsignedByte(stored)).toBe(expected);
  });

  test('-1 (ölçülmedi) ve null → null; 255 diye gösterilmez', () => {
    expect(unsignedByte(-1)).toBeNull();
    expect(unsignedByte(null)).toBeNull();
  });

  test('saniye → ms', () => {
    expect(secondsToMs(1_764_300_000)).toBe(1_764_300_000_000);
  });
});

describe('etkinlik satır çifti (TIMESTAMP <= OTHER_TIMESTAMP asıl satır)', () => {
  test.each([
    [100, 160, true],
    [100, 100, true],
    [160, 100, false],
    [100, null, false],
  ])('TIMESTAMP %p, OTHER %p → %p', (timestamp, other, expected) => {
    expect(isPrimaryActivityRow({ TIMESTAMP: timestamp, OTHER_TIMESTAMP: other, RESTING_HEART_RATE: 60 })).toBe(expected);
  });

  test('dinlenme nabzı: yalnız asıl satır, -1 ve 0 yok sayılır, negatif bayt çevrilir, zaman saniyeden ms', () => {
    expect(toRestingHeartRate({ TIMESTAMP: 1000, OTHER_TIMESTAMP: 1060, RESTING_HEART_RATE: 58 })).toEqual({
      timeMs: 1_000_000,
      value: 58,
    });
    expect(toRestingHeartRate({ TIMESTAMP: 1060, OTHER_TIMESTAMP: 1000, RESTING_HEART_RATE: 58 })).toBeNull();
    expect(toRestingHeartRate({ TIMESTAMP: 1000, OTHER_TIMESTAMP: 1060, RESTING_HEART_RATE: -1 })).toBeNull();
    expect(toRestingHeartRate({ TIMESTAMP: 1000, OTHER_TIMESTAMP: 1060, RESTING_HEART_RATE: 0 })).toBeNull();
    expect(toRestingHeartRate({ TIMESTAMP: 1000, OTHER_TIMESTAMP: 1060, RESTING_HEART_RATE: null })).toBeNull();
    expect(toRestingHeartRate({ TIMESTAMP: 1000, OTHER_TIMESTAMP: 1060, RESTING_HEART_RATE: -126 })?.value).toBe(130);
  });

  test('günün en son geçerli dinlenme nabzı; sondaki -1 öncekini silmez', () => {
    expect(
      latestRestingHeartRate([
        { TIMESTAMP: 100, OTHER_TIMESTAMP: 160, RESTING_HEART_RATE: 61 },
        { TIMESTAMP: 300, OTHER_TIMESTAMP: 360, RESTING_HEART_RATE: 57 },
        { TIMESTAMP: 500, OTHER_TIMESTAMP: 560, RESTING_HEART_RATE: -1 },
        { TIMESTAMP: 700, OTHER_TIMESTAMP: 400, RESTING_HEART_RATE: 99 },
      ]),
    ).toBe(57);
    expect(latestRestingHeartRate([])).toBeNull();
  });
});

describe('stres satırı (ms, 1-99)', () => {
  test('geçerli skor; başlangıç yoksa bitiş kullanılır', () => {
    expect(toStressSample({ TIMESTAMP: 2000, START_TIME: 1000, STRESS: 42 })).toEqual({ startMs: 1000, endMs: 2000, score: 42 });
    expect(toStressSample({ TIMESTAMP: 2000, START_TIME: null, STRESS: 42 })).toEqual({ startMs: 2000, endMs: 2000, score: 42 });
  });

  test.each([-1, 0, 100, 255, null])('skor %p → ölçülmedi', (stress) => {
    expect(toStressSample({ TIMESTAMP: 2000, START_TIME: 1000, STRESS: stress })).toBeNull();
  });

  test.each([1, 99])('sınır skoru %p geçerli', (stress) => {
    expect(toStressSample({ TIMESTAMP: 2000, START_TIME: 1000, STRESS: stress })?.score).toBe(stress);
  });
});

describe('uyku istatistik satırı ve skor', () => {
  test('uyanma yok ya da başlangıçtan önce → yok sayılır', () => {
    expect(toScoredSleep({ TIMESTAMP: 1000, WAKEUP_TIME: null, SLEEP_SCORE: 80 })).toBeNull();
    expect(toScoredSleep({ TIMESTAMP: 1000, WAKEUP_TIME: 1000, SLEEP_SCORE: 80 })).toBeNull();
    expect(toScoredSleep({ TIMESTAMP: 1000, WAKEUP_TIME: 500, SLEEP_SCORE: 80 })).toBeNull();
  });

  test('skor -1/0/aralık dışı → skor null ama uyku kalır', () => {
    expect(toScoredSleep({ TIMESTAMP: 1000, WAKEUP_TIME: 2000, SLEEP_SCORE: -1 })).toEqual({ startMs: 1000, endMs: 2000, score: null });
    expect(toScoredSleep({ TIMESTAMP: 1000, WAKEUP_TIME: 2000, SLEEP_SCORE: 0 })?.score).toBeNull();
    expect(toScoredSleep({ TIMESTAMP: 1000, WAKEUP_TIME: 2000, SLEEP_SCORE: 85 })?.score).toBe(85);
  });

  test('iç içe kısmi kayıtlar atılır (en uzun kalır), birebir aynılardan ilki kalır, kısmen binenler kalır', () => {
    const outer = { startMs: 0, endMs: 100 };
    const inner = { startMs: 10, endMs: 50 };
    const same = { startMs: 0, endMs: 100 };
    const partial = { startMs: 90, endMs: 150 };
    expect(dropNestedSleeps([inner, outer, same, partial])).toEqual([outer, partial]);
  });

  test('skor uyanılan günün en uzun uykusundan; önceki günün uykusu karışmaz', () => {
    const rows = [
      // 27→28 gecesi (28'ine yazılır)
      { TIMESTAMP: at('2026-11-27', '23:00'), WAKEUP_TIME: at('2026-11-28', '07:00'), SLEEP_SCORE: 60 },
      // 28→29 gecesi + içinde kısmi kayıt + gündüz şekerlemesi (hepsi 29'u)
      { TIMESTAMP: at('2026-11-28', '23:30'), WAKEUP_TIME: at('2026-11-29', '07:30'), SLEEP_SCORE: 82 },
      { TIMESTAMP: at('2026-11-29', '01:00'), WAKEUP_TIME: at('2026-11-29', '03:00'), SLEEP_SCORE: 40 },
      { TIMESTAMP: at('2026-11-29', '14:00'), WAKEUP_TIME: at('2026-11-29', '14:30'), SLEEP_SCORE: 95 },
    ];
    expect(sleepScoreForDay(rows, '2026-11-29')).toBe(82);
    expect(sleepScoreForDay(rows, '2026-11-28')).toBe(60);
    expect(sleepScoreForDay(rows, '2026-11-30')).toBeNull();
  });

  test('en uzun uykunun skoru ölçülmemişse null (kısa şekerlemenin skoru uydurulmaz)', () => {
    const rows = [
      { TIMESTAMP: at('2026-11-28', '23:30'), WAKEUP_TIME: at('2026-11-29', '07:30'), SLEEP_SCORE: -1 },
      { TIMESTAMP: at('2026-11-29', '14:00'), WAKEUP_TIME: at('2026-11-29', '14:30'), SLEEP_SCORE: 95 },
    ];
    expect(sleepScoreForDay(rows, '2026-11-29')).toBeNull();
  });
});

describe('dışa aktarım kopyası ne zaman yenilenir', () => {
  test('kopya yoksa, 15 dk geçtiyse ya da zorlanınca kopyalanır', () => {
    expect(EXPORT_COPY_MIN_INTERVAL_MS).toBe(15 * 60_000);
    expect(shouldCopyExport(null, 0, false)).toBe(true);
    expect(shouldCopyExport(0, 15 * 60_000 - 1, false)).toBe(false);
    expect(shouldCopyExport(0, 15 * 60_000, false)).toBe(true);
    expect(shouldCopyExport(0, 1, true)).toBe(true);
  });
});
