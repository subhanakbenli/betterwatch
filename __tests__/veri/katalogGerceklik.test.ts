import { searchFoods } from '../../src/domain/foodSearch';
import { catalogIndex } from '../yardimci/katalog';

/**
 * Gerçeklik kontrolü: Türkçe adla aranınca İLK gelen kayıt (ayrıştırıcının seçeceği kayıt) doğru gıda mı
 * ve değerleri bağımsız bilinen aralıkta mı?
 *
 * Aralık kaynağı: USDA FoodData Central SR Legacy'nin yayımlanmış tipik değerleri (100 g başına; NDB numarası
 * parantezde), bellekten değil yaygın bilinen referans değerler. Aralıklar bilerek geniş (yaklaşık ±%10 ve
 * Foundation/SR farkını kapsayacak kadar): amaç birim/kayıt/eşleşme hatasını yakalamak, ondalık tartışmak değil.
 */
interface Expectation {
  /** Bilinen hata kimliği (docs/sqa/bulgular.md); test adında görünür. */
  bug?: string;
  query: string;
  /** İlk sonucun adı buna uymalı (doğru gıda). */
  name: RegExp;
  /** İlk sonucun adında olmaması gerekenler (yanlış tür). */
  notName?: RegExp;
  kcal: [number, number];
  protein?: [number, number];
  fat?: [number, number];
  carbs?: [number, number];
  source: string;
}

const EXPECTATIONS: Expectation[] = [
  { query: 'ekmek', name: /ekmek/i, notName: /arası|dürüm|döner/i, kcal: [240, 290], protein: [7, 11], source: 'beyaz ekmek 266 kcal, P 7,6-9 (18069)' },
  { query: 'beyaz ekmek', name: /ekmek/i, kcal: [240, 290], source: 'beyaz ekmek 266 kcal (18069)' },
  { query: 'yumurta', name: /yumurta/i, notName: /akı|sarısı|omlet|çırpılmış/i, kcal: [130, 165], protein: [11, 14], fat: [9, 12], source: 'çiğ bütün yumurta 143 kcal, P 12,6, Y 9,5 (01123)' },
  { query: 'haşlanmış yumurta', name: /yumurta.*haşlanmış|haşlanmış.*yumurta/i, kcal: [140, 165], protein: [11.5, 14], fat: [9.5, 12], source: 'haşlanmış yumurta 155 kcal, P 12,6, Y 10,6 (01129)' },
  { query: 'zeytinyağı', name: /zeytinyağı/i, kcal: [880, 900], fat: [99, 100], source: 'zeytinyağı 884 kcal, Y 100 (04053)' },
  { query: 'haşlanmış pirinç', name: /pirinç/i, kcal: [120, 140], carbs: [24, 30], source: 'haşlanmış beyaz pirinç 130 kcal (20045)' },
  { query: 'pilav', name: /pilav/i, notName: /bulgur/i, kcal: [120, 200], source: 'pirinç pilavı (FNDDS rice pilaf ~130-170 kcal, yağ miktarına göre)' },
  { query: 'tavuk göğsü', name: /tavuk göğsü/i, kcal: [100, 175], protein: [20, 33], source: 'çiğ 120 kcal P 22,5 (05062); pişmiş 165 kcal P 31 (05064)' },
  { bug: 'B-01 düzeldi', query: 'tavuk', name: /^tavuk/i, notName: /şiş|döner|sote|suyu|tarif|ekmek/i, kcal: [100, 250], protein: [17, 33], source: 'tavuk eti (göğüs/but) 120-215 kcal (05062, 05091)' },
  { query: 'süt', name: /süt/i, notName: /sütlaç|yağsız|az yağlı/i, kcal: [58, 66], protein: [3, 3.6], fat: [3, 3.6], source: 'tam yağlı süt 61 kcal, P 3,15, Y 3,25 (01077)' },
  { query: 'elma', name: /elma/i, notName: /suyu|sirke/i, kcal: [45, 65], source: 'kabuklu elma 52 kcal (09003)' },
  { query: 'muz', name: /muz/i, kcal: [85, 100], carbs: [18, 24], source: 'muz 89 kcal (09040), Foundation 97' },
  { query: 'şeker', name: /şeker/i, notName: /çay|kahve/i, kcal: [380, 400], carbs: [99, 100], source: 'toz şeker 387 kcal (19335)' },
  { query: 'tereyağı', name: /tereyağı/i, kcal: [710, 740], fat: [80, 83], source: 'tereyağı 717 kcal, Y 81 (01001)' },
  { bug: 'B-01 düzeldi', query: 'çay', name: /çay/i, notName: /şekerli|bitki/i, kcal: [0, 3], source: 'demlenmiş siyah çay 1 kcal (14355)' },
  { bug: 'B-01 düzeldi', query: 'peynir', name: /beyaz peynir/i, kcal: [230, 300], protein: [14, 20], source: 'Türkiye’de "peynir" = beyaz peynir; feta 264 kcal, P 14,2 (01019)' },
  { query: 'yoğurt', name: /yoğurt/i, notName: /meyveli|vanilla|vanilya/i, kcal: [55, 85], source: 'tam yağlı sade yoğurt 61 kcal (01116)' },
  { query: 'bal', name: /^bal$/i, kcal: [295, 310], source: 'bal 304 kcal (19296)' },
  { query: 'domates', name: /domates/i, notName: /suyu|salça|püre|çorba/i, kcal: [14, 25], source: 'domates 18 kcal (11529)' },
  { query: 'patates', name: /patates/i, notName: /cips|kızartma/i, kcal: [65, 95], source: 'çiğ patates 77 kcal (11352)' },
  { query: 'fındık', name: /fındık/i, notName: /yağı|krema/i, kcal: [590, 660], fat: [50, 65], source: 'fındık 628 kcal, Y 60,8 (12120); Foundation ölçümü 602 kcal, Y 53,5' },
  { query: 'ceviz', name: /ceviz/i, notName: /baklava|hindistan/i, kcal: [640, 700], source: 'ceviz 654 kcal (12155)' },
  { query: 'portakal', name: /portakal/i, notName: /suyu/i, kcal: [43, 52], source: 'portakal 47 kcal (09200)' },
  { query: 'su', name: /^su$/i, kcal: [0, 0], source: 'su 0 kcal' },
  { query: 'haşlanmış kuru fasulye', name: /fasulye/i, kcal: [125, 150], protein: [7, 10], source: 'haşlanmış kuru (navy) fasulye 140 kcal, P 8,2 (16038)' },
  { query: 'mercimek', name: /mercimek/i, kcal: [340, 365], protein: [23, 27], source: 'çiğ mercimek 352 kcal, P 24,6 (16069)' },
];

