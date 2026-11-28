import {
  bestMatch,
  indexFoods,
  matchScore,
  MATCH_EXACT,
  MATCH_PREFIX,
  MATCH_SUBSTRING,
  MATCH_WORDS,
  searchFoods,
  toSearchName,
} from '../../src/domain/foodSearch';
import { food } from '../yardimci/yemek';

const names = (results: { name: string }[]) => results.map((f) => f.name);

describe('eşleşme düzeyi', () => {
  test('tam > önek > kelime başı > yok', () => {
    const q = toSearchName('çorba');
    expect(matchScore(toSearchName('Çorba'), q)).toBe(MATCH_EXACT);
    expect(matchScore(toSearchName('Çorba, sebzeli'), q)).toBe(MATCH_PREFIX);
    expect(matchScore(toSearchName('Mercimek çorbası'), q)).toBe(MATCH_WORDS);
    expect(matchScore(toSearchName('Kuru fasulye'), q)).toBe(0);
    expect(MATCH_EXACT).toBeGreaterThan(MATCH_PREFIX);
    expect(MATCH_PREFIX).toBeGreaterThan(MATCH_WORDS);
  });

  test('önek kelime sınırında: "çorbalık" önek değil', () => {
    expect(matchScore(toSearchName('Çorbalık sebze'), toSearchName('çorba'))).toBe(MATCH_WORDS);
  });

  test('çok kelimeli sorgu: her kelime bir kelimenin başı', () => {
    expect(matchScore(toSearchName('Mercimek çorbası'), toSearchName('mercimek ç'))).toBe(MATCH_WORDS);
    expect(matchScore(toSearchName('Mercimek çorbası'), toSearchName('çorba mercimek'))).toBe(MATCH_WORDS);
    expect(matchScore(toSearchName('Mercimek çorbası'), toSearchName('mercimek pilav'))).toBe(0);
  });
});

describe('alt dizge düzeyi (ürün kararı: tam > önek > kelime başı > alt dizge; alt dizge en az 3 harfli sorguda)', () => {
  test('"yağ" → "Zeytinyağı" alt dizge düzeyinde; düzeyler sıralı', () => {
    expect(matchScore(toSearchName('Zeytinyağı'), toSearchName('yağ'))).toBe(MATCH_SUBSTRING);
    expect(MATCH_WORDS).toBeGreaterThan(MATCH_SUBSTRING);
    expect(MATCH_SUBSTRING).toBeGreaterThan(0);
  });

  test('2 harfli sorguda alt dizge denenmez, 3 harfte denenir', () => {
    expect(matchScore(toSearchName('Zeytinyağı'), toSearchName('ya'))).toBe(0);
    expect(matchScore(toSearchName('Zeytinyağı'), toSearchName('yağ'))).toBe(MATCH_SUBSTRING);
  });

  test('çok kelimeli sorguda her kelime bir kelimenin içinde olmalı', () => {
    expect(matchScore(toSearchName('Zeytinyağlı taze fasulye'), toSearchName('yağlı fasul'))).toBe(MATCH_SUBSTRING);
    expect(matchScore(toSearchName('Zeytinyağlı taze fasulye'), toSearchName('yağlı nohut'))).toBe(0);
  });

  test('sıralama: tam > önek > kelime başı > alt dizge', () => {
    const index = indexFoods([
      food({ id: '1', name: 'Zeytinyağı' }),
      food({ id: '2', name: 'Yağ yakıcı çay' }),
      food({ id: '3', name: 'Ayçiçek yağı' }),
      food({ id: '4', name: 'Yağ' }),
    ]);
    expect(searchFoods(index, 'yağ').map((f) => f.id)).toEqual(['4', '2', '3', '1']);
  });

  test('önek kelime sınırında: "yağlı" adı "yağ" sorgusuna önek değil, kelime başıdır', () => {
    expect(matchScore(toSearchName('Yağlı süt'), toSearchName('yağ'))).toBe(MATCH_WORDS);
  });
});

describe('sıralama: tam eşleşme > önek > kelime içerme', () => {
  const index = indexFoods([
    food({ id: '1', name: 'Mercimek çorbası' }),
    food({ id: '2', name: 'Çorbalık sebze' }),
    food({ id: '3', name: 'Çorba, sebzeli' }),
    food({ id: '4', name: 'Çorba' }),
    food({ id: '5', name: 'Kuru fasulye' }),
  ]);

  test('"corba" (aksansız)', () => {
    const result = names(searchFoods(index, 'corba'));
    expect(result[0]).toBe('Çorba');
    expect(result[1]).toBe('Çorba, sebzeli');
    expect(result.slice(2).sort()).toEqual(['Mercimek çorbası', 'Çorbalık sebze'].sort());
    expect(result).not.toContain('Kuru fasulye');
  });

  test('"ÇORBA" ve "Çorba" aynı sonucu verir', () => {
    expect(names(searchFoods(index, 'ÇORBA'))).toEqual(names(searchFoods(index, 'corba')));
    expect(names(searchFoods(index, 'Çorba'))).toEqual(names(searchFoods(index, 'corba')));
  });
});

