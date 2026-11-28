import {
  COOKED_WEIGHT_MAX_RATIO,
  COOKED_WEIGHT_MIN_RATIO,
  isCookedWeightImplausible,
  isRecipeEstimated,
  recipePer100g,
  recipePortionGrams,
  recipeTotals,
  recipeWeight,
  totalIngredientGrams,
  type RecipeIngredient,
} from '../../src/domain/recipe';
import { ingredientFromFood } from '../../src/ui/recipe/recipeForm';
import { catalogFood } from '../yardimci/katalog';
import { nutrients } from '../yardimci/yemek';

/**
 * Gereksinim: 100 g değerleri = malzemelerin toplam besin değeri / pişmiş toplam ağırlık × 100; pişmiş ağırlık
 * girilmezse malzeme gramları toplamı; su 0 kcal malzeme olarak ağırlığı artırır. Lif bir malzemede bile
 * bilinmiyorsa tarifin lifi bilinmiyor (0 değil). Tahmini malzeme içeren tarif tahmini.
 * Beklenen değerler katalogdaki 100 g değerlerinden ELLE hesaplandı (aşağıdaki yorumlar).
 */

// Katalog değerleri (veri/islenmis/foods.json, 100 g):
//  usda-168877 Pirinç, beyaz, uzun taneli, çiğ: 365 kcal, P 7,1, K 78,7, Y 0,7, lif 1,3
//  usda-173430 Tereyağı, tuzsuz:               717 kcal, P 0,9, K 0,1,  Y 81,1, lif 0
//  usda-174158 Su:                             0 kcal, hepsi 0, lif 0
const RICE = 'usda-168877';
const BUTTER = 'usda-173430';
const WATER = 'usda-174158';

function fromCatalog(id: string, grams: number): RecipeIngredient {
  return { ...ingredientFromFood(catalogFood(id)), grams };
}

function ingredient(grams: number, per100g = nutrients(100, 10, 10, 2, 1), estimated = false): RecipeIngredient {
  return { foodId: `t:${grams}`, foodName: 'Test', per100g, grams, estimated };
}

describe('katalog değerleri ön koşulu (elle hesabın dayandığı sayılar)', () => {
  test('pirinç, tereyağı ve su katalogdaki gibi', () => {
    expect(catalogFood(RICE).per100g).toEqual({ kcal: 365, protein: 7.1, carbs: 78.7, fat: 0.7, fiber: 1.3 });
    expect(catalogFood(BUTTER).per100g).toEqual({ kcal: 717, protein: 0.9, carbs: 0.1, fat: 81.1, fiber: 0 });
    expect(catalogFood(WATER).per100g).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
  });
});

