import { migrate, MIGRATIONS, schemaVersion } from '../../src/data/migrations';
import { emptyDb, migratedDb, tableNames, userVersion } from '../yardimci/testVeriTabani';

// Not: 2. turda yeni migration eklenebilir; testler "en son sürüm = MIGRATIONS.length" der, sabit sayı değil.
const FIRST_ROUND_TABLES = ['custom_foods', 'log_entries', 'settings', 'weight_entries'];

describe('migrate', () => {
  test('boş veri tabanında şemayı kurar ve sürümü en sona getirir', async () => {
    const { raw, db } = emptyDb();
    expect(await schemaVersion(db)).toBe(0);
    await migrate(db);
    expect(userVersion(raw)).toBe(MIGRATIONS.length);
    expect(await schemaVersion(db)).toBe(MIGRATIONS.length);
    expect(tableNames(raw)).toEqual(expect.arrayContaining(FIRST_ROUND_TABLES));
  });

  test('ikinci koşu zararsız: veri ve sürüm değişmez', async () => {
    const { raw, db } = await migratedDb();
    raw.exec("INSERT INTO settings (key, value) VALUES ('k', 'v')");
    raw.exec(
      "INSERT INTO log_entries (day, meal, food_id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g, created_at) VALUES ('2026-11-28', 'lunch', 'x', 'X', 100, 50, 1, 1, 1, 1)",
    );
    const tablesBefore = tableNames(raw);
    await migrate(db);
    await migrate(db);
    expect(userVersion(raw)).toBe(MIGRATIONS.length);
    expect(tableNames(raw)).toEqual(tablesBefore);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM log_entries').get()).toEqual(expect.objectContaining({ n: 1 }));
    expect(raw.prepare("SELECT value FROM settings WHERE key = 'k'").get()).toEqual(expect.objectContaining({ value: 'v' }));
  });

  test('uygulamanın bilmediği yeni sürümde hata verir ve hiçbir şeye dokunmaz', async () => {
    const { raw, db } = emptyDb();
    raw.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
    await expect(migrate(db)).rejects.toThrow();
    expect(userVersion(raw)).toBe(MIGRATIONS.length + 1);
    expect(tableNames(raw)).toEqual([]);
  });

  test('migration yarıda hata verirse geri alınır: tablo yaratılmaz, sürüm artmaz', async () => {
    const { raw, db } = emptyDb();
    // İlk migration'ın SON tablosu önceden var: önceki CREATE'ler çalışır, sonra hata.
    raw.exec('CREATE TABLE custom_foods (id INTEGER PRIMARY KEY)');
    await expect(migrate(db)).rejects.toThrow();
    expect(userVersion(raw)).toBe(0);
    expect(tableNames(raw)).toEqual(['custom_foods']);
    // Geri alma sonrası açık işlem kalmamış olmalı: veri tabanı kullanılabilir.
    expect(() => raw.exec('BEGIN; COMMIT;')).not.toThrow();
  });

  test('hatalı migration düzeltilince (engel kalkınca) tekrar koşu başarılı', async () => {
    const { raw, db } = emptyDb();
    raw.exec('CREATE TABLE custom_foods (id INTEGER PRIMARY KEY)');
    await expect(migrate(db)).rejects.toThrow();
    raw.exec('DROP TABLE custom_foods');
    await migrate(db);
    expect(userVersion(raw)).toBe(MIGRATIONS.length);
  });
});

describe('şema kısıtları', () => {
  const insertEntry = (grams: number | null, meal = 'lunch') =>
    `INSERT INTO log_entries (day, meal, food_id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g, created_at)
     VALUES ('2026-11-28', '${meal}', 'x', 'X', ${grams === null ? 'NULL' : grams}, 50, 1, 1, 1, 1)`;

  test.each([[0], [-1], [null]])('gram %p kaydedilemez', async (grams) => {
    const { raw } = await migratedDb();
    expect(() => raw.exec(insertEntry(grams))).toThrow();
  });

  test('bilinmeyen öğün kaydedilemez', async () => {
    const { raw } = await migratedDb();
    expect(() => raw.exec(insertEntry(100, 'brunch'))).toThrow();
  });

  test.each([[0], [-70]])('kilo %p kaydedilemez', async (kg) => {
    const { raw } = await migratedDb();
    expect(() => raw.exec(`INSERT INTO weight_entries (day, kg, created_at) VALUES ('2026-11-28', ${kg}, 1)`)).toThrow();
  });
});