describe('Türkçe normalleştirme', () => {
  const index = indexFoods([
    food({ id: 'ik', name: 'İçli köfte' }),
    food({ id: 'is', name: 'Işkembe çorbası' }),
    food({ id: 'kg', name: 'Kâğıt kebabı' }),
    food({ id: 'su', name: 'Sütlaç' }),
  ]);

  test.each([
    ['İÇLİ KÖFTE', 'İçli köfte'],
    ['icli kofte', 'İçli köfte'],
    ['ICLI KOFTE', 'İçli köfte'],
    ['içli', 'İçli köfte'],
    ['ışkembe', 'Işkembe çorbası'],
    ['ISKEMBE', 'Işkembe çorbası'],
    ['iskembe', 'Işkembe çorbası'],
    ['kagit kebabi', 'Kâğıt kebabı'],
    ['kâğıt', 'Kâğıt kebabı'],
    ['sutlac', 'Sütlaç'],
    ['SÜTLAÇ', 'Sütlaç'],
  ])('%p → %p', (query, expected) => {
    expect(bestMatch(index, query)?.name).toBe(expected);
  });
});

describe('eş adlar ve İngilizce ad da taranır', () => {
  const index = indexFoods([
    food({ id: 'y', name: 'Yumurta, çiğ', nameEn: 'Eggs, whole, raw', aliases: ['yumurta'] }),
    food({ id: 'k', name: 'Krem peynir', nameEn: 'Cream cheese', aliases: ['labne'] }),
    food({ id: 'a', name: 'Ayran' }),
    food({ id: 'b', name: 'Yayık ayranı', aliases: ['ayran'] }),
  ]);

  test('İngilizce ad: "egg" → Yumurta', () => {
    expect(bestMatch(index, 'egg')?.id).toBe('y');
    expect(bestMatch(index, 'cream cheese')?.id).toBe('k');
  });

  test('eş ad: "labne" → Krem peynir', () => {
    expect(bestMatch(index, 'labne')?.id).toBe('k');
  });

  test('eş adı tam eşleşen yemek, kelime eşleşen yemekten önce gelir', () => {
    expect(bestMatch(index, 'yumurta')?.id).toBe('y');
  });

  test('aynı tam eşleşmede asıl adı uyan önce gelir', () => {
    expect(names(searchFoods(index, 'ayran'))).toEqual(['Ayran', 'Yayık ayranı']);
  });
});

describe('eşitlik ve sınırlar', () => {
  test('aynı düzeyde kısa (öz) ad önce gelir', () => {
    const index = indexFoods([
      food({ id: '1', name: 'Domates çorbası, sütlü, kremalı' }),
      food({ id: '2', name: 'Domates çorbası' }),
    ]);
    expect(names(searchFoods(index, 'çorba'))).toEqual(['Domates çorbası', 'Domates çorbası, sütlü, kremalı']);
  });

  test('tam eşitlikte katalog sırası korunur (kararlı)', () => {
    const index = indexFoods([food({ id: 'a', name: 'Elma A' }), food({ id: 'b', name: 'Elma B' }), food({ id: 'c', name: 'Elma C' })]);
    expect(searchFoods(index, 'elma').map((f) => f.id)).toEqual(['a', 'b', 'c']);
  });

  test('boş ya da yalnız noktalama sorgu → sonuç yok', () => {
    const index = indexFoods([food({ id: 'a', name: 'Elma' })]);
    expect(searchFoods(index, '')).toEqual([]);
    expect(searchFoods(index, '   ')).toEqual([]);
    expect(searchFoods(index, '%%%')).toEqual([]);
    expect(bestMatch(index, '')).toBeNull();
  });

  test('tek harfli sorgu çökmez, limitle sınırlı ve yalnız o harfle başlayan kelimeleri döndürür', () => {
    const foods = Array.from({ length: 50 }, (_, i) => food({ id: String(i), name: `${i % 2 ? 'Armut' : 'Elma'} ${i}` }));
    const result = searchFoods(indexFoods(foods), 'a');
    expect(result.length).toBeLessThanOrEqual(20);
    expect(result.every((f) => f.name.startsWith('Armut'))).toBe(true);
    expect(searchFoods(indexFoods(foods), 'a', 5)).toHaveLength(5);
  });

  test('tek harf "ı" ile "i" aynı', () => {
    const index = indexFoods([food({ id: 'a', name: 'Irmik' }), food({ id: 'b', name: 'İncir' })]);
    expect(searchFoods(index, 'ı').map((f) => f.id).sort()).toEqual(['a', 'b']);
  });

  test('eşleşme yoksa boş liste / null', () => {
    const index = indexFoods([food({ id: 'a', name: 'Elma' })]);
    expect(searchFoods(index, 'karpuz')).toEqual([]);
    expect(bestMatch(index, 'karpuz')).toBeNull();
  });

  test('adı boş olan eş ad/İngilizce ad arama dizinine girmez ve çökertmez', () => {
    const index = indexFoods([food({ id: 'a', name: 'Elma', nameEn: '', aliases: ['', '  ', '!!'] })]);
    expect(index[0]?.names).toHaveLength(1);
    expect(bestMatch(index, 'elma')?.id).toBe('a');
  });
});