describe('pilav: 200 g pirinç + 20 g tereyağı + 400 g su', () => {
  // Toplam: kcal 200×3,65 + 20×7,17 = 730 + 143,4 = 873,4
  //         P 14,2 + 0,18 = 14,38 · K 157,4 + 0,02 = 157,42 · Y 1,4 + 16,22 = 17,62 · lif 2,6 + 0 = 2,6
  const pilaf = () => [fromCatalog(RICE, 200), fromCatalog(BUTTER, 20), fromCatalog(WATER, 400)];

  test('toplam besin değeri', () => {
    const totals = recipeTotals(pilaf());
    expect(totals.kcal).toBeCloseTo(873.4, 9);
    expect(totals.protein).toBeCloseTo(14.38, 9);
    expect(totals.carbs).toBeCloseTo(157.42, 9);
    expect(totals.fat).toBeCloseTo(17.62, 9);
    expect(totals.fiber).toBeCloseTo(2.6, 9);
  });

  test('pişmiş 550 g → 100 g değerleri = toplam / 5,5', () => {
    // 873,4/5,5 = 158,8 · 14,38/5,5 = 2,61454… · 157,42/5,5 = 28,62181… · 17,62/5,5 = 3,20363… · 2,6/5,5 = 0,47272…
    const per100g = recipePer100g(pilaf(), 550)!;
    expect(per100g.kcal).toBeCloseTo(158.8, 9);
    expect(per100g.protein).toBeCloseTo(2.614545454545, 9);
    expect(per100g.carbs).toBeCloseTo(28.621818181818, 9);
    expect(per100g.fat).toBeCloseTo(3.203636363636, 9);
    expect(per100g.fiber).toBeCloseTo(0.472727272727, 9);
  });

  test('pişmiş ağırlık girilmezse malzeme toplamı (620 g) kullanılır; su ağırlığı artırır', () => {
    expect(totalIngredientGrams(pilaf())).toBe(620);
    expect(recipeWeight(pilaf(), null)).toBe(620);
    // 873,4 / 6,2 = 140,870967…
    expect(recipePer100g(pilaf(), null)!.kcal).toBeCloseTo(140.870967741935, 9);
  });

  test('su eklemek toplam kaloriyi değiştirmez, 100 g kalorisini düşürür', () => {
    const withoutWater = [fromCatalog(RICE, 200), fromCatalog(BUTTER, 20)];
    expect(recipeTotals(withoutWater).kcal).toBeCloseTo(recipeTotals(pilaf()).kcal, 9);
    // 873,4 / 2,2 = 397
    expect(recipePer100g(withoutWater, null)!.kcal).toBeCloseTo(397, 9);
  });

  test('porsiyon: "tarif 4 porsiyon" → 550/4 = 137,5 g; "1 porsiyon = 250 g" → 250 g', () => {
    const weight = recipeWeight(pilaf(), 550);
    expect(recipePortionGrams(weight, { servings: 4 })).toBe(137.5);
    expect(recipePortionGrams(weight, { grams: 250 })).toBe(250);
    expect(recipePortionGrams(weight, null)).toBeNull();
    // 137,5 g porsiyon = 873,4 / 4 = 218,35 kcal
    expect((recipePer100g(pilaf(), 550)!.kcal * 137.5) / 100).toBeCloseTo(218.35, 9);
  });

  test('katalogda tahmin olmayan malzemelerle tarif tahmini değil', () => {
    expect(isRecipeEstimated(pilaf())).toBe(false);
  });
});

describe('lif', () => {
  test('bir malzemenin lifi bilinmiyorsa tarifin lifi bilinmiyor (undefined, 0 değil)', () => {
    const list = [ingredient(100, nutrients(100, 1, 1, 1, 3)), ingredient(100, nutrients(50, 1, 1, 1))];
    expect(recipeTotals(list).fiber).toBeUndefined();
    expect(recipePer100g(list, null)!.fiber).toBeUndefined();
  });

  test('lifi 0 olan malzeme (su) "bilinmiyor" değildir', () => {
    const list = [ingredient(100, nutrients(100, 1, 1, 1, 3)), ingredient(100, nutrients(0, 0, 0, 0, 0))];
    // 3 g lif / 200 g × 100 = 1,5
    expect(recipePer100g(list, null)!.fiber).toBeCloseTo(1.5, 9);
  });

  test('hiçbir malzemede lif bilinmiyorsa bilinmiyor', () => {
    const list = [ingredient(100, nutrients(100, 1, 1, 1)), ingredient(50, nutrients(100, 1, 1, 1))];
    expect(recipePer100g(list, 120)!.fiber).toBeUndefined();
  });
});

describe('tahmini işareti', () => {
  test('tek bir tahmini malzeme tarifi tahmini yapar', () => {
    expect(isRecipeEstimated([ingredient(100), ingredient(50, undefined, true)])).toBe(true);
  });

  test('katalogdaki tarif tabanlı (tahmini) yemek malzeme olunca tarif tahmini', () => {
    const list = [fromCatalog('tarif-pirinc-pilavi', 300), fromCatalog(WATER, 100)];
    expect(catalogFood('tarif-pirinc-pilavi').estimated).toBe(true);
    expect(isRecipeEstimated(list)).toBe(true);
  });

  test('malzemesiz tarif tahmini değil', () => {
    expect(isRecipeEstimated([])).toBe(false);
  });
});

