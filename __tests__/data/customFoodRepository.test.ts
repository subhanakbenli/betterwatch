import { addCustomFood, CUSTOM_FOOD_ID_PREFIX, listCustomFoods } from '../../src/data/customFoodRepository';
import { addLogEntry, getLogEntry } from '../../src/data/logRepository';
import { indexFoods } from '../../src/domain/foodSearch';
import { newEntryFromFood } from '../../src/domain/logEntry';
import { createRuleBasedParser } from '../../src/domain/mealTextParser';
import { migratedDb } from '../yardimci/testVeriTabani';
import { nutrients } from '../yardimci/yemek';

describe('kullanıcının kendi yemeği', () => {
  test('eklenir ve aynı değerlerle okunur', async () => {
    const { db } = await migratedDb();
    const added = await addCustomFood(db, { name: 'Annemin keki', per100g: nutrients(390, 6, 50, 18, 1.2), portion: { name: '1 dilim', grams: 70 } });
    expect(added).toMatchObject({
      name: 'Annemin keki',
      aliases: [],
      per100g: nutrients(390, 6, 50, 18, 1.2),
      portions: [{ name: '1 dilim', grams: 70 }],
      estimated: false,
    });
    expect(added.id.startsWith(CUSTOM_FOOD_ID_PREFIX)).toBe(true);
    expect(await listCustomFoods(db)).toEqual([added]);
  });

  test('lif boşsa bilinmiyor; porsiyon yoksa boş liste', async () => {
    const { db } = await migratedDb();
    const added = await addCustomFood(db, { name: 'Protein tozu', per100g: nutrients(380, 75, 8, 5), portion: null });
    expect(added.per100g.fiber).toBeUndefined();
    expect(added.portions).toEqual([]);
  });

  test('kimlikler benzersiz ve katalog kimlikleriyle çakışmaz', async () => {
    const { db } = await migratedDb();
    const a = await addCustomFood(db, { name: 'A', per100g: nutrients(1, 0, 0, 0), portion: null });
    const b = await addCustomFood(db, { name: 'A', per100g: nutrients(1, 0, 0, 0), portion: null });
    expect(a.id).not.toBe(b.id);
    expect(a.id).toMatch(/^custom:/);
  });

  test.each([
    ['negatif kcal', nutrients(-1, 0, 0, 0), null],
    ['negatif protein', nutrients(100, -1, 0, 0), null],
    ['negatif lif', nutrients(100, 1, 1, 1, -2), null],
    ['porsiyon gramı 0', nutrients(100, 1, 1, 1), { name: '1 adet', grams: 0 }],
  ])('geçersiz değer kaydedilemez: %s', async (_label, per100g, portion) => {
    const { db } = await migratedDb();
    await expect(addCustomFood(db, { name: 'Bozuk', per100g, portion })).rejects.toThrow();
    expect(await listCustomFoods(db)).toEqual([]);
  });

  test('aranır, metinden ayrıştırılır ve günlüğe yazılır', async () => {
    const { db } = await migratedDb();
    const kek = await addCustomFood(db, { name: 'Annemin keki', per100g: nutrients(390, 6, 50, 18), portion: { name: '1 dilim', grams: 70 } });
    const parser = createRuleBasedParser(indexFoods(await listCustomFoods(db)));
    const [draft] = await parser.parse('2 dilim annemin keki');
    expect(draft).toMatchObject({ status: 'matched', grams: 140, gramsEstimated: false });
    if (draft?.status !== 'matched') throw new Error('eşleşmedi');
    const id = await addLogEntry(db, newEntryFromFood(draft.food, { day: '2026-11-28', meal: 'snack', grams: draft.grams, gramsEstimated: draft.gramsEstimated }));
    expect(await getLogEntry(db, id)).toMatchObject({ foodId: kek.id, foodName: 'Annemin keki', grams: 140 });
  });
});
