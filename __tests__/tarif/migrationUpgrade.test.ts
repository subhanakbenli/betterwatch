import {
  addRecipeFood,
  getCustomFoodRecord,
  getRecipe,
  listCustomFoodRecords,
  listCustomFoods,
  updateCustomFood,
} from '../../src/data/customFoodRepository';
import { migrate, MIGRATIONS } from '../../src/data/migrations';
import { listWatchfaces } from '../../src/data/watchfaceRepository';
import { emptyDb, tableNames, userVersion, type TestDb } from '../yardimci/testVeriTabani';
import { nutrients } from '../yardimci/yemek';

/**
 * Gereksinim: 1. sürümdeki veriyle dolu bir DB 2. ve 3. sürüme yükseltilince eski kayıtlar korunur; ikinci koşu
 * zararsızdır. 1. sürüm şeması burada ELLE kuruldu (1. turda yayına çıkan şema; uygulamanın MIGRATIONS[0]'ı
 * kullanılmadı), böylece sonradan 1. migration değiştirilirse de bu test eski cihazdaki gerçek durumu sınar.
 */
const V1_SCHEMA = `
  CREATE TABLE log_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    meal TEXT NOT NULL CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack')),
    food_id TEXT NOT NULL,
    food_name TEXT NOT NULL,
    grams REAL NOT NULL CHECK (grams > 0),
    kcal_100g REAL NOT NULL,
    protein_100g REAL NOT NULL,
    carbs_100g REAL NOT NULL,
    fat_100g REAL NOT NULL,
    fiber_100g REAL,
    food_estimated INTEGER NOT NULL DEFAULT 0 CHECK (food_estimated IN (0, 1)),
    grams_estimated INTEGER NOT NULL DEFAULT 0 CHECK (grams_estimated IN (0, 1)),
    created_at INTEGER NOT NULL
  );
  CREATE INDEX idx_log_entries_day ON log_entries (day);
  CREATE INDEX idx_log_entries_created_at ON log_entries (created_at);
  CREATE TABLE weight_entries (day TEXT PRIMARY KEY, kg REAL NOT NULL CHECK (kg > 0), created_at INTEGER NOT NULL);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE custom_foods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    kcal_100g REAL NOT NULL CHECK (kcal_100g >= 0),
    protein_100g REAL NOT NULL CHECK (protein_100g >= 0),
    carbs_100g REAL NOT NULL CHECK (carbs_100g >= 0),
    fat_100g REAL NOT NULL CHECK (fat_100g >= 0),
    fiber_100g REAL CHECK (fiber_100g >= 0),
    portion_name TEXT,
    portion_grams REAL CHECK (portion_grams > 0),
    created_at INTEGER NOT NULL
  );
  PRAGMA user_version = 1;
`;

function v1WithData(): TestDb {
  const testDb = emptyDb();
  testDb.raw.exec(V1_SCHEMA);
  testDb.raw.exec(`
    INSERT INTO custom_foods (name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, portion_name, portion_grams, created_at)
      VALUES ('Annemin köftesi', 250, 18, 5, 17, NULL, '1 adet', 40, 100),
             ('Ev yoğurdu', 61, 3.5, 4.7, 3.3, 0, NULL, NULL, 200),
             ('Silinecek', 10, 1, 1, 1, NULL, NULL, NULL, 300);
    DELETE FROM custom_foods WHERE name = 'Silinecek';
    INSERT INTO log_entries (day, meal, food_id, food_name, grams, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, food_estimated, grams_estimated, created_at)
      VALUES ('2026-11-20', 'lunch', 'custom:1', 'Annemin köftesi', 120, 250, 18, 5, 17, NULL, 0, 1, 1000),
             ('2026-11-21', 'breakfast', 'usda-168877', 'Pirinç', 80, 365, 7.1, 78.7, 0.7, 1.3, 0, 0, 2000);
    INSERT INTO weight_entries (day, kg, created_at) VALUES ('2026-11-20', 79.5, 1000);
    INSERT INTO settings (key, value) VALUES ('profile', '{"x":1}');
  `);
  return testDb;
}

function dump(testDb: TestDb, sql: string): unknown[] {
  return testDb.raw.prepare(sql).all().map((row) => ({ ...(row as object) }));
}