describe('sınırlar', () => {
  test('pişmiş ağırlık 0 ya da negatif → hesaplanamaz (null), sonsuz/negatif değer üretmez', () => {
    const list = [ingredient(100)];
    expect(recipePer100g(list, 0)).toBeNull();
    expect(recipePer100g(list, -50)).toBeNull();
  });

  test('pişmiş ağırlık NaN → hesaplanamaz', () => {
    expect(recipePer100g([ingredient(100)], Number.NaN)).toBeNull();
  });

  test('malzemesiz tarif → hesaplanamaz', () => {
    expect(recipePer100g([], null)).toBeNull();
    expect(totalIngredientGrams([])).toBe(0);
  });

  test('yalnız 0 g malzeme → ağırlık 0 → hesaplanamaz', () => {
    expect(recipePer100g([ingredient(0)], null)).toBeNull();
  });

  test('0 g malzeme diğerlerinin sonucunu değiştirmez', () => {
    const base = recipePer100g([ingredient(200, nutrients(150, 5, 20, 5))], null)!;
    const withZero = recipePer100g([ingredient(200, nutrients(150, 5, 20, 5)), ingredient(0, nutrients(900, 0, 0, 100))], null)!;
    expect(withZero).toEqual(base);
  });

  test('pişmiş ağırlık malzemelerden azsa (su buharlaştı) 100 g değeri artar', () => {
    // 1000 g × 1 kcal/g = 1000 kcal, pişmiş 500 g → 200 kcal/100 g
    expect(recipePer100g([ingredient(1000, nutrients(100, 0, 0, 0))], 500)!.kcal).toBeCloseTo(200, 9);
  });

  test('çok büyük değerler: 100 kg malzeme, 80 kg pişmiş → sonlu ve doğru', () => {
    // 100000 g × 3,65 = 365000 kcal; /800 = 456,25
    const per100g = recipePer100g([fromCatalog(RICE, 100_000)], 80_000)!;
    expect(per100g.kcal).toBeCloseTo(456.25, 6);
    expect(Number.isFinite(per100g.kcal)).toBe(true);
  });

  test('porsiyon sayısı 0 / negatif / NaN ya da porsiyon gramı 0 → porsiyon yok (null)', () => {
    expect(recipePortionGrams(500, { servings: 0 })).toBeNull();
    expect(recipePortionGrams(500, { servings: -2 })).toBeNull();
    expect(recipePortionGrams(500, { servings: Number.NaN })).toBeNull();
    expect(recipePortionGrams(500, { grams: 0 })).toBeNull();
    expect(recipePortionGrams(500, { grams: -10 })).toBeNull();
  });

  test('kesirli porsiyon: 1,5 porsiyon → 500/1,5', () => {
    expect(recipePortionGrams(500, { servings: 1.5 })).toBeCloseTo(333.333333, 5);
  });

  test('hesap girdileri değiştirmez', () => {
    const list = [fromCatalog(RICE, 200), fromCatalog(WATER, 400)];
    const copy = JSON.parse(JSON.stringify(list)) as unknown;
    recipePer100g(list, 550);
    recipeTotals(list);
    expect(JSON.parse(JSON.stringify(list))).toEqual(copy);
  });
});

describe('pişmiş ağırlık uyarısı (3. tur ürün kararı: toplamın 3 katından fazla ya da %30\'undan az → uyarı)', () => {
  // Malzeme toplamı 100 g (iki malzeme: 60 + 40) → sınırlar 30 g ve 300 g.
  const ingredients = [ingredient(60), ingredient(40)];

  test('eşikler kararla aynı: 0,3 ve 3', () => {
    expect(COOKED_WEIGHT_MIN_RATIO).toBe(0.3);
    expect(COOKED_WEIGHT_MAX_RATIO).toBe(3);
  });

  test.each<[number | null, boolean, string]>([
    [null, false, 'girilmedi'],
    [100, false, 'aynı'],
    [30, false, 'tam %30 (sınır dahil değil)'],
    [29.9, true, '%30\'un altı'],
    [300, false, 'tam 3 kat (sınır dahil değil)'],
    [300.1, true, '3 katın üstü'],
    [1.2, true, '"1.200" yerine "1,2" yazılmış'],
    [12000, true, 'fazladan sıfır'],
  ])('pişmiş %p g → uyarı %p (%s)', (cooked, warn) => {
    expect(isCookedWeightImplausible(ingredients, cooked)).toBe(warn);
  });

  test('malzeme toplamı 0 ya da malzeme yok → uyarı yok (bölme hatası yok)', () => {
    expect(isCookedWeightImplausible([], 500)).toBe(false);
    expect(isCookedWeightImplausible([ingredient(0)], 500)).toBe(false);
  });

  test('gerçekçi pişirmeler uyarı vermez: pilav 200 g pirinç + 400 g su → 550 g; kurutma 1000 g → 350 g', () => {
    expect(isCookedWeightImplausible([ingredient(200), ingredient(400)], 550)).toBe(false);
    expect(isCookedWeightImplausible([ingredient(1000)], 350)).toBe(false);
  });
});
