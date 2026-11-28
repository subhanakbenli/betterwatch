import {
  addCustomFood,
  addRecipeFood,
  customFoodRowId,
  deleteCustomFood,
  getCustomFoodRecord,
  getRecipe,
  listCustomFoodRecords,
  listCustomFoods,
  updateCustomFood,
  updateRecipeFood,
  type NewCustomFood,
  type NewRecipeFood,
} from '../../src/data/customFoodRepository';
import { addLogEntry, getLogEntry } from '../../src/data/logRepository';
import type { RecipeIngredient } from '../../src/domain/recipe';
import { migratedDb } from '../yardimci/testVeriTabani';
import { nutrients } from '../yardimci/yemek';

/**
 * Gereksinim: tarif kendi yemeği olarak kaydedilir; düzenlenip silinebilir; silinince malzemeleri de silinir,
 * geçmiş günlük kalemleri DEĞİŞMEZ; silinen kimlik yeniden kullanılmaz; elle girilmiş yemek ile tarif
 * birbirinin güncelleme yolundan bozulmaz.
 */

const RICE: RecipeIngredient = {
  foodId: 'usda-168877',
  foodName: 'Pirinç',
  per100g: nutrients(365, 7.1, 78.7, 0.7, 1.3),
  grams: 200,
  estimated: false,
};
const BUTTER: RecipeIngredient = {
  foodId: 'usda-173430',
  foodName: 'Tereyağı',
  per100g: nutrients(717, 0.9, 0.1, 81.1, 0),
  grams: 20,
  estimated: false,
};
const WATER: RecipeIngredient = { foodId: 'usda-174158', foodName: 'Su', per100g: nutrients(0, 0, 0, 0, 0), grams: 400, estimated: false };

const PILAF: NewRecipeFood = { name: 'Pilav', ingredients: [RICE, BUTTER, WATER], cookedGrams: 550, portion: { servings: 4 } };

const MANUAL: NewCustomFood = { name: 'Annemin köftesi', per100g: nutrients(250, 18, 5, 17, 0.5), portion: { name: '1 adet', grams: 40 } };

function rowIdOf(foodId: string): number {
  const rowId = customFoodRowId(foodId);
  if (rowId === null) throw new Error(`kendi yemeği kimliği değil: ${foodId}`);
  return rowId;
}

function ingredientCount(raw: { prepare: (sql: string) => { get: () => unknown } }): number {
  return (raw.prepare('SELECT COUNT(*) AS n FROM recipe_ingredients').get() as { n: number }).n;
}