describe('1. sürümden yükseltme', () => {
  test('ön koşul: bu dosyadaki 1. sürüm, uygulamanın bildiği 3 migration\'dan ilki', () => {
    expect(MIGRATIONS).toHaveLength(3);
  });

  test('veri dolu 1. sürüm DB son sürüme çıkar; eski satırlar birebir korunur', async () => {
    const testDb = v1WithData();
    const logBefore = dump(testDb, 'SELECT * FROM log_entries ORDER BY id');
    const weightBefore = dump(testDb, 'SELECT * FROM weight_entries');
    const settingsBefore = dump(testDb, 'SELECT * FROM settings');
    const foodsBefore = dump(
      testDb,
      'SELECT id, name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, portion_name, portion_grams, created_at FROM custom_foods ORDER BY id',
    );

    await migrate(testDb.db);

    expect(userVersion(testDb.raw)).toBe(MIGRATIONS.length);
    expect(tableNames(testDb.raw)).toEqual(
      expect.arrayContaining(['custom_foods', 'log_entries', 'recipe_ingredients', 'settings', 'watchfaces', 'weight_entries']),
    );
    expect(dump(testDb, 'SELECT * FROM log_entries ORDER BY id')).toEqual(logBefore);
    expect(dump(testDb, 'SELECT * FROM weight_entries')).toEqual(weightBefore);
    expect(dump(testDb, 'SELECT * FROM settings')).toEqual(settingsBefore);
    expect(
      dump(
        testDb,
        'SELECT id, name, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, portion_name, portion_grams, created_at FROM custom_foods ORDER BY id',
      ),
    ).toEqual(foodsBefore);
  });

  test('eski kendi yemekleri "elle girilen", tahmini değil; yeni sütunlar boş', async () => {
    const testDb = v1WithData();
    await migrate(testDb.db);
    expect(dump(testDb, 'SELECT kind, estimated, cooked_grams, servings, updated_at FROM custom_foods ORDER BY id')).toEqual([
      { kind: 'manual', estimated: 0, cooked_grams: null, servings: null, updated_at: null },
      { kind: 'manual', estimated: 0, cooked_grams: null, servings: null, updated_at: null },
    ]);
    const records = await listCustomFoodRecords(testDb.db);
    expect(records.map((record) => [record.rowId, record.kind, record.food.name, record.food.estimated])).toEqual([
      [1, 'manual', 'Annemin köftesi', false],
      [2, 'manual', 'Ev yoğurdu', false],
    ]);
    expect(records[0]?.food.per100g).toEqual({ kcal: 250, protein: 18, carbs: 5, fat: 17, fiber: undefined });
    expect(records[0]?.food.portions).toEqual([{ name: '1 adet', grams: 40 }]);
    expect(records[1]?.food.per100g.fiber).toBe(0);
    expect(await getRecipe(testDb.db, 1)).toBeNull();
    expect(await listWatchfaces(testDb.db)).toEqual([]);
  });

  test('yükseltmeden sonra eski yemek güncellenebilir, tarif eklenebilir; 1. sürümde silinmiş kimlik yeniden verilmez', async () => {
    const testDb = v1WithData();
    await migrate(testDb.db);
    await updateCustomFood(testDb.db, 1, { name: 'Köfte', per100g: nutrients(240, 18, 5, 16), portion: null });
    expect((await getCustomFoodRecord(testDb.db, 1))?.food.name).toBe('Köfte');
    const recipe = await addRecipeFood(testDb.db, {
      name: 'Tarif',
      ingredients: [{ foodId: 'x', foodName: 'X', per100g: nutrients(100, 1, 1, 1), grams: 100, estimated: false }],
      cookedGrams: null,
      portion: null,
    });
    // 1. sürümde 3 numara verilip silinmişti; AUTOINCREMENT onu yeniden vermemeli.
    expect(recipe.id).toBe('custom:4');
  });

  test('ikinci ve üçüncü koşu zararsız: sürüm, tablolar ve veri aynı kalır', async () => {
    const testDb = v1WithData();
    await migrate(testDb.db);
    await addRecipeFood(testDb.db, {
      name: 'Tarif',
      ingredients: [{ foodId: 'x', foodName: 'X', per100g: nutrients(100, 1, 1, 1), grams: 100, estimated: false }],
      cookedGrams: 80,
      portion: { servings: 2 },
    });
    const snapshot = {
      tables: tableNames(testDb.raw),
      foods: dump(testDb, 'SELECT * FROM custom_foods ORDER BY id'),
      ingredients: dump(testDb, 'SELECT * FROM recipe_ingredients ORDER BY id'),
      log: dump(testDb, 'SELECT * FROM log_entries ORDER BY id'),
    };
    await migrate(testDb.db);
    await migrate(testDb.db);
    expect(userVersion(testDb.raw)).toBe(MIGRATIONS.length);
    expect({
      tables: tableNames(testDb.raw),
      foods: dump(testDb, 'SELECT * FROM custom_foods ORDER BY id'),
      ingredients: dump(testDb, 'SELECT * FROM recipe_ingredients ORDER BY id'),
      log: dump(testDb, 'SELECT * FROM log_entries ORDER BY id'),
    }).toEqual(snapshot);
  });

  test('2. sürümde (tarifli) DB 3. sürüme çıkınca tarif ve malzemeleri korunur', async () => {
    const testDb = v1WithData();
    // Uygulamanın 2. migration'ını tek başına uygula: cihazda 2. sürümle kalmış bir DB.
    testDb.raw.exec(`BEGIN; ${MIGRATIONS[1]} PRAGMA user_version = 2; COMMIT;`);
    const recipe = await addRecipeFood(testDb.db, {
      name: 'Pilav',
      ingredients: [
        { foodId: 'r', foodName: 'Pirinç', per100g: nutrients(365, 7.1, 78.7, 0.7, 1.3), grams: 200, estimated: false },
        { foodId: 'w', foodName: 'Su', per100g: nutrients(0, 0, 0, 0, 0), grams: 400, estimated: false },
      ],
      cookedGrams: 550,
      portion: { grams: 250 },
    });
    expect(userVersion(testDb.raw)).toBe(2);
    const before = await getRecipe(testDb.db, Number(recipe.id.slice('custom:'.length)));
    await migrate(testDb.db);
    expect(userVersion(testDb.raw)).toBe(3);
    expect(await getRecipe(testDb.db, Number(recipe.id.slice('custom:'.length)))).toEqual(before);
    expect(await listCustomFoods(testDb.db)).toHaveLength(3);
  });

  test('2. migration CHECK kısıtları: geçersiz tür / tahmini / pişmiş ağırlık yazılamaz', async () => {
    const testDb = v1WithData();
    await migrate(testDb.db);
    expect(() => testDb.raw.exec("UPDATE custom_foods SET kind = 'baska' WHERE id = 1")).toThrow();
    expect(() => testDb.raw.exec('UPDATE custom_foods SET estimated = 2 WHERE id = 1')).toThrow();
    expect(() => testDb.raw.exec('UPDATE custom_foods SET cooked_grams = 0 WHERE id = 1')).toThrow();
    expect(() => testDb.raw.exec('UPDATE custom_foods SET servings = -1 WHERE id = 1')).toThrow();
  });
});
