/**
 * @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 * @jest-environment-options {"tz": "Europe/Istanbul"}
 */
import { readGadgetbridgeDay, watchDeviceIds } from '../../src/integrations/gadgetbridge/queries';
import {
  addActivityPair,
  addDevice,
  addSleepStats,
  addStress,
  GB_SCHEMA_VERSION,
  gadgetbridgeDb,
} from '../yardimci/gadgetbridgeDb';
import { emptyDb } from '../yardimci/testVeriTabani';

/**
 * Gereksinim (saat-verisi.md §3.3, "Tuzaklar"): yalnız GT 6 cihazının satırları; etkinlik tablosunda zaman SANİYE,
 * diğer Huawei tablolarında MS; -1 = ölçülmedi; nabız işaretli bayt (& 255); etkinlik satır çiftinden yalnız
 * TIMESTAMP <= OTHER_TIMESTAMP; stres 1-99; eksik tablo/sütun çökertmez ("veri yok").
 */

const DAY = '2026-11-28';
const GT6 = 'HUAWEIWATCHGT6';

/** İstanbul yerel saati → epoch ms (UTC+3). */
function ms(day: string, clock: string): number {
  return new Date(`${day}T${clock}+03:00`).getTime();
}

function sec(day: string, clock: string): number {
  return Math.floor(ms(day, clock) / 1000);
}

describe('normal gün', () => {
  test('stres, dinlenme nabzı ve uyku skoru doğru birimlerle okunur', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addStress(raw, watch, ms(DAY, '09:00:00'), 20);
    addStress(raw, watch, ms(DAY, '13:00:00'), 45);
    addStress(raw, watch, ms(DAY, '18:30:00'), 70);
    addActivityPair(raw, watch, sec(DAY, '07:00:00'), 62);
    addActivityPair(raw, watch, sec(DAY, '20:00:00'), 58);
    addSleepStats(raw, watch, ms('2026-11-27', '23:40:00'), ms(DAY, '07:10:00'), 81);

    const result = await readGadgetbridgeDay(db, DAY);
    expect(result.schemaVersion).toBe(GB_SCHEMA_VERSION);
    expect(result.watchFound).toBe(true);
    expect(result.day.stress?.stats).toEqual({ min: 20, avg: 45, max: 70, count: 3 });
    expect(result.day.stress?.level).toBe('mild');
    expect(result.day.stress?.latest).toEqual({ startMs: ms(DAY, '18:00:00'), endMs: ms(DAY, '18:30:00'), score: 70 });
    expect(result.day.restingHeartRate).toBe(58);
    expect(result.day.sleepScore).toBe(81);
  });
});

describe('veri olmayan gün', () => {
  test('saat var ama o gün kayıt yok → hepsi null (0 değil)', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addStress(raw, watch, ms('2026-11-25', '12:00:00'), 50);
    addActivityPair(raw, watch, sec('2026-11-25', '12:00:00'), 60);
    addSleepStats(raw, watch, ms('2026-11-24', '23:00:00'), ms('2026-11-25', '07:00:00'), 80);
    const result = await readGadgetbridgeDay(db, DAY);
    expect(result.watchFound).toBe(true);
    expect(result.day).toEqual({ stress: null, restingHeartRate: null, sleepScore: null });
  });
});

