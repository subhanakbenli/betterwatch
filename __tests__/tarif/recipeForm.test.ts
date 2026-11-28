import type { NewRecipeFood } from '../../src/data/customFoodRepository';
import {
  EMPTY_RECIPE_FORM,
  ingredientFromFood,
  parseCookedGrams,
  parsePortion,
  toNewRecipe,
  toRecipeForm,
  validIngredients,
  type IngredientDraft,
  type RecipeForm,
} from '../../src/ui/recipe/recipeForm';
import { parseGrams } from '../../src/domain/quantity';
import { food, nutrients } from '../yardimci/yemek';

/** Gereksinim: bozuk form girdisi ("abc", boş, 0, negatif) kaydedilmez; "1,5" ondalık olarak okunur. */

const RICE = food({ id: 'r', name: 'Pirinç', per100g: nutrients(365, 7.1, 78.7, 0.7, 1.3) });
const WATER = food({ id: 'w', name: 'Su', per100g: nutrients(0, 0, 0, 0, 0) });

function draft(key: string, gramsText: string, base = RICE): IngredientDraft {
  return { key, ingredient: ingredientFromFood(base), gramsText };
}

function form(overrides: Partial<RecipeForm> = {}): RecipeForm {
  return { ...EMPTY_RECIPE_FORM, name: 'Pilav', ingredients: [draft('1', '200'), draft('2', '400', WATER)], ...overrides };
}

describe('toNewRecipe: geçerli form', () => {
  test('ad kırpılır, gramlar sayıya çevrilir, pişmiş ağırlık boşsa null, porsiyon yoksa null', () => {
    const result = toNewRecipe(form({ name: '  Pilav  ' }));
    expect(result).toEqual({
      name: 'Pilav',
      ingredients: [
        { foodId: 'r', foodName: 'Pirinç', per100g: RICE.per100g, estimated: false, grams: 200 },
        { foodId: 'w', foodName: 'Su', per100g: WATER.per100g, estimated: false, grams: 400 },
      ],
      cookedGrams: null,
      portion: null,
    });
  });

  test('virgüllü ondalık: "1,5" g, pişmiş "550,5", porsiyon "2,5"', () => {
    const result = toNewRecipe(
      form({ ingredients: [draft('1', '1,5')], cookedText: '550,5', portionMode: 'servings', portionText: '2,5' }),
    ) as NewRecipeFood;
    expect(result.ingredients[0]?.grams).toBe(1.5);
    expect(result.cookedGrams).toBe(550.5);
    expect(result.portion).toEqual({ servings: 2.5 });
  });

  test('"1 porsiyon = X g" modu', () => {
    const result = toNewRecipe(form({ portionMode: 'grams', portionText: '250' })) as NewRecipeFood;
    expect(result.portion).toEqual({ grams: 250 });
  });

  test('porsiyon "yok" iken porsiyon kutusundaki eski metin yok sayılır', () => {
    const result = toNewRecipe(form({ portionMode: 'none', portionText: 'abc' })) as NewRecipeFood;
    expect(result.portion).toBeNull();
  });

  test('tahmini yemekten gelen malzeme tahmini işaretini taşır', () => {
    const estimated = food({ id: 'e', name: 'Tahmini', estimated: true });
    const result = toNewRecipe(form({ ingredients: [draft('1', '100', estimated)] })) as NewRecipeFood;
    expect(result.ingredients[0]?.estimated).toBe(true);
  });
});

describe('toNewRecipe: bozuk girdi kaydedilmez (hata metni döner)', () => {
  test.each([
    ['ad boş', { name: '' }],
    ['ad yalnız boşluk', { name: '   ' }],
    ['malzeme yok', { ingredients: [] }],
    ['malzeme gramı boş', { ingredients: [draft('1', '')] }],
    ['malzeme gramı "abc"', { ingredients: [draft('1', 'abc')] }],
    ['malzeme gramı 0', { ingredients: [draft('1', '0')] }],
    ['malzeme gramı negatif', { ingredients: [draft('1', '-5')] }],
    ['malzeme gramı "1,5,5"', { ingredients: [draft('1', '1,5,5')] }],
    ['malzemelerden biri bozuk', { ingredients: [draft('1', '200'), draft('2', 'yarım', WATER)] }],
    ['pişmiş "abc"', { cookedText: 'abc' }],
    ['pişmiş 0', { cookedText: '0' }],
    ['pişmiş negatif', { cookedText: '-550' }],
    ['porsiyon sayısı boş', { portionMode: 'servings' as const, portionText: '' }],
    ['porsiyon sayısı 0', { portionMode: 'servings' as const, portionText: '0' }],
    ['porsiyon sayısı "abc"', { portionMode: 'servings' as const, portionText: 'abc' }],
    ['porsiyon gramı negatif', { portionMode: 'grams' as const, portionText: '-1' }],
  ])('%s', (_label, overrides: Partial<RecipeForm>) => {
    expect(typeof toNewRecipe(form(overrides))).toBe('string');
  });
});

describe('alan ayrıştırıcıları', () => {
  test('parseCookedGrams: boş → null (malzeme toplamı), geçersiz → undefined, geçerli → sayı', () => {
    expect(parseCookedGrams('')).toBeNull();
    expect(parseCookedGrams('   ')).toBeNull();
    expect(parseCookedGrams('abc')).toBeUndefined();
    expect(parseCookedGrams('0')).toBeUndefined();
    expect(parseCookedGrams('-3')).toBeUndefined();
    expect(parseCookedGrams('550')).toBe(550);
    expect(parseCookedGrams(' 1,5 ')).toBe(1.5);
  });

  test('parsePortion', () => {
    expect(parsePortion('none', '')).toBeNull();
    expect(parsePortion('servings', '4')).toEqual({ servings: 4 });
    expect(parsePortion('grams', '250')).toEqual({ grams: 250 });
    expect(parsePortion('servings', '')).toBe('invalid');
    expect(parsePortion('grams', 'abc')).toBe('invalid');
    expect(parsePortion('grams', '0')).toBe('invalid');
  });

  test('validIngredients: önizleme yalnız geçerli gramlı malzemeleri alır', () => {
    const list = validIngredients([draft('1', '200'), draft('2', ''), draft('3', 'abc'), draft('4', '0'), draft('5', '1,5')]);
    expect(list.map((item) => item.grams)).toEqual([200, 1.5]);
  });
});

