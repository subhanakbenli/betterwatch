import { nutrientsForGrams, sumNutrients, ZERO_NUTRIENTS } from '../../src/domain/nutrition';
import { nutrients } from '../yardimci/yemek';

// Gereksinim: kalem değeri = 100 g değeri × gram / 100; lif bilinmiyorsa "bilinmiyor" (undefined), 0 değil.
describe('nutrientsForGrams', () => {
  test('100 g değerini grama ölçekler (her makro ayrı)', () => {
    // 250 kcal, 8 P, 40 K, 5 Y, 3 lif /100 g; 150 g → ×1,5
    const result = nutrientsForGrams(nutrients(250, 8, 40, 5, 3), 150);
    expect(result.kcal).toBeCloseTo(375, 10);
    expect(result.protein).toBeCloseTo(12, 10);
    expect(result.carbs).toBeCloseTo(60, 10);
    expect(result.fat).toBeCloseTo(7.5, 10);
    expect(result.fiber).toBeCloseTo(4.5, 10);
  });

  test('100 g için değerler aynen döner, 0 g için hepsi 0', () => {
    const per100 = nutrients(123, 5, 10.3, 4.3, 6.4);
    expect(nutrientsForGrams(per100, 100)).toEqual(per100);
    expect(nutrientsForGrams(per100, 0)).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
  });

  test('ondalık gram yuvarlanmaz: 33,3 g × 300 kcal/100 g = 99,9 kcal', () => {
    expect(nutrientsForGrams(nutrients(300, 0, 0, 0), 33.3).kcal).toBeCloseTo(99.9, 10);
  });

  test('lif bilinmiyorsa sonuçta da bilinmiyor (undefined), 0 değil', () => {
    expect(nutrientsForGrams(nutrients(100, 1, 1, 1), 200).fiber).toBeUndefined();
  });

  test('lif 0 biliniyorsa 0 kalır (bilinmiyor ile karışmaz)', () => {
    expect(nutrientsForGrams(nutrients(100, 1, 1, 1, 0), 200).fiber).toBe(0);
  });
});

describe('sumNutrients', () => {
  test('toplar', () => {
    const total = sumNutrients([nutrients(100, 1, 2, 3, 1), nutrients(50.5, 0.5, 0.25, 1, 2)]);
    expect(total.kcal).toBeCloseTo(150.5, 10);
    expect(total.protein).toBeCloseTo(1.5, 10);
    expect(total.carbs).toBeCloseTo(2.25, 10);
    expect(total.fat).toBeCloseTo(4, 10);
    expect(total.fiber).toBeCloseTo(3, 10);
  });

  test('boş liste → sıfır, lif bilinmiyor', () => {
    const total = sumNutrients([]);
    expect(total).toMatchObject({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
    expect(total.fiber).toBeUndefined();
    expect(ZERO_NUTRIENTS.fiber).toBeUndefined();
  });

  test('hiçbir kalemin lifi bilinmiyorsa toplam lif bilinmiyor, 0 değil', () => {
    const total = sumNutrients([nutrients(10, 1, 1, 1), nutrients(20, 1, 1, 1), nutrients(30, 1, 1, 1)]);
    expect(total.fiber).toBeUndefined();
  });

  test('bilinmeyen lif 0 gibi toplanmaz: bilinenlerin toplamı kalır', () => {
    // Gereksinim yalnız "hiç bilinmiyorsa bilinmiyor" diyor; karışık durumda kod bilinenleri topluyor.
    const total = sumNutrients([nutrients(10, 1, 1, 1, 2), nutrients(20, 1, 1, 1), nutrients(30, 1, 1, 1, 0.5)]);
    expect(total.fiber).toBeCloseTo(2.5, 10);
  });

  test('girdileri değiştirmez', () => {
    const a = nutrients(10, 1, 1, 1, 1);
    const b = nutrients(20, 2, 2, 2, 2);
    sumNutrients([a, b]);
    expect(a).toEqual(nutrients(10, 1, 1, 1, 1));
    expect(b).toEqual(nutrients(20, 2, 2, 2, 2));
    expect(ZERO_NUTRIENTS).toEqual({ kcal: 0, protein: 0, carbs: 0, fat: 0 });
  });
});