describe('cihaz süzgeci', () => {
  test('başka cihazın (GT 5, bant) verisi karışmaz', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    const other = addDevice(raw, 'HUAWEIWATCHGT5', 'AA:BB:CC:00:00:02');
    const band = addDevice(raw, 'HUAWEIBAND10', 'AA:BB:CC:00:00:03');
    addStress(raw, watch, ms(DAY, '10:00:00'), 30);
    addStress(raw, other, ms(DAY, '11:00:00'), 99);
    addStress(raw, band, ms(DAY, '12:00:00'), 99);
    addActivityPair(raw, watch, sec(DAY, '08:00:00'), 60);
    addActivityPair(raw, other, sec(DAY, '21:00:00'), 90);
    addSleepStats(raw, watch, ms('2026-11-27', '23:00:00'), ms(DAY, '06:00:00'), 70);
    addSleepStats(raw, other, ms('2026-11-27', '22:00:00'), ms(DAY, '09:00:00'), 99);

    const result = await readGadgetbridgeDay(db, DAY);
    expect(result.day.stress?.stats).toEqual({ min: 30, avg: 30, max: 30, count: 1 });
    expect(result.day.restingHeartRate).toBe(60);
    expect(result.day.sleepScore).toBe(70);
  });

  test('yalnız başka cihaz varsa: saat bulunamadı, değer gösterilmez', async () => {
    const { raw, db } = gadgetbridgeDb();
    const other = addDevice(raw, 'HUAWEIWATCHGT5', 'AA:BB:CC:00:00:02');
    addStress(raw, other, ms(DAY, '11:00:00'), 50);
    const result = await readGadgetbridgeDay(db, DAY);
    expect(result.watchFound).toBe(false);
    expect(result.day).toEqual({ stress: null, restingHeartRate: null, sleepScore: null });
  });

  test('birden çok GT 6 kaydı (silmeden yeniden ekleme) → hepsinin verisi alınır', async () => {
    const { raw, db } = gadgetbridgeDb();
    const first = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addDevice(raw, 'HUAWEIWATCHGT5', 'AA:BB:CC:00:00:02');
    const second = addDevice(raw, GT6, 'AA:BB:CC:00:00:09');
    expect(await watchDeviceIds(db)).toEqual([first, second]);
    addStress(raw, first, ms(DAY, '08:00:00'), 10);
    addStress(raw, second, ms(DAY, '20:00:00'), 50);
    addActivityPair(raw, first, sec(DAY, '06:00:00'), 64);
    addActivityPair(raw, second, sec(DAY, '19:00:00'), 59);
    const result = await readGadgetbridgeDay(db, DAY);
    expect(result.day.stress?.stats.count).toBe(2);
    expect(result.day.stress?.latest.score).toBe(50);
    expect(result.day.restingHeartRate).toBe(59);
  });
});

describe('-1 (ölçülmedi) ve işaretli bayt', () => {
  test('-1 stres ve -1 dinlenme nabzı yok sayılır; o günün tek değeri -1 ise "veri yok"', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addStress(raw, watch, ms(DAY, '10:00:00'), -1);
    addStress(raw, watch, ms(DAY, '11:00:00'), 0);
    addActivityPair(raw, watch, sec(DAY, '10:00:00'), -1);
    addSleepStats(raw, watch, ms('2026-11-27', '23:00:00'), ms(DAY, '07:00:00'), -1);
    const result = await readGadgetbridgeDay(db, DAY);
    expect(result.day).toEqual({ stress: null, restingHeartRate: null, sleepScore: null });
  });

  test('günün son satırı -1 ise önceki geçerli dinlenme nabzı gösterilir (255 değil)', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addActivityPair(raw, watch, sec(DAY, '08:00:00'), 57);
    addActivityPair(raw, watch, sec(DAY, '22:00:00'), -1);
    expect((await readGadgetbridgeDay(db, DAY)).day.restingHeartRate).toBe(57);
  });

  test('negatif bayt olarak saklanan nabız & 255 ile çevrilir (-126 → 130)', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addActivityPair(raw, watch, sec(DAY, '08:00:00'), -126);
    expect((await readGadgetbridgeDay(db, DAY)).day.restingHeartRate).toBe(130);
  });

  test('satır çiftinin bitiş işaretçisindeki değer kullanılmaz', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    // Asıl satır 07:00'de 60; bitiş işaretçisi (07:01, TIMESTAMP > OTHER) 99 diyor ve daha geç.
    addActivityPair(raw, watch, sec(DAY, '07:00:00'), 60, 99);
    expect((await readGadgetbridgeDay(db, DAY)).day.restingHeartRate).toBe(60);
  });

  test('stres 100 ve üstü (aralık dışı) yok sayılır', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addStress(raw, watch, ms(DAY, '10:00:00'), 100);
    addStress(raw, watch, ms(DAY, '11:00:00'), 40);
    expect((await readGadgetbridgeDay(db, DAY)).day.stress?.stats).toEqual({ min: 40, avg: 40, max: 40, count: 1 });
  });
});

