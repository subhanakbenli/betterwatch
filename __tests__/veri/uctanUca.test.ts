import { createRuleBasedParser, matchedDraft, type DraftItem } from '../../src/domain/mealTextParser';
import { nutrientsForGrams } from '../../src/domain/nutrition';
import { catalogIndex } from '../yardimci/katalog';

/**
 * Uçtan uca (domain düzeyi, gerçek katalog): metin → kalemler → gram → kalori.
 * Beklenen aralıklar katalog değerlerinden ve gerçek ölçülerden elle hesaplandı (yorumlarda).
 */
const parser = () => createRuleBasedParser(catalogIndex());
type Matched = Extract<DraftItem, { status: 'matched' }>;
const kcalOf = (d: Matched) => nutrientsForGrams(d.food.per100g, d.grams).kcal;
function matched(draft: DraftItem | undefined): Matched {
  if (!draft || draft.status !== 'matched') throw new Error(`eşleşmedi: ${JSON.stringify(draft)}`);
  return draft;
}
const inRange = (value: number, [min, max]: [number, number]) => value >= min && value <= max;

describe('"1 tabak kuru fasulye, yarım porsiyon pilav, 1 ayran, 2 dilim ekmek, 200 g yoğurt"', () => {
  let drafts: DraftItem[];
  beforeAll(async () => {
    drafts = await parser().parse('1 tabak kuru fasulye, yarım porsiyon pilav, 1 ayran, 2 dilim ekmek, 200 g yoğurt');
  });

  test('beş kalem, hepsi eşleşti', () => {
    expect(drafts.map((d) => d.status)).toEqual(['matched', 'matched', 'matched', 'matched', 'matched']);
  });

  test('kuru fasulye: pişmiş yemek, 1 tabak 200-350 g, tahmini (tabak gramı varsayım), ~246-430 kcal', () => {
    // Katalog: tarif-kuru-fasulye 123 kcal/100 g, "1 tabak" 250 g (varsayım) → 307,5 kcal
    const d = matched(drafts[0]);
    expect(d.food.name).toMatch(/kuru fasulye/i);
    expect(d.food.per100g.kcal).toBeLessThan(200); // çiğ kuru fasulye (~340) değil
    expect(inRange(d.grams, [200, 350])).toBe(true);
    expect(d.gramsEstimated || d.food.estimated).toBe(true);
    expect(inRange(kcalOf(d), [246, 430])).toBe(true);
  });

  test('yarım porsiyon pilav: 40-110 g, ~50-190 kcal', () => {
    // Katalog: tarif-pirinc-pilavi 169 kcal/100 g, standart porsiyon 100 g (TÜBER) → yarım = 50 g → 84,5 kcal
    const d = matched(drafts[1]);
    expect(d.food.name).toMatch(/pilav/i);
    expect(inRange(d.grams, [40, 110])).toBe(true);
    expect(inRange(kcalOf(d), [50, 190])).toBe(true);
  });

  test('1 ayran: 150-350 g, ~55-140 kcal', () => {
    // Katalog: ayran 38-39 kcal/100 g; bir bardak 200 mL (varsayım) ile 350 mL (TÜBER büyük bardak) arası → 76-137
    const d = matched(drafts[2]);
    expect(d.food.name).toMatch(/ayran/i);
    expect(inRange(d.grams, [150, 350])).toBe(true);
    expect(inRange(kcalOf(d), [55, 140])).toBe(true);
  });

  test('2 dilim ekmek: 40-80 g, ~100-220 kcal', () => {
    // Katalog: beyaz ekmek 263 kcal/100 g; ince dilim 25 g (TÜBER) / dilim 29 g (USDA) → 50-58 g → 131,5-152,5
    const d = matched(drafts[3]);
    expect(d.food.name).toMatch(/ekmek/i);
    expect(inRange(d.grams, [40, 80])).toBe(true);
    expect(inRange(kcalOf(d), [100, 220])).toBe(true);
  });

  test('200 g yoğurt: tam 200 g, tahmini değil, ~110-170 kcal', () => {
    // Katalog: sade tam yağlı yoğurt 77 kcal/100 g → 154 kcal
    const d = matched(drafts[4]);
    expect(d.food.name).toMatch(/yoğurt/i);
    expect(d.grams).toBe(200);
    expect(d.gramsEstimated).toBe(false);
    expect(inRange(kcalOf(d), [110, 170])).toBe(true);
  });

  test('toplam akla yatkın: 600-1100 kcal (elle: 307,5 + 84,5 + 76 + 131,5 + 154 = 753,5)', () => {
    const total = drafts.map(matched).reduce((sum, d) => sum + kcalOf(d), 0);
    expect(inRange(total, [600, 1100])).toBe(true);
  });
});

