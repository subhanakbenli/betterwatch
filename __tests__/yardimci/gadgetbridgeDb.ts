import type { DatabaseSync } from 'node:sqlite';

import { emptyDb, type TestDb } from './testVeriTabani';

/**
 * Gadgetbridge'in dışa aktardığı veri tabanının (Gadgetbridge.db) test kopyası. Tablo ve sütun adları
 * docs/arastirma/saat-verisi.md §3.3'teki tablodan alındı (uygulama kodundan kopyalanmadı); greenDAO kuralı:
 * BÜYÜK_HARF_ALT_ÇİZGİ. Rapordaki tüm sütunlar konmadı, testin baktığı ve onlara komşu olanlar kondu.
 */
export const GB_SCHEMA_VERSION = 160;

export const TABLES = {
  DEVICE: `CREATE TABLE DEVICE (
    _id INTEGER PRIMARY KEY AUTOINCREMENT, NAME TEXT NOT NULL, MANUFACTURER TEXT NOT NULL,
    IDENTIFIER TEXT NOT NULL UNIQUE, TYPE_NAME TEXT, ALIAS TEXT)`,
  HUAWEI_STRESS_SAMPLE: `CREATE TABLE HUAWEI_STRESS_SAMPLE (
    TIMESTAMP INTEGER NOT NULL, DEVICE_ID INTEGER NOT NULL, USER_ID INTEGER NOT NULL,
    STRESS INTEGER, LEVEL INTEGER, START_TIME INTEGER, PRIMARY KEY (TIMESTAMP, DEVICE_ID))`,
  HUAWEI_ACTIVITY_SAMPLE: `CREATE TABLE HUAWEI_ACTIVITY_SAMPLE (
    TIMESTAMP INTEGER NOT NULL, DEVICE_ID INTEGER NOT NULL, USER_ID INTEGER NOT NULL,
    OTHER_TIMESTAMP INTEGER NOT NULL, SOURCE INTEGER NOT NULL, RAW_KIND INTEGER NOT NULL,
    RAW_INTENSITY INTEGER NOT NULL, STEPS INTEGER NOT NULL, CALORIES INTEGER NOT NULL,
    DISTANCE INTEGER NOT NULL, SPO INTEGER NOT NULL, HEART_RATE INTEGER NOT NULL,
    RESTING_HEART_RATE INTEGER NOT NULL, PRIMARY KEY (TIMESTAMP, DEVICE_ID, OTHER_TIMESTAMP, SOURCE))`,
  HUAWEI_SLEEP_STATS_SAMPLE: `CREATE TABLE HUAWEI_SLEEP_STATS_SAMPLE (
    TIMESTAMP INTEGER NOT NULL, DEVICE_ID INTEGER NOT NULL, USER_ID INTEGER NOT NULL,
    WAKEUP_TIME INTEGER, BED_TIME INTEGER, RISING_TIME INTEGER, SLEEP_SCORE INTEGER, DEEP_PART INTEGER,
    SLEEP_LATENCY INTEGER, SLEEP_EFFICIENCY INTEGER, MIN_HEART_RATE INTEGER, MAX_HEART_RATE INTEGER,
    WAKE_COUNT INTEGER, SLEEP_VERSION INTEGER, PRIMARY KEY (TIMESTAMP, DEVICE_ID))`,
  HUAWEI_SLEEP_STAGE_SAMPLE: `CREATE TABLE HUAWEI_SLEEP_STAGE_SAMPLE (
    TIMESTAMP INTEGER NOT NULL, DEVICE_ID INTEGER NOT NULL, USER_ID INTEGER NOT NULL, STAGE INTEGER,
    PRIMARY KEY (TIMESTAMP, DEVICE_ID))`,
} as const;

export type GbTable = keyof typeof TABLES;

/** Rapordaki şemayla Gadgetbridge DB'si; `omit` ile tablo eksik bırakılabilir, `sql` ile tablo elle verilebilir. */
export function gadgetbridgeDb(options: { omit?: GbTable[]; replace?: Partial<Record<GbTable, string>> } = {}): TestDb {
  const testDb = emptyDb();
  for (const [name, sql] of Object.entries(TABLES) as [GbTable, string][]) {
    if (options.omit?.includes(name)) continue;
    testDb.raw.exec(options.replace?.[name] ?? sql);
  }
  testDb.raw.exec(`PRAGMA user_version = ${GB_SCHEMA_VERSION}`);
  return testDb;
}

export function addDevice(raw: DatabaseSync, typeName: string | null, identifier: string): number {
  const result = raw
    .prepare('INSERT INTO DEVICE (NAME, MANUFACTURER, IDENTIFIER, TYPE_NAME) VALUES (?, ?, ?, ?)')
    .run('HUAWEI WATCH GT 6-ABC', 'Huawei', identifier, typeName);
  return Number(result.lastInsertRowid);
}

export function addStress(raw: DatabaseSync, deviceId: number, endMs: number, stress: number, startMs: number | null = endMs - 30 * 60_000): void {
  raw
    .prepare('INSERT INTO HUAWEI_STRESS_SAMPLE (TIMESTAMP, DEVICE_ID, USER_ID, STRESS, LEVEL, START_TIME) VALUES (?, ?, 1, ?, 1, ?)')
    .run(endMs, deviceId, stress, startMs);
}

/**
 * Etkinlik kaydı: rapora göre her kayıt bir başlangıç + bitiş satır çifti (saniye). Asıl satır
 * TIMESTAMP <= OTHER_TIMESTAMP; bitiş işaretçisi satırına ayrı bir değer verilebilir (yok sayılması gerekir).
 */
export function addActivityPair(
  raw: DatabaseSync,
  deviceId: number,
  startSec: number,
  restingHeartRate: number,
  markerRestingHeartRate: number = restingHeartRate,
): void {
  const insert = raw.prepare(
    `INSERT INTO HUAWEI_ACTIVITY_SAMPLE (TIMESTAMP, DEVICE_ID, USER_ID, OTHER_TIMESTAMP, SOURCE, RAW_KIND, RAW_INTENSITY,
       STEPS, CALORIES, DISTANCE, SPO, HEART_RATE, RESTING_HEART_RATE)
     VALUES (?, ?, 1, ?, 11, 1, -1, 120, 5000, 90, -1, -1, ?)`,
  );
  insert.run(startSec, deviceId, startSec + 60, restingHeartRate);
  insert.run(startSec + 60, deviceId, startSec, markerRestingHeartRate);
}

export function addSleepStats(raw: DatabaseSync, deviceId: number, startMs: number, wakeMs: number | null, score: number | null): void {
  raw
    .prepare('INSERT INTO HUAWEI_SLEEP_STATS_SAMPLE (TIMESTAMP, DEVICE_ID, USER_ID, WAKEUP_TIME, SLEEP_SCORE) VALUES (?, ?, 1, ?, ?)')
    .run(startMs, deviceId, wakeMs, score);
}