describe('gün sınırı (yerel gece yarısı)', () => {
  test('stres (ms): 00:00:00.000 dahil, 23:59:59.999 dahil, ertesi 00:00 hariç, önceki 23:59:59.999 hariç', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addStress(raw, watch, ms(DAY, '00:00:00.000'), 11);
    addStress(raw, watch, ms(DAY, '23:59:59.999'), 22);
    addStress(raw, watch, ms('2026-11-29', '00:00:00.000'), 99);
    addStress(raw, watch, ms('2026-11-27', '23:59:59.999'), 98);
    const stress = (await readGadgetbridgeDay(db, DAY)).day.stress;
    expect(stress?.stats).toEqual({ min: 11, avg: 16.5, max: 22, count: 2 });
  });

  test('etkinlik (saniye): 00:00:00 dahil, 23:59:00 dahil, ertesi 00:00:00 hariç', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addActivityPair(raw, watch, sec('2026-11-29', '00:00:00'), 99);
    addActivityPair(raw, watch, sec(DAY, '00:00:00'), 50);
    expect((await readGadgetbridgeDay(db, DAY)).day.restingHeartRate).toBe(50);
    addActivityPair(raw, watch, sec(DAY, '23:58:00'), 55);
    expect((await readGadgetbridgeDay(db, DAY)).day.restingHeartRate).toBe(55);
    expect((await readGadgetbridgeDay(db, '2026-11-29')).day.restingHeartRate).toBe(99);
  });

  test('etkinlik zamanı saniye olarak yorumlanır: aynı sayı ms sanılırsa 1970\'e düşerdi', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addActivityPair(raw, watch, sec(DAY, '12:00:00'), 66);
    expect((await readGadgetbridgeDay(db, DAY)).day.restingHeartRate).toBe(66);
    expect((await readGadgetbridgeDay(db, '1970-01-21')).day.restingHeartRate).toBeNull();
  });

  test('uyku skoru uyanılan güne: 28→29 gecesi 29\'unda, 28\'inde değil', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addSleepStats(raw, watch, ms(DAY, '23:50:00'), ms('2026-11-29', '07:20:00'), 77);
    expect((await readGadgetbridgeDay(db, DAY)).day.sleepScore).toBeNull();
    expect((await readGadgetbridgeDay(db, '2026-11-29')).day.sleepScore).toBe(77);
  });

  test('gündüz şekerlemesi gece uykusunun skorunu ezmez (en uzun uyku)', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addSleepStats(raw, watch, ms('2026-11-27', '23:00:00'), ms(DAY, '07:00:00'), 70);
    addSleepStats(raw, watch, ms(DAY, '14:00:00'), ms(DAY, '14:40:00'), 95);
    expect((await readGadgetbridgeDay(db, DAY)).day.sleepScore).toBe(70);
  });

  test('uyanma zamanı yok (yarım kayıt) → skor gösterilmez', async () => {
    const { raw, db } = gadgetbridgeDb();
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addSleepStats(raw, watch, ms('2026-11-27', '23:00:00'), null, 70);
    expect((await readGadgetbridgeDay(db, DAY)).day.sleepScore).toBeNull();
  });
});

