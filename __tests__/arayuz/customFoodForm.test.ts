import type { NewCustomFood } from '../../src/data/customFoodRepository';
import { EMPTY_CUSTOM_FOOD_FORM, toCustomFoodForm, toNewCustomFood, type CustomFoodForm } from '../../src/ui/customFoodForm';
import { food, nutrients, portion } from '../yardimci/yemek';

/**
 * Gereksinim: kendi yemeğini ekle/düzenle formu. Besin değerleri 100 g başına ve `parseDecimal` ile okunur ("1.200"
 * orada binlik DEĞİL: 100 g'da en çok ~900 kcal olur); porsiyon gramı bütün gram kutularının kuralıyla ("1.200" →
 * 1200). Bozuk girdi kaydedilmez. Kayıtlı yemek → form → kayıt değeri değiştirmemeli.
 */
function form(overrides: Partial<CustomFoodForm> = {}): CustomFoodForm {
  return {
    ...EMPTY_CUSTOM_FOOD_FORM,
    name: 'Annemin keki',
    kcal: '390',
    protein: '6',
    carbs: '50',
    fat: '18',
    portionName: '1 dilim',
    portionGrams: '70',
    ...overrides,
  };
}

describe('toNewCustomFood', () => {
  test('geçerli form; lif boşsa undefined; ad kırpılır', () => {
    expect(toNewCustomFood(form({ name: '  Annemin keki ' }))).toEqual({
      name: 'Annemin keki',
      per100g: { kcal: 390, protein: 6, carbs: 50, fat: 18, fiber: undefined },
      portion: { name: '1 dilim', grams: 70 },
    });
  });

  test('porsiyon gramında "1.200" → 1200 (gram kutusu kuralı)', () => {
    expect((toNewCustomFood(form({ portionGrams: '1.200' })) as NewCustomFood).portion).toEqual({ name: '1 dilim', grams: 1200 });
  });

  test('besin değerinde "1.200" binlik DEĞİL → 1,2; virgül ondalık', () => {
    const result = toNewCustomFood(form({ kcal: '1.200', protein: '6,5', fiber: '2.5' })) as NewCustomFood;
    expect(result.per100g).toEqual({ kcal: 1.2, protein: 6.5, carbs: 50, fat: 18, fiber: 2.5 });
  });

  test('porsiyon ikisi de boşsa porsiyonsuz yemek', () => {
    expect((toNewCustomFood(form({ portionName: '', portionGrams: '' })) as NewCustomFood).portion).toBeNull();
  });

  test.each<[string, Partial<CustomFoodForm>]>([
    ['ad boş', { name: '  ' }],
    ['kcal boş', { kcal: '' }],
    ['protein harf', { protein: 'abc' }],
    ['yağ negatif', { fat: '-1' }],
    ['lif bozuk', { fiber: 'x' }],
    ['porsiyon adı var, gram yok', { portionGrams: '' }],
    ['porsiyon gramı var, ad yok', { portionName: '' }],
    ['porsiyon gramı 0', { portionGrams: '0' }],
    ['porsiyon gramı "1.200,5"', { portionGrams: '1.200,5' }],
  ])('%s → hata metni', (_label, overrides) => {
    expect(typeof toNewCustomFood(form(overrides))).toBe('string');
  });

  test('besin değeri 0 kabul edilir (bilmiyorsan 0)', () => {
    expect(typeof toNewCustomFood(form({ protein: '0', carbs: '0', fat: '0' }))).toBe('object');
  });
});

describe('toCustomFoodForm → toNewCustomFood gidiş-dönüş', () => {
  test('tam ve bir ondalıklı değerler değişmeden geri kaydedilir; porsiyon gramı 1200 de korunur', () => {
    const saved = food({
      id: 'c1',
      name: 'Annemin keki',
      per100g: nutrients(390, 6.5, 50, 18, 1.2),
      portions: [portion('1 kalıp', 1200)],
    });
    expect(toNewCustomFood(toCustomFoodForm(saved))).toEqual({
      name: 'Annemin keki',
      per100g: { kcal: 390, protein: 6.5, carbs: 50, fat: 18, fiber: 1.2 },
      portion: { name: '1 kalıp', grams: 1200 },
    });
  });

  test('lifi bilinmeyen ve porsiyonsuz yemek', () => {
    const saved = food({ id: 'c2', name: 'Çorba', per100g: nutrients(50, 2, 6, 2) });
    const roundTrip = toNewCustomFood(toCustomFoodForm(saved)) as NewCustomFood;
    expect(roundTrip.per100g.fiber).toBeUndefined();
    expect(roundTrip.portion).toBeNull();
  });

  // S3-07: form değerleri bir ondalığa yuvarlanarak doldurulur (toInputText) ve kayıtlı değer saklanmaz; iki ondalıklı
  // değerli yemek (form "12,34"ü kabul ediyor) düzenle → dokunmadan kaydet ile 12,3 olur. Tarif formunda (S2-06) ve
  // kalem düzenlemede (U-02) aynı sorun çözüldü; burada çözülmedi.
  test.failing('iki ondalıklı değerler düzenle → dokunmadan kaydet ile değişmez [S3-07]', () => {
    const saved = food({ id: 'c3', name: 'Granola', per100g: nutrients(412.5, 12.34, 60.25, 14.75), portions: [portion('1 kase', 45.5)] });
    expect(toNewCustomFood(toCustomFoodForm(saved))).toEqual({
      name: 'Granola',
      per100g: { kcal: 412.5, protein: 12.34, carbs: 60.25, fat: 14.75, fiber: undefined },
      portion: { name: '1 kase', grams: 45.5 },
    });
  });
});