describe('başka gündelik girdiler', () => {
  test('"1 kase mercimek çorbası": küçük kase 240 g (TÜBER), ~100-300 kcal', async () => {
    const d = matched((await parser().parse('1 kase mercimek çorbası'))[0]);
    expect(d.food.name).toMatch(/mercimek çorbası/i);
    expect(inRange(d.grams, [180, 300])).toBe(true);
    expect(inRange(kcalOf(d), [100, 300])).toBe(true);
  });

  test('"1 su bardağı süt": 190-220 g, ~110-145 kcal', async () => {
    // 200 mL × ~1,03 g/mL; tam yağlı süt ~60 kcal/100 g
    const d = matched((await parser().parse('1 su bardağı süt'))[0]);
    expect(inRange(d.grams, [190, 220])).toBe(true);
    expect(inRange(kcalOf(d), [110, 145])).toBe(true);
    expect(d.gramsEstimated).toBe(false);
  });

  test('"2 yumurta": 80-120 g, ~110-190 kcal', async () => {
    const d = matched((await parser().parse('2 yumurta'))[0]);
    expect(d.food.name).toMatch(/yumurta/i);
    expect(inRange(d.grams, [80, 120])).toBe(true);
    expect(inRange(kcalOf(d), [110, 190])).toBe(true);
  });

  test('"2 yemek kaşığı zeytinyağı": 20-32 g, ~180-280 kcal', async () => {
    const d = matched((await parser().parse('2 yemek kaşığı zeytinyağı'))[0]);
    expect(inRange(d.grams, [20, 32])).toBe(true);
    expect(inRange(kcalOf(d), [180, 280])).toBe(true);
  });

  test('[B-01 düzeldi] "1 çay": şekersiz çay, ≤ 10 kcal (bir çay bardağı ~100 mL, ~1 kcal)', async () => {
    const d = matched((await parser().parse('1 çay'))[0]);
    expect(d.food.name).not.toMatch(/şekerli/i);
    expect(kcalOf(d)).toBeLessThanOrEqual(10);
  });

  test('[B-03 düzeldi] "yarım yağlı süt": bir porsiyon (bardak) süt, yarım bardak değil (≥ 150 g)', async () => {
    const d = matched((await parser().parse('yarım yağlı süt'))[0]);
    expect(d.food.name).toMatch(/süt/i);
    expect(d.grams).toBeGreaterThanOrEqual(150);
  });

  test('[B-01 düzeldi] "1 su bardağı kuskus": yenen (pişmiş) kuskus, ~130-220 kcal (USDA pişmiş 112 kcal/100 g, 1 cup 157 g → 200 mL ~133 g)', async () => {
    const d = matched((await parser().parse('1 su bardağı kuskus'))[0]);
    expect(d.food.name).toMatch(/kuskus/i);
    expect(inRange(kcalOf(d), [130, 220])).toBe(true);
  });

  test('[V-01 düzeldi] "Kuskus, haşlanmış" seçilince 1 su bardağı 120-180 g (USDA 1 cup cooked 157 g; 446 g "1 cup dry, yields"tir)', () => {
    const cooked = catalogIndex().find((item) => item.food.id === 'usda-169700')?.food;
    if (!cooked) throw new Error('usda-169700 yok');
    const d = matched(matchedDraft('1 su bardağı kuskus', 1, 'water_glass', cooked));
    expect(inRange(d.grams, [120, 180])).toBe(true);
  });

  test('[B-07 düzeldi] birimsiz büyük sayı akıl dışı porsiyon adedine dönmez: "yoğurt 200" / "200 yoğurt" ≤ 2 kg', async () => {
    // "yoğurt 200" yazan büyük olasılıkla 200 g demek ister; 200 porsiyon (≈ 41 kg, ≈ 32.000 kcal) değil.
    for (const text of ['yoğurt 200', '200 yoğurt']) {
      const d = matched((await parser().parse(text))[0]);
      expect({ text, grams: d.grams, ok: d.grams <= 2000 }).toMatchObject({ ok: true });
    }
  });

  // Ürün kararı (1. tur sonrası): birim yoksa ve miktar 20'den büyükse gram sayılır ve kalem "tahmini"; 20 ve altı adet.
  test('"200 yoğurt" ve "yoğurt 200" → tam 200 g, tahmini [karar: >20 birimsiz = gram]', async () => {
    for (const text of ['200 yoğurt', 'yoğurt 200']) {
      const d = matched((await parser().parse(text))[0]);
      expect({ text, grams: d.grams, estimated: d.gramsEstimated }).toEqual({ text, grams: 200, estimated: true });
    }
  });

  test('"2 yumurta", "12 zeytin", "20 zeytin" adet sayılır; "21 zeytin" 21 g (tahmini) [karar: sınır 20]', async () => {
    const one = matched((await parser().parse('1 zeytin'))[0]);
    const twelve = matched((await parser().parse('12 zeytin'))[0]);
    const twenty = matched((await parser().parse('20 zeytin'))[0]);
    const twentyOne = matched((await parser().parse('21 zeytin'))[0]);
    expect(twelve.grams).toBeCloseTo(12 * one.grams, 6);
    expect(twenty.grams).toBeCloseTo(20 * one.grams, 6);
    expect({ grams: twentyOne.grams, estimated: twentyOne.gramsEstimated }).toEqual({ grams: 21, estimated: true });
    const eggs = matched((await parser().parse('2 yumurta'))[0]);
    const egg = matched((await parser().parse('1 yumurta'))[0]);
    expect(eggs.grams).toBeCloseTo(2 * egg.grams, 6);
    expect(inRange(eggs.grams, [80, 130])).toBe(true);
  });

  test('birimli büyük sayı eşikten etkilenmez: "50 gr fındık" = 50 g, tahmini değil; "25 fındık" = 25 g tahmini', async () => {
    const grams = matched((await parser().parse('50 gr fındık'))[0]);
    expect({ grams: grams.grams, estimated: grams.gramsEstimated }).toEqual({ grams: 50, estimated: false });
    const count = matched((await parser().parse('25 fındık'))[0]);
    expect({ grams: count.grams, estimated: count.gramsEstimated }).toEqual({ grams: 25, estimated: true });
  });

  test('"yarım bardak yarım yağlı süt" → 0,5 bardak yarım yağlı süt (karar)', async () => {
    const half = matched((await parser().parse('yarım bardak yarım yağlı süt'))[0]);
    const full = matched((await parser().parse('1 bardak yarım yağlı süt'))[0]);
    expect(half.food.id).toBe(full.food.id);
    expect(half.grams).toBeCloseTo(full.grams / 2, 6);
  });

  test('[B-04 düzeldi] "1 tabak mercimek çorbası": katalogda tabak ölçüsü yok → gram "tahmini" işaretli', async () => {
    const d = matched((await parser().parse('1 tabak mercimek çorbası'))[0]);
    expect(d.gramsEstimated).toBe(true);
  });

  test('[B-02 düzeldi] "1.000 g karpuz": 1000 g', async () => {
    const d = matched((await parser().parse('1.000 g karpuz'))[0]);
    expect(d.grams).toBe(1000);
  });

  test('eşleşmeyen kalem atılmaz', async () => {
    const drafts = await parser().parse('2 dilim ekmek, xyzqw, 1 ayran');
    expect(drafts.map((d) => d.status)).toEqual(['matched', 'not_found', 'matched']);
  });
});