describe('tarif ekleme', () => {
  test('100 g değerleri malzemelerden hesaplanıp yemek olarak döner (elle hesap: 873,4 kcal / 5,5)', async () => {
    const { db } = await migratedDb();
    const saved = await addRecipeFood(db, PILAF, 1000);
    expect(saved.name).toBe('Pilav');
    expect(saved.per100g.kcal).toBeCloseTo(158.8, 9);
    expect(saved.per100g.protein).toBeCloseTo(14.38 / 5.5, 9);
    expect(saved.per100g.carbs).toBeCloseTo(157.42 / 5.5, 9);
    expect(saved.per100g.fat).toBeCloseTo(17.62 / 5.5, 9);
    expect(saved.per100g.fiber).toBeCloseTo(2.6 / 5.5, 9);
    expect(saved.estimated).toBe(false);
    // 4 porsiyon → 550/4 = 137,5 g
    expect(saved.portions).toEqual([{ name: '1 porsiyon', grams: 137.5 }]);
    expect(saved.id).toMatch(/^custom:\d+$/);
  });

  test('pişmiş ağırlık yoksa malzeme toplamı (620 g); "1 porsiyon = 250 g"', async () => {
    const { db } = await migratedDb();
    const saved = await addRecipeFood(db, { ...PILAF, cookedGrams: null, portion: { grams: 250 } });
    expect(saved.per100g.kcal).toBeCloseTo(873.4 / 6.2, 9);
    expect(saved.portions).toEqual([{ name: '1 porsiyon', grams: 250 }]);
  });

  test('porsiyonsuz tarifin porsiyon listesi boş', async () => {
    const { db } = await migratedDb();
    const saved = await addRecipeFood(db, { ...PILAF, portion: null });
    expect(saved.portions).toEqual([]);
  });

  test('lifi bilinmeyen malzeme → tarifin lifi undefined (0 değil); tahmini malzeme → tarif tahmini', async () => {
    const { db } = await migratedDb();
    const unknownFiber: RecipeIngredient = { ...BUTTER, per100g: nutrients(717, 0.9, 0.1, 81.1), estimated: true };
    const saved = await addRecipeFood(db, { ...PILAF, ingredients: [RICE, unknownFiber] });
    expect(saved.per100g.fiber).toBeUndefined();
    expect(saved.estimated).toBe(true);
    const listed = (await listCustomFoods(db))[0]!;
    expect(listed.per100g.fiber).toBeUndefined();
    expect(listed.estimated).toBe(true);
  });

  test('getRecipe girilenleri (malzemeler sırasıyla, lif bilinmezliği, pişmiş ağırlık, porsiyon) geri verir', async () => {
    const { db } = await migratedDb();
    const unknownFiber: RecipeIngredient = { ...WATER, per100g: nutrients(0, 0, 0, 0) };
    const input: NewRecipeFood = { ...PILAF, ingredients: [RICE, BUTTER, unknownFiber] };
    const saved = await addRecipeFood(db, input);
    expect(await getRecipe(db, rowIdOf(saved.id))).toEqual(input);
  });

  test('kayıt türü "recipe"; kendi yemekleri listesinde tarif ve elle girilen birlikte', async () => {
    const { db } = await migratedDb();
    await addCustomFood(db, MANUAL);
    await addRecipeFood(db, PILAF);
    const records = await listCustomFoodRecords(db);
    expect(records.map((record) => [record.food.name, record.kind])).toEqual([
      ['Annemin köftesi', 'manual'],
      ['Pilav', 'recipe'],
    ]);
  });

  test('geçersiz tarif yazılmaz: malzemesiz, pişmiş 0, pişmiş negatif → hata ve hiçbir satır kalmaz', async () => {
    const { raw, db } = await migratedDb();
    await expect(addRecipeFood(db, { ...PILAF, ingredients: [] })).rejects.toThrow();
    await expect(addRecipeFood(db, { ...PILAF, cookedGrams: 0 })).rejects.toThrow();
    await expect(addRecipeFood(db, { ...PILAF, cookedGrams: -10 })).rejects.toThrow();
    expect(await listCustomFoods(db)).toEqual([]);
    expect(ingredientCount(raw)).toBe(0);
  });

  test('0 g malzeme veri tabanına yazılmaz; yarım tarif de kalmaz (işlem geri alınır)', async () => {
    const { raw, db } = await migratedDb();
    await expect(addRecipeFood(db, { ...PILAF, ingredients: [RICE, { ...WATER, grams: 0 }] })).rejects.toThrow();
    expect(await listCustomFoods(db)).toEqual([]);
    expect(ingredientCount(raw)).toBe(0);
    // Veri tabanı sonraki işler için kullanılabilir durumda (açık işlem kalmamış).
    await addRecipeFood(db, PILAF);
    expect(await listCustomFoods(db)).toHaveLength(1);
  });

  test('aynı yemek iki kez malzeme olabilir', async () => {
    const { db } = await migratedDb();
    const saved = await addRecipeFood(db, { ...PILAF, ingredients: [RICE, { ...RICE, grams: 100 }], cookedGrams: null });
    // 300 g pirinç / 300 g → 365 kcal/100 g
    expect(saved.per100g.kcal).toBeCloseTo(365, 9);
    expect((await getRecipe(db, rowIdOf(saved.id)))?.ingredients.map((item) => item.grams)).toEqual([200, 100]);
  });
});