describe.each(EXPECTATIONS.map((e) => ({ ...e, label: e.bug ? `[${e.bug}] "${e.query}"` : `"${e.query}"` })))('$label araması', (e) => {
  const first = () => {
    const [food] = searchFoods(catalogIndex(), e.query, 1);
    if (!food) throw new Error(`"${e.query}" için sonuç yok`);
    return food;
  };

  test(`ilk sonuç doğru gıda (${e.name})`, () => {
    const food = first();
    expect(food.name).toMatch(e.name);
    if (e.notName) expect(food.name).not.toMatch(e.notName);
  });

  test(`ilk sonucun değerleri USDA aralığında: ${e.source}`, () => {
    const { per100g, name, id } = first();
    const label = `${id} ${name}`;
    const within = (value: number | undefined, [min, max]: [number, number]) => value !== undefined && value >= min && value <= max;
    expect({ label, kcal: per100g.kcal, ok: within(per100g.kcal, e.kcal) }).toEqual({ label, kcal: per100g.kcal, ok: true });
    if (e.protein) expect({ label, protein: per100g.protein, ok: within(per100g.protein, e.protein) }).toMatchObject({ ok: true });
    if (e.fat) expect({ label, fat: per100g.fat, ok: within(per100g.fat, e.fat) }).toMatchObject({ ok: true });
    if (e.carbs) expect({ label, carbs: per100g.carbs, ok: within(per100g.carbs, e.carbs) }).toMatchObject({ ok: true });
  });
});

describe('arama: geliştiricinin bildirdiği durumlar', () => {
  test('[B-01 düzeldi] "çay" aramasında şekersiz çay şekerliden önce gelir', () => {
    const names = searchFoods(catalogIndex(), 'çay', 5).map((f) => f.name);
    const plain = names.findIndex((n) => /şekersiz/i.test(n));
    const sweet = names.findIndex((n) => /şekerli/i.test(n));
    expect(plain).toBeGreaterThanOrEqual(0);
    expect(plain).toBeLessThan(sweet === -1 ? Infinity : sweet);
  });

  test('[B-01 düzeldi] "peynir" aramasında beyaz peynir krem peynirden önce gelir', () => {
    const names = searchFoods(catalogIndex(), 'peynir', 10).map((f) => f.name);
    const beyaz = names.findIndex((n) => /beyaz peynir/i.test(n));
    const krem = names.findIndex((n) => /krem peynir/i.test(n));
    expect(beyaz).toBeGreaterThanOrEqual(0);
    expect(beyaz).toBeLessThan(krem === -1 ? Infinity : krem);
  });

  test('"şeker" araması şekersiz içecekleri öne getirmez (ilk 3)', () => {
    const names = searchFoods(catalogIndex(), 'şeker', 3).map((f) => f.name);
    expect(names.filter((n) => /şekersiz/i.test(n))).toEqual([]);
  });

  test('aksansız ve büyük harf yazım aynı ilk sonucu verir', () => {
    const pairs: [string, string][] = [
      ['corba', 'çorba'],
      ['YOĞURT', 'yogurt'],
      ['İÇLİ', 'icli'],
      ['sut', 'SÜT'],
      ['seker', 'şeker'],
      ['KURU FASULYE', 'kuru fasulye'],
    ];
    for (const [a, b] of pairs) {
      expect(searchFoods(catalogIndex(), a, 3).map((f) => f.id)).toEqual(searchFoods(catalogIndex(), b, 3).map((f) => f.id));
    }
  });

  test('"corba" çorbaları getirir', () => {
    const names = searchFoods(catalogIndex(), 'corba', 5).map((f) => f.name);
    expect(names.length).toBe(5);
    expect(names.every((n) => /çorba/i.test(n))).toBe(true);
  });

  test('İngilizce ad da taranır ("olive oil" → zeytinyağı, "eggs" → yumurta; ilk 20 sonuç içinde)', () => {
    // Yalnız taranıp taranmadığı sınanır; İngilizce sorguların sıralaması gereksinimde yok.
    expect(searchFoods(catalogIndex(), 'olive oil').some((f) => /zeytinyağı/i.test(f.name))).toBe(true);
    expect(searchFoods(catalogIndex(), 'eggs').some((f) => /yumurta/i.test(f.name))).toBe(true);
  });

  test('tek harfli sorgu gerçek katalogda hızlı ve limitli', () => {
    const start = Date.now();
    for (const q of ['a', 'e', 'ı', 'ş', 'z']) expect(searchFoods(catalogIndex(), q).length).toBeLessThanOrEqual(20);
    expect(Date.now() - start).toBeLessThan(2000);
  });
});