describe('düzenleme formu (kayıt → form → kayıt)', () => {
  const saved: NewRecipeFood = {
    name: 'Mercimek çorbası',
    ingredients: [
      { foodId: 'r', foodName: 'Pirinç', per100g: RICE.per100g, estimated: false, grams: 200 },
      { foodId: 'w', foodName: 'Su', per100g: WATER.per100g, estimated: false, grams: 1500 },
    ],
    cookedGrams: 1200,
    portion: { servings: 4 },
  };

  test('tam sayılı tarif değişmeden geri kaydedilir', () => {
    let key = 0;
    const edited = toRecipeForm(saved, () => String(++key));
    expect(edited.portionMode).toBe('servings');
    expect(edited.ingredients.map((item) => item.key)).toEqual(['1', '2']);
    expect(toNewRecipe(edited)).toEqual(saved);
  });

  test('pişmiş ağırlığı ve porsiyonu olmayan tarif değişmeden geri kaydedilir', () => {
    const plain: NewRecipeFood = { ...saved, cookedGrams: null, portion: null };
    expect(toNewRecipe(toRecipeForm(plain, () => 'k'))).toEqual(plain);
  });

  test('"1 porsiyon = X g" modu geri yüklenir', () => {
    const byGrams: NewRecipeFood = { ...saved, portion: { grams: 300 } };
    const edited = toRecipeForm(byGrams, () => 'k');
    expect(edited.portionMode).toBe('grams');
    expect(toNewRecipe(edited)).toEqual(byGrams);
  });

  // S2-06 (düzeldi, 3. tur): kutuya önerilen değer bir ondalığa yuvarlanıyor (toInputText). Eskiden kullanıcının
  // girdiği "2,25" porsiyon / "12,34" g, düzenleme açılıp dokunmadan kaydedilince 2,3 / 12,3 oluyordu.
  test('iki ondalıklı değerler düzenle → dokunmadan kaydet ile değişmez [S2-06]', () => {
    const precise: NewRecipeFood = {
      ...saved,
      ingredients: [{ ...saved.ingredients[0]!, grams: 12.34 }],
      cookedGrams: null,
      portion: { servings: 2.25 },
    };
    expect(toNewRecipe(toRecipeForm(precise, () => 'k'))).toEqual(precise);
  });
});

describe('gram alanlarında binlik ayırıcı (3. tur ürün kararı: "1.200" → 1200, parseGrams)', () => {
  test('parseGrams: nokta + tam 3 rakam binlik; diğer yazımlar ondalık; virgül her zaman ondalık', () => {
    expect(parseGrams('1.200')).toBe(1200);
    expect(parseGrams(' 1.200 ')).toBe(1200);
    expect(parseGrams('12.000')).toBe(12000);
    expect(parseGrams('999.999')).toBe(999999);
    expect(parseGrams('1.2')).toBe(1.2);
    expect(parseGrams('1.20')).toBe(1.2);
    expect(parseGrams('1.2000')).toBe(1.2);
    expect(parseGrams('1,200')).toBe(1.2);
    expect(parseGrams('1200')).toBe(1200);
    expect(parseGrams('0.5')).toBe(0.5);
  });

  test('parseGrams: geçersiz yazımlar null (sessizce başka sayı olmaz)', () => {
    for (const text of ['', 'abc', '-1', '1.200,5', '1.2.3', '1 200', '1.000.000']) expect(parseGrams(text)).toBeNull();
  });

  test('tarif formu: malzeme, pişmiş ağırlık ve porsiyon gramında "1.200" = 1200; porsiyon SAYISINDA "1.500" = 1,5', () => {
    const result = toNewRecipe(
      form({ ingredients: [draft('1', '1.200')], cookedText: '2.500', portionMode: 'grams', portionText: '1.000' }),
    ) as NewRecipeFood;
    expect(result.ingredients[0]?.grams).toBe(1200);
    expect(result.cookedGrams).toBe(2500);
    expect(result.portion).toEqual({ grams: 1000 });
    const servings = toNewRecipe(form({ portionMode: 'servings', portionText: '1.500' })) as NewRecipeFood;
    expect(servings.portion).toEqual({ servings: 1.5 });
  });

  test('düzenlemede kutu değiştirilirse yeni değer kaydedilir (kayıtlı değer yalnız dokunulmayan alanda korunur)', () => {
    const precise: NewRecipeFood = {
      name: 'Pilav',
      ingredients: [{ foodId: 'r', foodName: 'Pirinç', per100g: RICE.per100g, estimated: false, grams: 12.34 }],
      cookedGrams: 550.55,
      portion: { servings: 2.25 },
    };
    const edited = toRecipeForm(precise, () => 'k');
    const changed: RecipeForm = {
      ...edited,
      ingredients: edited.ingredients.map((item) => ({ ...item, gramsText: '15' })),
      cookedText: '1.200',
      portionText: '3',
    };
    expect(toNewRecipe(changed)).toEqual({ ...precise, ingredients: [{ ...precise.ingredients[0]!, grams: 15 }], cookedGrams: 1200, portion: { servings: 3 } });
  });
});
