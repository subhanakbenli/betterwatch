import {
  entryNutrients,
  groupByMeal,
  isEntryEstimated,
  newEntryFromFood,
  remainingKcal,
  totalNutrients,
} from '../../src/domain/logEntry';
import { formatKcal } from '../../src/domain/numberFormat';
import { food, nutrients } from '../yardimci/yemek';

const entry = (kcal: number, grams: number, fiber?: number) => ({ per100g: nutrients(kcal, 10, 20, 5, fiber), grams });

describe('kalem, öğün ve gün toplamları', () => {
  test('kalem besin değeri = 100 g değeri × gram / 100', () => {
    // 140 kcal/100 g, 8,2 P, 15,5 K, 0,6 Y; 180 g → ×1,8
    const result = entryNutrients({ per100g: nutrients(140, 8.2, 15.5, 0.6, 10.5), grams: 180 });
    expect(result.kcal).toBeCloseTo(252, 10);
    expect(result.protein).toBeCloseTo(14.76, 10);
    expect(result.carbs).toBeCloseTo(27.9, 10);
    expect(result.fat).toBeCloseTo(1.08, 10);
    expect(result.fiber).toBeCloseTo(18.9, 10);
  });

  test('gün toplamı kalemlerin toplamıdır', () => {
    // 263×0,5 + 77×2 + 38×2 = 131,5 + 154 + 76 = 361,5
    const total = totalNutrients([entry(263, 50), entry(77, 200), entry(38, 200)]);
    expect(total.kcal).toBeCloseTo(361.5, 10);
  });

  test('yuvarlama hesapta yapılmaz: 3 × 33,3 g (100 kcal/100 g) = 99,9 kcal, 99 değil', () => {
    const total = totalNutrients([entry(100, 33.3), entry(100, 33.3), entry(100, 33.3)]);
    expect(total.kcal).toBeCloseTo(99.9, 10);
  });

  test('birikimli yuvarlama hatası yok: her biri 100,4 kcal olan 3 kalem toplamı 301 gösterilir (300 değil)', () => {
    // 251 kcal/100 g × 40 g = 100,4 kcal. Kalem başına yuvarlansaydı 3 × 100 = 300 olurdu.
    const total = totalNutrients([entry(251, 40), entry(251, 40), entry(251, 40)]);
    expect(total.kcal).toBeCloseTo(301.2, 10);
    expect(formatKcal(total.kcal)).toBe('301');
  });

  test('boş gün toplamı 0, lif bilinmiyor', () => {
    const total = totalNutrients([]);
    expect(total.kcal).toBe(0);
    expect(total.fiber).toBeUndefined();
  });

  test('lifi bilinmeyen kalemlerden oluşan gün: lif bilinmiyor', () => {
    expect(totalNutrients([entry(100, 100), entry(200, 50)]).fiber).toBeUndefined();
  });

  test('öğün gruplama: dört öğün de her zaman var, sıra korunur', () => {
    const entries = [
      { id: 1, meal: 'lunch' as const },
      { id: 2, meal: 'breakfast' as const },
      { id: 3, meal: 'lunch' as const },
    ];
    const groups = groupByMeal(entries);
    expect(Object.keys(groups).sort()).toEqual(['breakfast', 'dinner', 'lunch', 'snack']);
    expect(groups.lunch.map((e) => e.id)).toEqual([1, 3]);
    expect(groups.breakfast.map((e) => e.id)).toEqual([2]);
    expect(groups.dinner).toEqual([]);
    expect(groups.snack).toEqual([]);
  });

  test('öğün toplamları gün toplamına eşit', () => {
    const entries = [
      { meal: 'breakfast' as const, ...entry(263, 50) },
      { meal: 'lunch' as const, ...entry(123, 250) },
      { meal: 'lunch' as const, ...entry(169, 50) },
      { meal: 'snack' as const, ...entry(52, 182) },
    ];
    const groups = groupByMeal(entries);
    const sumOfMeals = Object.values(groups).reduce((sum, items) => sum + totalNutrients(items).kcal, 0);
    // 131,5 + 307,5 + 84,5 + 94,64 = 618,14
    expect(totalNutrients(entries).kcal).toBeCloseTo(618.14, 10);
    expect(sumOfMeals).toBeCloseTo(618.14, 10);
    expect(totalNutrients(groups.lunch).kcal).toBeCloseTo(392, 10);
  });
});

describe('hedefe göre kalan', () => {
  test('kalan = hedef − alınan', () => {
    expect(remainingKcal(2000, 1234.5)).toBeCloseTo(765.5, 10);
  });
  test('hedef aşılınca negatif', () => {
    expect(remainingKcal(1800, 2000.4)).toBeCloseTo(-200.4, 10);
  });
  test('tam hedefte 0', () => {
    expect(remainingKcal(1500, 1500)).toBe(0);
  });
});

describe('newEntryFromFood ve tahmini işareti', () => {
  const kuruFasulye = food({ id: 'tarif-x', name: 'Kuru fasulye', per100g: nutrients(123, 5, 10.3, 4.3, 6.4), estimated: true });

  test('yemeğin o anki besin değerleri, adı, kimliği ve bayraklar kaleme geçer', () => {
    const created = newEntryFromFood(kuruFasulye, { day: '2026-11-28', meal: 'lunch', grams: 250, gramsEstimated: true });
    expect(created).toEqual({
      day: '2026-11-28',
      meal: 'lunch',
      foodId: 'tarif-x',
      foodName: 'Kuru fasulye',
      per100g: nutrients(123, 5, 10.3, 4.3, 6.4),
      grams: 250,
      foodEstimated: true,
      gramsEstimated: true,
    });
  });

  test('yemek ya da gram tahminse kalem tahmini; ikisi de değilse değil', () => {
    expect(isEntryEstimated({ foodEstimated: true, gramsEstimated: false })).toBe(true);
    expect(isEntryEstimated({ foodEstimated: false, gramsEstimated: true })).toBe(true);
    expect(isEntryEstimated({ foodEstimated: true, gramsEstimated: true })).toBe(true);
    expect(isEntryEstimated({ foodEstimated: false, gramsEstimated: false })).toBe(false);
  });
});