describe('tarif düzenleme', () => {
  test('malzemeler ve 100 g değerleri yenisiyle değişir; eski malzeme satırları kalmaz', async () => {
    const { raw, db } = await migratedDb();
    const saved = await addRecipeFood(db, PILAF);
    const rowId = rowIdOf(saved.id);
    const edited: NewRecipeFood = { name: 'Sade pilav', ingredients: [RICE, WATER], cookedGrams: null, portion: { grams: 200 } };
    await updateRecipeFood(db, rowId, edited);
    expect(await getRecipe(db, rowId)).toEqual(edited);
    expect(ingredientCount(raw)).toBe(2);
    const record = await getCustomFoodRecord(db, rowId);
    // 730 kcal / 600 g × 100 = 121,666…
    expect(record?.food.per100g.kcal).toBeCloseTo(730 / 6, 9);
    expect(record?.food.name).toBe('Sade pilav');
    expect(record?.food.portions).toEqual([{ name: '1 porsiyon', grams: 200 }]);
    // Kimlik değişmez: günlük kalemleri ve listeler aynı kaydı göstermeye devam eder.
    expect(record?.food.id).toBe(saved.id);
  });

  test('porsiyon sayısı → porsiyon gramına geçiş ve porsiyonu kaldırma', async () => {
    const { db } = await migratedDb();
    const rowId = rowIdOf((await addRecipeFood(db, PILAF)).id);
    await updateRecipeFood(db, rowId, { ...PILAF, portion: { grams: 300 } });
    expect((await getRecipe(db, rowId))?.portion).toEqual({ grams: 300 });
    await updateRecipeFood(db, rowId, { ...PILAF, portion: null });
    expect((await getRecipe(db, rowId))?.portion).toBeNull();
    expect((await getCustomFoodRecord(db, rowId))?.food.portions).toEqual([]);
  });

  test('pişmiş ağırlık değişince "N porsiyon"un gramı yeniden hesaplanır', async () => {
    const { db } = await migratedDb();
    const rowId = rowIdOf((await addRecipeFood(db, PILAF)).id);
    await updateRecipeFood(db, rowId, { ...PILAF, cookedGrams: 600 });
    expect((await getCustomFoodRecord(db, rowId))?.food.portions).toEqual([{ name: '1 porsiyon', grams: 150 }]);
  });

  test('geçersiz düzenleme (malzemesiz) eski tarifi bozmaz', async () => {
    const { db } = await migratedDb();
    const rowId = rowIdOf((await addRecipeFood(db, PILAF)).id);
    await expect(updateRecipeFood(db, rowId, { ...PILAF, ingredients: [] })).rejects.toThrow();
    expect(await getRecipe(db, rowId)).toEqual(PILAF);
  });

  test('yarıda hata veren düzenleme (0 g malzeme) geri alınır: eski malzemeler ve değerler durur', async () => {
    const { db } = await migratedDb();
    const rowId = rowIdOf((await addRecipeFood(db, PILAF)).id);
    const before = await getCustomFoodRecord(db, rowId);
    await expect(updateRecipeFood(db, rowId, { ...PILAF, name: 'Bozuk', ingredients: [RICE, { ...WATER, grams: 0 }] })).rejects.toThrow();
    expect(await getRecipe(db, rowId)).toEqual(PILAF);
    expect(await getCustomFoodRecord(db, rowId)).toEqual(before);
  });

  test('olmayan tarifi düzenlemek hata verir', async () => {
    const { db } = await migratedDb();
    await expect(updateRecipeFood(db, 999, PILAF)).rejects.toThrow();
  });
});

describe('elle girilen yemek ile tarif birbirini bozmaz', () => {
  test('updateRecipeFood elle girilmiş yemeğe uygulanamaz; yemek ve malzeme tablosu değişmez', async () => {
    const { raw, db } = await migratedDb();
    const manual = await addCustomFood(db, MANUAL);
    const rowId = rowIdOf(manual.id);
    await expect(updateRecipeFood(db, rowId, PILAF)).rejects.toThrow();
    expect((await getCustomFoodRecord(db, rowId))?.food).toEqual(manual);
    expect((await getCustomFoodRecord(db, rowId))?.kind).toBe('manual');
    expect(ingredientCount(raw)).toBe(0);
    expect(await getRecipe(db, rowId)).toBeNull();
  });

  test('updateCustomFood tarife uygulanmaz: tarifin değerleri ve malzemeleri değişmez', async () => {
    const { db } = await migratedDb();
    const recipe = await addRecipeFood(db, PILAF);
    const rowId = rowIdOf(recipe.id);
    await updateCustomFood(db, rowId, MANUAL);
    expect((await getCustomFoodRecord(db, rowId))?.food).toEqual(recipe);
    expect(await getRecipe(db, rowId)).toEqual(PILAF);
  });

  test('elle girilen yemeğin güncellenmesi yan kayıttaki tarife dokunmaz', async () => {
    const { db } = await migratedDb();
    const recipe = await addRecipeFood(db, PILAF);
    const manual = await addCustomFood(db, MANUAL);
    await updateCustomFood(db, rowIdOf(manual.id), { ...MANUAL, name: 'Köfte', per100g: nutrients(200, 20, 0, 13) });
    expect((await getCustomFoodRecord(db, rowIdOf(manual.id)))?.food.name).toBe('Köfte');
    expect((await getCustomFoodRecord(db, rowIdOf(recipe.id)))?.food).toEqual(recipe);
  });

  test('elle girilen yemek tahmini sayılmaz ve getRecipe onu tarif diye döndürmez', async () => {
    const { db } = await migratedDb();
    const manual = await addCustomFood(db, MANUAL);
    expect(manual.estimated).toBe(false);
    expect(await getRecipe(db, rowIdOf(manual.id))).toBeNull();
  });
});

