import { searchFoods } from '../../src/domain/foodSearch';
import { createRuleBasedParser, type DraftItem } from '../../src/domain/mealTextParser';
import { nutrientsForGrams } from '../../src/domain/nutrition';
import { searchKey } from '../../src/domain/text';
import { catalogIndex } from '../yardimci/katalog';

/**
 * Gereksinim (1. tur sonrası ürün kararı, rapor docs/arastirma/kalori-verisi.md §10.5): genel kelimeler katalogda
 * tek varsayılan kayda TAM eşleşir; arama ve ayrıştırıcı ilk sonucu kullandığı için `searchFoods(kelime)[0]` o kayıt
 * olmalı. Liste `veri/betikler/varsayilan-kelimeler.json`'dan okunur (veri güdümlü: dosya değişince test de izler).
 */
interface DefaultWords {
  kelimeler: { kelime: string; id: string; gerekce: string }[];
  yok: { kelime: string; neden: string }[];
}
const words = require('../../veri/betikler/varsayilan-kelimeler.json') as DefaultWords;

type Matched = Extract<DraftItem, { status: 'matched' }>;
const parser = createRuleBasedParser(catalogIndex());
async function parseOne(text: string): Promise<Matched> {
  const [draft] = await parser.parse(text);
  if (!draft || draft.status !== 'matched') throw new Error(`eşleşmedi: ${text}`);
  return draft;
}
const kcalOf = (draft: Matched) => nutrientsForGrams(draft.food.per100g, draft.grams).kcal;

test('dosya 172 kelime içerir, kelimeler benzersiz (arama anahtarına göre)', () => {
  expect(words.kelimeler).toHaveLength(172);
  expect(new Set(words.kelimeler.map((entry) => searchKey(entry.kelime))).size).toBe(172);
});

test.each(words.kelimeler.map((entry) => [entry.kelime, entry.id] as const))(
  '"%s" araması ilk sırada varsayılan kaydı getirir: %s',
  (kelime, id) => {
    expect(searchFoods(catalogIndex(), kelime, 1)[0]?.id).toBe(id);
  },
);

test('"yok" listesindeki kelimeler için katalogda adı ya da eş adı tam o kelime olan kayıt yok (uydurulmamış)', () => {
  const exact = words.yok
    .map((entry) => entry.kelime)
    .filter((kelime) =>
      catalogIndex().some((item) => item.names.some((name) => name.key === searchKey(kelime))),
    );
  expect(exact).toEqual([]);
});

describe('birimsiz "1 <kelime>" taraması (172 kelimenin hepsi)', () => {
  // Eşik: tek kalemde 1500 kcal ya da 1000 g bir kişinin "1 X" ile kastettiği şey olamaz. Bilinen (rapor §10.5 ve
  // 3. tur SQA taraması): "1 hindi" = USDA "1 göğüs" (bütün hindi göğsü) 1.413 g ≈ 2.077 kcal. Liste değişirse
  // (yeni aykırı kayıt ya da düzelme) bu test haber verir.
  test('1500 kcal ya da 1000 g\'ı aşan tek kalem yalnız "hindi"', async () => {
    const outliers: string[] = [];
    for (const { kelime } of words.kelimeler) {
      const draft = await parseOne(`1 ${kelime}`);
      if (kcalOf(draft) > 1500 || draft.grams > 1000) outliers.push(kelime);
    }
    expect(outliers).toEqual(['hindi']);
  });

  test('her kalem pozitif ve sonlu gram verir, eşleşmeyen yok', async () => {
    for (const { kelime } of words.kelimeler) {
      const draft = await parseOne(`1 ${kelime}`);
      expect({ kelime, ok: draft.grams > 0 && Number.isFinite(kcalOf(draft)) }).toEqual({ kelime, ok: true });
    }
  });

  test('"yarım <kelime>" her zaman "1 <kelime>"nin yarısı (aynı kayıt)', async () => {
    for (const { kelime } of words.kelimeler) {
      const one = await parseOne(`1 ${kelime}`);
      const half = await parseOne(`yarım ${kelime}`);
      expect({ kelime, id: half.food.id, grams: half.grams }).toEqual({ kelime, id: one.food.id, grams: one.grams / 2 });
    }
  });

  // Kapanış turu gerileme izi: S3-02 düzeltmesiyle gramlar değişmedi, yalnız "tahmini" işareti genişledi: 172 kelimenin
  // 65'inde iken 115'inde (eklenen 50: su bardağına düşenler — süt, su, kaju, ceviz… — ve ilk porsiyona düşenler —
  // hindi "1 göğüs", somon "1 fileto"…). Sayı değişirse veri ya da kural değişmiş demektir; bilerek güncelle.
  test('birimsiz "1 <kelime>" kalemlerinden 115\'i tahmini (S3-02 sonrası; önce 65)', async () => {
    let estimated = 0;
    for (const { kelime } of words.kelimeler) if ((await parseOne(`1 ${kelime}`)).gramsEstimated) estimated++;
    expect(estimated).toBe(115);
  });

  // S3-02 (düzeldi, kapanış turu): birimsiz miktarda yemeğin adet/porsiyon/servis ölçüsü yoksa su bardağı ya da ilk
  // porsiyon kullanılır ve kalem "tahmini" işaretlenir. "1 kaju" = 1 su bardağı (115,8 g), "1 hindi" = 1 bütün göğüs.
  test.each(['1 kaju', '1 ceviz', '1 ay çekirdeği', '1 hindi', '1 somon'])(
    '"%s": gram adet/porsiyon ölçüsünden gelmiyor → "tahmini" işaretli [S3-02]',
    async (text) => {
      expect((await parseOne(text)).gramsEstimated).toBe(true);
    },
  );
});