describe('eksik tablo / sütun (şema sürümler arası büyüyor) çökertmez', () => {
  test('boş veri tabanı → saat bulunamadı, sürüm 0', async () => {
    const { db } = emptyDb();
    const result = await readGadgetbridgeDay(db, DAY);
    expect(result).toEqual({ schemaVersion: 0, watchFound: false, day: { stress: null, restingHeartRate: null, sleepScore: null } });
  });

  test('stres tablosu yok → yalnız stres "veri yok", diğerleri okunur', async () => {
    const { raw, db } = gadgetbridgeDb({ omit: ['HUAWEI_STRESS_SAMPLE'] });
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addActivityPair(raw, watch, sec(DAY, '08:00:00'), 61);
    addSleepStats(raw, watch, ms('2026-11-27', '23:00:00'), ms(DAY, '07:00:00'), 75);
    expect((await readGadgetbridgeDay(db, DAY)).day).toEqual({ stress: null, restingHeartRate: 61, sleepScore: 75 });
  });

  test('etkinlik ve uyku tabloları yok → yalnız stres okunur', async () => {
    const { raw, db } = gadgetbridgeDb({ omit: ['HUAWEI_ACTIVITY_SAMPLE', 'HUAWEI_SLEEP_STATS_SAMPLE'] });
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addStress(raw, watch, ms(DAY, '10:00:00'), 33);
    const day = (await readGadgetbridgeDay(db, DAY)).day;
    expect(day.stress?.stats.avg).toBe(33);
    expect(day.restingHeartRate).toBeNull();
    expect(day.sleepScore).toBeNull();
  });

  test('DEVICE tablosu yok → saat bulunamadı, çökme yok', async () => {
    const { db } = gadgetbridgeDb({ omit: ['DEVICE'] });
    expect((await readGadgetbridgeDay(db, DAY)).watchFound).toBe(false);
  });

  test('DEVICE tablosunda TYPE_NAME sütunu yok (eski şema) → saat bulunamadı', async () => {
    const { raw, db } = gadgetbridgeDb({
      replace: { DEVICE: 'CREATE TABLE DEVICE (_id INTEGER PRIMARY KEY AUTOINCREMENT, NAME TEXT, MANUFACTURER TEXT, IDENTIFIER TEXT)' },
    });
    raw.exec("INSERT INTO DEVICE (NAME, MANUFACTURER, IDENTIFIER) VALUES ('GT 6', 'Huawei', 'X')");
    expect((await readGadgetbridgeDay(db, DAY)).watchFound).toBe(false);
  });

  test('uyku tablosunda SLEEP_SCORE yok → skor "veri yok", diğerleri okunur', async () => {
    const { raw, db } = gadgetbridgeDb({
      replace: {
        HUAWEI_SLEEP_STATS_SAMPLE:
          'CREATE TABLE HUAWEI_SLEEP_STATS_SAMPLE (TIMESTAMP INTEGER, DEVICE_ID INTEGER, USER_ID INTEGER, WAKEUP_TIME INTEGER)',
      },
    });
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    raw.exec(`INSERT INTO HUAWEI_SLEEP_STATS_SAMPLE VALUES (${ms('2026-11-27', '23:00:00')}, ${watch}, 1, ${ms(DAY, '07:00:00')})`);
    addStress(raw, watch, ms(DAY, '10:00:00'), 33);
    const day = (await readGadgetbridgeDay(db, DAY)).day;
    expect(day.sleepScore).toBeNull();
    expect(day.stress?.stats.avg).toBe(33);
  });

  test('etkinlik tablosunda RESTING_HEART_RATE yok → dinlenme nabzı "veri yok"', async () => {
    const { raw, db } = gadgetbridgeDb({
      replace: {
        HUAWEI_ACTIVITY_SAMPLE:
          'CREATE TABLE HUAWEI_ACTIVITY_SAMPLE (TIMESTAMP INTEGER, DEVICE_ID INTEGER, USER_ID INTEGER, OTHER_TIMESTAMP INTEGER, STEPS INTEGER, HEART_RATE INTEGER)',
      },
    });
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    raw.exec(`INSERT INTO HUAWEI_ACTIVITY_SAMPLE VALUES (${sec(DAY, '08:00:00')}, ${watch}, 1, ${sec(DAY, '08:01:00')}, 100, 70)`);
    expect((await readGadgetbridgeDay(db, DAY)).day.restingHeartRate).toBeNull();
  });

  test('stres tablosunda START_TIME yok (eski şema) → çökmez', async () => {
    const { raw, db } = gadgetbridgeDb({
      replace: {
        HUAWEI_STRESS_SAMPLE: 'CREATE TABLE HUAWEI_STRESS_SAMPLE (TIMESTAMP INTEGER, DEVICE_ID INTEGER, USER_ID INTEGER, STRESS INTEGER, LEVEL INTEGER)',
      },
    });
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    raw.exec(`INSERT INTO HUAWEI_STRESS_SAMPLE VALUES (${ms(DAY, '10:00:00')}, ${watch}, 1, 40, 2)`);
    await expect(readGadgetbridgeDay(db, DAY)).resolves.toEqual(expect.objectContaining({ watchFound: true }));
  });

  test('ileride eklenen tablo/sütunlar (ör. HUAWEI_ALTITUDE_SAMPLE, yeni sütun) okumayı bozmaz', async () => {
    const { raw, db } = gadgetbridgeDb();
    raw.exec('CREATE TABLE HUAWEI_ALTITUDE_SAMPLE (TIMESTAMP INTEGER, DEVICE_ID INTEGER, ALTITUDE REAL)');
    raw.exec('ALTER TABLE HUAWEI_STRESS_SAMPLE ADD COLUMN NEW_FIELD INTEGER');
    raw.exec('PRAGMA user_version = 163');
    const watch = addDevice(raw, GT6, 'AA:BB:CC:00:00:01');
    addStress(raw, watch, ms(DAY, '10:00:00'), 25);
    const result = await readGadgetbridgeDay(db, DAY);
    expect(result.schemaVersion).toBe(163);
    expect(result.day.stress?.stats.avg).toBe(25);
  });
});
