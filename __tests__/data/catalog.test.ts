import { getCatalogIndex, parseCatalog, toFood } from '../../src/data/catalog';
import { rawFoods } from '../yardimci/katalog';

const record = (overrides: Record<string, unknown> = {}) => ({
  id: 'usda-1',
  name: 'Ekmek',
  nameEn: 'Bread',
  aliases: ['ekmek', '', 7],
  per100g: { kcal: 263, protein: 9.5, carbs: 47.8, fat: 2.8, fiber: 2.2 },
  source: { db: 'usda-sr-legacy', id: '1' },
  portions: [{ name: '1 dilim', grams: 29, src: 'usda' }],
  ...overrides,
});

describe('toFood / parseCatalog (sentetik kayıtlar)', () => {
  test('geçerli kayıt dönüştürülür', () => {
    expect(toFood(record())).toEqual({
      id: 'usda-1',
      name: 'Ekmek',
      nameEn: 'Bread',
      aliases: ['ekmek'],
      per100g: { kcal: 263, protein: 9.5, carbs: 47.8, fat: 2.8, fiber: 2.2 },
      portions: [{ name: '1 dilim', grams: 29, estimated: false }],
      source: { name: 'usda-sr-legacy', id: '1' },
      estimated: false,
    });
  });

  test('lif null → bilinmiyor (undefined), 0 değil', () => {
    expect(toFood(record({ per100g: { kcal: 100, protein: 1, carbs: 1, fat: 1, fiber: null } }))?.per100g.fiber).toBeUndefined();
  });

  test('"varsayim" kaynaklı porsiyon tahmini; tarif (estimate) kaydı tahmini', () => {
    const food = toFood(record({ portions: [{ name: '1 tabak', grams: 250, src: 'varsayim' }], estimate: { type: 'recipe' } }));
    expect(food?.portions).toEqual([{ name: '1 tabak', grams: 250, estimated: true }]);
    expect(food?.estimated).toBe(true);
  });

  test('geçersiz porsiyonlar atılır, kayıt kalır', () => {
    const food = toFood(
      record({
        portions: [
          { name: '1 dilim', grams: 0 },
          { name: '1 dilim', grams: -3 },
          { name: '', grams: 30 },
          { grams: 30 },
          { name: '1 adet', grams: '30' },
          null,
          { name: '1 adet', grams: 30 },
        ],
      }),
    );
    expect(food?.portions).toEqual([{ name: '1 adet', grams: 30, estimated: false }]);
  });

  test.each([
    ['id yok', { id: undefined }],
    ['boş ad', { name: '   ' }],
    ['besin yok', { per100g: undefined }],
    ['protein null', { per100g: { kcal: 0, protein: null, carbs: 0, fat: 0 } }],
    ['negatif yağ', { per100g: { kcal: 100, protein: 1, carbs: 1, fat: -1 } }],
    ['kcal metin', { per100g: { kcal: '100', protein: 1, carbs: 1, fat: 1 } }],
    ['kcal NaN', { per100g: { kcal: Number.NaN, protein: 1, carbs: 1, fat: 1 } }],
  ])('bozuk kayıt atlanır: %s', (_label, overrides) => {
    expect(toFood(record(overrides))).toBeNull();
  });

  test('parseCatalog: {meta, foods} ve düz dizi; bozuk kök çökertmez', () => {
    expect(parseCatalog({ meta: {}, foods: [record(), record({ name: '' })] })).toMatchObject({ rejected: 1 });
    expect(parseCatalog([record()]).foods).toHaveLength(1);
    for (const bad of [null, undefined, 42, 'x', {}, { foods: 'x' }]) {
      expect(parseCatalog(bad)).toEqual({ foods: [], rejected: 0 });
    }
  });
});

describe('gerçek katalog dosyası (veri/islenmis/foods.json)', () => {
  // V-03 kararı (3. tur veri düzeltmesi): bls-N630000 tabloda kaldı, kaynaktaki protein "TR" (eser) 0 okunuyor.
  // Önceki beklenti: 1 kayıt atlanır (bls-N630000). Artık atlanan yok.
  test('yüklenir; 6.534 kaydın hiçbiri atlanmaz (V-03 kararı: bls-N630000 protein "TR" → 0)', () => {
    const parsed = parseCatalog({ foods: rawFoods });
    expect(rawFoods.length).toBe(6534);
    expect(parsed.rejected).toBe(0);
    const loadedIds = new Set(parsed.foods.map((f) => f.id));
    expect(rawFoods.filter((f) => !loadedIds.has(f.id)).map((f) => f.id)).toEqual([]);
    expect(loadedIds.has('bls-N630000')).toBe(true);
  });

  test('getCatalogIndex tüm geçerli kayıtları dizinler ve tekrar çağrıda aynı dizini döndürür', () => {
    const index = getCatalogIndex();
    expect(index).toHaveLength(6534); // V-03 kararı: önceden 6.533
    expect(getCatalogIndex()).toBe(index);
    expect(index.every((item) => item.names.length >= 1)).toBe(true);
  });

  test('yüklemede porsiyon kaybolmaz (dosyadaki tüm porsiyonlar geçerli)', () => {
    const loaded = new Map(getCatalogIndex().map((item) => [item.food.id, item.food]));
    for (const raw of rawFoods) {
      const food = loaded.get(raw.id);
      if (food) expect(food.portions).toHaveLength(raw.portions?.length ?? 0);
    }
  });

  test('tarif tabanlı 52 kayıt "tahmini"; varsayım porsiyonları tahmini', () => {
    const foods = getCatalogIndex().map((item) => item.food);
    const recipes = foods.filter((f) => f.id.startsWith('tarif-'));
    expect(recipes).toHaveLength(52);
    expect(recipes.every((f) => f.estimated)).toBe(true);
    const rawEstimatedPortions = rawFoods.flatMap((f) => f.portions ?? []).filter((p) => p.src?.startsWith('varsayim')).length;
    const loadedEstimatedPortions = foods.flatMap((f) => f.portions).filter((p) => p.estimated).length;
    expect(loadedEstimatedPortions).toBe(rawEstimatedPortions);
  });

  test('besin değerleri dosyadakiyle birebir (kcal, makro, lif null → undefined)', () => {
    const loaded = new Map(getCatalogIndex().map((item) => [item.food.id, item.food]));
    for (const raw of rawFoods) {
      const food = loaded.get(raw.id);
      if (!food) continue;
      expect(food.per100g.kcal).toBe(raw.per100g.kcal);
      expect(food.per100g.protein).toBe(raw.per100g.protein);
      expect(food.per100g.fat).toBe(raw.per100g.fat);
      expect(food.per100g.carbs).toBe(raw.per100g.carbs);
      expect(food.per100g.fiber).toBe(raw.per100g.fiber ?? undefined);
    }
  });
});