describe('tarif silme', () => {
  test('malzemeleriyle silinir; başka tarifin malzemelerine dokunulmaz', async () => {
    const { raw, db } = await migratedDb();
    const first = await addRecipeFood(db, PILAF);
    const second = await addRecipeFood(db, { ...PILAF, name: 'İkinci', ingredients: [RICE, WATER] });
    expect(ingredientCount(raw)).toBe(5);
    await deleteCustomFood(db, rowIdOf(first.id));
    expect(await getCustomFoodRecord(db, rowIdOf(first.id))).toBeNull();
    expect(await getRecipe(db, rowIdOf(first.id))).toBeNull();
    expect(ingredientCount(raw)).toBe(2);
    expect((await getRecipe(db, rowIdOf(second.id)))?.ingredients).toHaveLength(2);
  });

  test('geçmiş günlük kalemi tarif silinince ve düzenlenince değişmez', async () => {
    const { db } = await migratedDb();
    const recipe = await addRecipeFood(db, PILAF);
    const entryId = await addLogEntry(
      db,
      {
        day: '2026-11-27',
        meal: 'lunch',
        foodId: recipe.id,
        foodName: recipe.name,
        per100g: recipe.per100g,
        grams: 250,
        foodEstimated: recipe.estimated,
        gramsEstimated: false,
      },
      5000,
    );
    const before = await getLogEntry(db, entryId);
    await updateRecipeFood(db, rowIdOf(recipe.id), { name: 'Değişti', ingredients: [BUTTER], cookedGrams: null, portion: null });
    expect(await getLogEntry(db, entryId)).toEqual(before);
    await deleteCustomFood(db, rowIdOf(recipe.id));
    const after = await getLogEntry(db, entryId);
    expect(after).toEqual(before);
    expect(after?.foodName).toBe('Pilav');
    expect(after?.per100g.kcal).toBeCloseTo(158.8, 9);
  });

  test('silinen kimlik yeniden kullanılmaz (en son eklenen silinse bile)', async () => {
    const { db } = await migratedDb();
    const first = await addRecipeFood(db, PILAF);
    const second = await addRecipeFood(db, PILAF);
    await deleteCustomFood(db, rowIdOf(second.id));
    const third = await addCustomFood(db, MANUAL);
    const fourth = await addRecipeFood(db, PILAF);
    const ids = [first, second, third, fourth].map((item) => rowIdOf(item.id));
    expect(new Set(ids).size).toBe(4);
    expect(ids[2]).toBeGreaterThan(ids[1]!);
    expect(ids[3]).toBeGreaterThan(ids[2]!);
  });

  test('olmayan kaydı silmek zararsız', async () => {
    const { db } = await migratedDb();
    await addRecipeFood(db, PILAF);
    await expect(deleteCustomFood(db, 999)).resolves.toBeUndefined();
    expect(await listCustomFoods(db)).toHaveLength(1);
  });
});

describe('customFoodRowId', () => {
  test.each([
    ['custom:12', 12],
    ['custom:0', null],
    ['custom:-1', null],
    ['custom:1.5', null],
    ['custom:', null],
    ['custom:abc', null],
    ['usda-168877', null],
    ['CUSTOM:1', null],
  ])('%p → %p', (input, expected) => {
    expect(customFoodRowId(input)).toBe(expected);
  });
});
