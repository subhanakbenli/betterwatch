import { indexFoods } from '../../src/domain/foodSearch';
import {
  createRuleBasedParser,
  isSuspiciousItem,
  matchedDraft,
  resolvePhrase,
  SUSPICIOUS_ITEM_GRAMS,
  SUSPICIOUS_ITEM_KCAL,
} from '../../src/domain/mealTextParser';
import { food, nutrients, portion } from '../yardimci/yemek';

const ekmek = food({ id: 'ekmek', name: 'Ekmek', per100g: nutrients(263, 9.5, 47.8, 2.8, 2.2), portions: [portion('1 dilim', 29)] });
const ayran = food({ id: 'ayran', name: 'Ayran', per100g: nutrients(38, 1.7, 2.6, 2, 0), portions: [portion('1 su bardağı (200 mL)', 200, true)] });
const yogurt = food({ id: 'yogurt', name: 'Yoğurt', per100g: nutrients(77, 4.4, 4.7, 4.6, 0) });
const fasulye = food({
  id: 'fasulye',
  name: 'Kuru fasulye',
  per100g: nutrients(123, 5, 10.3, 4.3, 6.4),
  estimated: true,
  portions: [portion('1 standart porsiyon (2 küçük kepçe)', 130), portion('1 tabak', 250, true)],
});
const index = indexFoods([ekmek, ayran, yogurt, fasulye]);
const parser = createRuleBasedParser(index);

describe('kural tabanlı ayrıştırıcı', () => {
  test('eşleşen kalemler: yemek, gram, gram-tahmini bayrağı', async () => {
    const drafts = await parser.parse('2 dilim ekmek, 1 ayran, 200 g yoğurt, 1 tabak kuru fasulye');
    expect(drafts.map((d) => d.status)).toEqual(['matched', 'matched', 'matched', 'matched']);
    const summary = drafts.map((d) => (d.status === 'matched' ? [d.food.id, d.grams, d.gramsEstimated] : null));
    expect(summary).toEqual([
      ['ekmek', 58, false],
      ['ayran', 200, true],
      ['yogurt', 200, false],
      ['fasulye', 250, true],
    ]);
  });

  test('eşleşmeyen kalem atılmaz, "bulunamadı" döner ve sıra korunur', async () => {
    const drafts = await parser.parse('ekmek, uçan daire, ayran');
    expect(drafts.map((d) => d.status)).toEqual(['matched', 'not_found', 'matched']);
    const missing = drafts[1];
    expect(missing).toMatchObject({ status: 'not_found', sourceText: 'uçan daire', query: 'ucan daire', amount: 1, unit: null });
  });

  test('adı olmayan kalem ("200 g", "tabak") bulunamadı olarak döner', async () => {
    const drafts = await parser.parse('200 g\ntabak');
    expect(drafts).toHaveLength(2);
    expect(drafts.every((d) => d.status === 'not_found')).toBe(true);
  });

  test('boş/bozuk metin çökmez', async () => {
    await expect(parser.parse('')).resolves.toEqual([]);
    await expect(parser.parse(' , ; + \n ')).resolves.toEqual([]);
    await expect(parser.parse('😀 ve ✓')).resolves.toBeDefined();
  });

  test('"on iki yumurta" 10 adet bir şey olarak eşleşmez', async () => {
    const withEgg = createRuleBasedParser(indexFoods([food({ id: 'y', name: 'Yumurta', portions: [portion('1 adet', 50)] })]));
    const [draft] = await withEgg.parse('on iki yumurta');
    expect(draft?.status === 'matched' && draft.grams === 500).toBe(false);
  });

  test('miktar 0: gram 0 (negatif değil); kaydedilemez, bkz. veri katmanı', async () => {
    const [draft] = await parser.parse('0 dilim ekmek');
    expect(draft).toMatchObject({ status: 'matched', grams: 0 });
  });
});

describe('yemek değiştirilince gram yeniden hesaplanır', () => {
  test('aynı miktar/birim yeni yemeğin porsiyonuyla', () => {
    const draft = matchedDraft('1 tabak fasulye', 1, 'plate', ekmek);
    // Ekmekte tabak porsiyonu yok → varsayılan, tahmini.
    expect(draft).toMatchObject({ status: 'matched', food: ekmek, gramsEstimated: true });
    const back = matchedDraft('1 tabak fasulye', 1, 'plate', fasulye);
    expect(back).toMatchObject({ grams: 250, gramsEstimated: true });
  });

  test('resolvePhrase kullanıcının yazdığı metni korur', () => {
    const draft = resolvePhrase({ sourceText: 'EKMEK 2 dilim', amount: 2, unit: 'slice', query: 'ekmek' }, index);
    expect(draft).toMatchObject({ status: 'matched', sourceText: 'EKMEK 2 dilim', grams: 58 });
  });
});

describe('şüpheli miktar uyarısı (ürün kararı: tek kalem 2000 g ya da 3000 kcal\'yi AŞARSA)', () => {
  test('eşikler 2000 g ve 3000 kcal', () => {
    expect(SUSPICIOUS_ITEM_GRAMS).toBe(2000);
    expect(SUSPICIOUS_ITEM_KCAL).toBe(3000);
  });

  test.each([
    [2000, 3000, false, 'iki sınır da tam'],
    [2000.1, 0, true, 'gram sınırın hemen üstü'],
    [0, 3000.1, true, 'kalori sınırın hemen üstü'],
    [1999, 2999, false, 'altında'],
    [41420, 31893, true, '1. turdaki "yoğurt 200" (200 porsiyon) hatası'],
    [200, 154, false, '200 g yoğurt'],
    [0, 0, false, 'sıfır'],
  ])('gram %p, kcal %p → %p (%s)', (grams, kcal, expected) => {
    expect(isSuspiciousItem(grams, kcal)).toBe(expected);
  });
});
