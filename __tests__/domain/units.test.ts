import { DEFAULT_UNIT_GRAMS, gramsForAmount, gramsPerOne, UNIT_ALIASES, UNITLESS_GRAMS_THRESHOLD, type Unit } from '../../src/domain/units';
import { searchKey } from '../../src/domain/text';
import { food, portion } from '../yardimci/yemek';
import { rawMeta } from '../yardimci/katalog';

const plain = food({ id: 'p', name: 'Porsiyonsuz' });

describe('ağırlık ve hacim birimleri', () => {
  test('g aynen, tahmini değil', () => {
    expect(gramsForAmount(plain, 150, 'g')).toEqual({ grams: 150, estimated: false });
  });
  test('kg × 1000, tahmini değil', () => {
    expect(gramsForAmount(plain, 0.5, 'kg')).toEqual({ grams: 500, estimated: false });
  });
  test('ml: yoğunluk bilinmiyorsa 1 ml ≈ 1 g ve tahmini', () => {
    expect(gramsForAmount(plain, 250, 'ml')).toEqual({ grams: 250, estimated: true });
  });
  test('l × 1000 ve tahmini', () => {
    expect(gramsForAmount(plain, 1.5, 'l')).toEqual({ grams: 1500, estimated: true });
  });
});

describe('ev ölçüleri: yemeğin kendi porsiyonu', () => {
  const sut = food({
    id: 'sut',
    name: 'Süt',
    portions: [portion('1 su bardağı', 210.5), portion('1 çay bardağı', 105.2), portion('1 yemek kaşığı', 15.2), portion('1 tatlı kaşığı', 10.1)],
  });

  test.each<[Unit, number, number]>([
    ['water_glass', 2, 421],
    ['tea_glass', 1, 105.2],
    ['tablespoon', 3, 45.6],
    ['dessert_spoon', 1, 10.1],
  ])('%s × %p → %p g, tahmini değil', (unit, amount, grams) => {
    const result = gramsForAmount(sut, amount, unit);
    expect(result.grams).toBeCloseTo(grams, 10);
    expect(result.estimated).toBe(false);
  });

  test('su bardağı ile çay bardağı, yemek kaşığı ile çay kaşığı karışmaz', () => {
    const only = food({ id: 'x', name: 'x', portions: [portion('1 çay bardağı', 100), portion('1 çay kaşığı', 5)] });
    // Su bardağı porsiyonu yok → varsayılan tablo, tahmini.
    expect(gramsForAmount(only, 1, 'water_glass')).toEqual({ grams: DEFAULT_UNIT_GRAMS.water_glass, estimated: true });
    expect(gramsForAmount(only, 1, 'tea_glass')).toEqual({ grams: 100, estimated: false });
    expect(gramsForAmount(only, 1, 'tablespoon')).toEqual({ grams: DEFAULT_UNIT_GRAMS.tablespoon, estimated: true });
    expect(gramsForAmount(only, 2, 'teaspoon')).toEqual({ grams: 10, estimated: false });
  });

  test('porsiyonun gramı varsayımsa kalem tahmini', () => {
    const fasulye = food({ id: 'f', name: 'Kuru fasulye', portions: [portion('1 standart porsiyon (2 küçük kepçe)', 130), portion('1 tabak', 250, true)] });
    expect(gramsForAmount(fasulye, 1, 'plate')).toEqual({ grams: 250, estimated: true });
    expect(gramsForAmount(fasulye, 2, 'portion')).toEqual({ grams: 260, estimated: false });
  });

  test('"tabak" ile "tabağı" aynı porsiyonu bulur', () => {
    const pilav = food({ id: 'pl', name: 'Pilav', portions: [portion('1 tabağı', 200)] });
    expect(gramsForAmount(pilav, 1, 'plate')).toEqual({ grams: 200, estimated: false });
  });
});

describe('porsiyon adında parantez', () => {
  test('"1 standart porsiyon (2 küçük kepçe)" bir kepçe değildir → kepçe için varsayılan, tahmini', () => {
    const fasulye = food({ id: 'f', name: 'Kuru fasulye', portions: [portion('1 standart porsiyon (2 küçük kepçe)', 130)] });
    expect(gramsForAmount(fasulye, 1, 'ladle')).toEqual({ grams: DEFAULT_UNIT_GRAMS.ladle, estimated: true });
  });

  test('"1 standart porsiyon (2 ince dilim)" bir dilim değildir', () => {
    const ekmek = food({ id: 'e', name: 'Ekmek', portions: [portion('1 standart porsiyon (2 ince dilim)', 50), portion('1 dilim', 29)] });
    expect(gramsForAmount(ekmek, 2, 'slice')).toEqual({ grams: 58, estimated: false });
    expect(gramsForAmount(ekmek, 1, 'portion')).toEqual({ grams: 50, estimated: false });
  });

  test('[B-05 düzeldi] boy bilgisi parantez içindeyse de "orta" tercih edilir: "1 dilim (orta)"', () => {
    const tatli = food({ id: 't', name: 'Tatlı', portions: [portion('1 dilim, büyük boy', 40), portion('1 dilim (orta)', 30)] });
    expect(gramsForAmount(tatli, 1, 'slice').grams).toBe(30);
  });
});

describe('"orta" boy tercihi', () => {
  test('birden çok boy varsa orta boy seçilir', () => {
    const yumurta = food({
      id: 'y',
      name: 'Yumurta',
      portions: [portion('1 adet', 50.3), portion('1 adet, büyük boy', 50), portion('1 adet, orta boy', 44), portion('1 adet, küçük boy', 38)],
    });
    expect(gramsForAmount(yumurta, 2, 'piece')).toEqual({ grams: 88, estimated: false });
    // Birimsiz "2 yumurta" da adet porsiyonuna gider.
    expect(gramsForAmount(yumurta, 2, null)).toEqual({ grams: 88, estimated: false });
  });
});

describe('başında miktar olan porsiyonlar', () => {
  test.each([
    ['yarım porsiyon (yarım kepçe)', 50, 100],
    ['3 adet', 75, 25],
    ['4 adet (pişmiş)', 80, 20],
    ['2 dilim', 60, 30],
    ['1 dilim', 29, 29],
    ['dilim', 29, 29],
    ['bir buçuk su bardağı', 300, 200],
  ])('%p = %p g → bir birim %p g', (name, grams, perOne) => {
    expect(gramsPerOne(portion(name, grams))).toBeCloseTo(perOne, 10);
  });

  test('[B-06 düzeldi] virgüllü ondalık porsiyon adı (kendi yemeğinde yazılabilir): "1,5 su bardağı" = 300 g → bir birim 200 g', () => {
    expect(gramsPerOne(portion('1,5 su bardağı', 300))).toBeCloseTo(200, 10);
  });

  test('yalnız "yarım porsiyon" varsa 1 porsiyon iki katıdır', () => {
    const pilav = food({ id: 'pl', name: 'Pilav', portions: [portion('yarım porsiyon (yarım kepçe)', 50)] });
    expect(gramsForAmount(pilav, 1, 'portion')).toEqual({ grams: 100, estimated: false });
    expect(gramsForAmount(pilav, 0.5, 'portion')).toEqual({ grams: 50, estimated: false });
  });

  test('"3 adet = 75 g" porsiyonundan 2 adet = 50 g', () => {
    const kofte = food({ id: 'k', name: 'Köfte', portions: [portion('3 adet', 75)] });
    expect(gramsForAmount(kofte, 2, 'piece').grams).toBeCloseTo(50, 10);
  });
});

describe('porsiyon yoksa varsayılan tablo ve tahmini işareti', () => {
  const units: Exclude<Unit, 'g' | 'kg' | 'ml' | 'l'>[] = [
    'piece', 'slice', 'plate', 'bowl', 'portion', 'water_glass', 'tea_glass', 'tablespoon', 'dessert_spoon', 'teaspoon', 'ladle', 'handful',
  ];
  test.each(units)('%s: pozitif gram, tahmini', (unit) => {
    const result = gramsForAmount(plain, 2, unit);
    expect(result.estimated).toBe(true);
    expect(result.grams).toBeGreaterThan(0);
    expect(result.grams).toBeCloseTo(2 * DEFAULT_UNIT_GRAMS[unit], 10);
  });

  test('bardak/kaşık varsayılanları katalogun ölçüleriyle aynı (meta.measuresMl, 1 ml ≈ 1 g)', () => {
    const ml = (rawMeta as { measuresMl: Record<string, number> }).measuresMl;
    expect(DEFAULT_UNIT_GRAMS.water_glass).toBe(ml.suBardagi);
    expect(DEFAULT_UNIT_GRAMS.tea_glass).toBe(ml.cayBardagi);
    expect(DEFAULT_UNIT_GRAMS.tablespoon).toBe(ml.yemekKasigi);
    expect(DEFAULT_UNIT_GRAMS.dessert_spoon).toBe(ml.tatliKasigi);
    expect(DEFAULT_UNIT_GRAMS.teaspoon).toBe(ml.cayKasigi);
  });

  test('birimsiz miktar, porsiyonsuz yemek → tahmini', () => {
    expect(gramsForAmount(plain, 1, null).estimated).toBe(true);
  });

  test('birimsiz miktar: "porsiyon" > "adet" > ilk porsiyon', () => {
    const a = food({ id: 'a', name: 'a', portions: [portion('1 su bardağı', 200), portion('1 adet', 60), portion('1 porsiyon', 150)] });
    expect(gramsForAmount(a, 1, null).grams).toBe(150);
    // S3-02 kararı (kapanış turu; önceki beklenti estimated: false): adet/porsiyon/servis ölçüsü yokken ilk porsiyona
    // düşülen gram tahminidir. Gram aynı (60).
    const b = food({ id: 'b', name: 'b', portions: [portion('1 avuç', 30)] });
    expect(gramsForAmount(b, 2, null)).toEqual({ grams: 60, estimated: true });
  });

  describe('S3-02: birimsiz miktarda hangi ölçü "tahmini" yapar', () => {
    test.each<[string, string, number, boolean]>([
      ['1 porsiyon', 'porsiyon', 150, false],
      ['1 adet', 'adet', 60, false],
      ['1 tane', 'tane', 5, false],
      ['1 servis (2 dilim)', 'servis', 80, false],
    ])('kendi ölçüsü "%s" (%s) → tahmini DEĞİL', (name, _kind, grams, estimated) => {
      const f = food({ id: 'x', name: 'x', portions: [portion('1 su bardağı', 200), portion(name, grams)] });
      expect(gramsForAmount(f, 1, null)).toEqual({ grams, estimated });
    });

    test('yalnız su bardağı varsa onu kullanır, tahmini', () => {
      const f = food({ id: 'k', name: 'Kaju', portions: [portion('1 çay bardağı', 58), portion('1 su bardağı, bütün', 116)] });
      expect(gramsForAmount(f, 1, null)).toEqual({ grams: 116, estimated: true });
    });

    test('ne kendi ölçüsü ne su bardağı varsa ilk porsiyon, tahmini (hindi "1 göğüs")', () => {
      const f = food({ id: 'h', name: 'Hindi göğsü', portions: [portion('1 göğüs', 1413), portion('1 dilim', 28)] });
      expect(gramsForAmount(f, 1, null)).toEqual({ grams: 1413, estimated: true });
    });

    test('kendi ölçüsünün porsiyonu varsayımsa (estimated) tahmini kalır', () => {
      const f = food({ id: 'a', name: 'Ayran', portions: [portion('1 porsiyon (1 bardak)', 200, true)] });
      expect(gramsForAmount(f, 1, null).estimated).toBe(true);
    });

    test('birimli yazım etkilenmez: "1 su bardağı kaju" kendi ölçüsü → tahmini değil', () => {
      const f = food({ id: 'k', name: 'Kaju', portions: [portion('1 su bardağı, bütün', 116)] });
      expect(gramsForAmount(f, 1, 'water_glass')).toEqual({ grams: 116, estimated: false });
    });
  });

  test('[B-04 düzeldi] "tabak" porsiyonu olmayan yemekte "1 tabak" tahmini işaretlenir (başka ölçüden geldiyse)', () => {
    // Gereksinim: birim yemeğin kendi porsiyonunda yoksa varsayılan → "tahmini".
    // Araştırma raporu: TÜBER "standart porsiyon"u diyet değişim birimidir, gerçek tabaktan küçüktür.
    const corba = food({ id: 'c', name: 'Mercimek çorbası', portions: [portion('1 standart porsiyon (¾ kupa, 180 mL)', 180)] });
    expect(gramsForAmount(corba, 1, 'plate').estimated).toBe(true);
  });

  test('miktar 0 → 0 g (negatif ya da NaN değil)', () => {
    expect(gramsForAmount(plain, 0, 'plate').grams).toBe(0);
    expect(gramsForAmount(plain, 0, null).grams).toBe(0);
  });
});

describe('birimsiz büyük miktar (ürün kararı: > 20 → gram ve tahmini; ≤ 20 → adet/porsiyon)', () => {
  const zeytin = food({ id: 'z', name: 'Zeytin', portions: [portion('1 adet', 4)] });

  test('eşik 20', () => {
    expect(UNITLESS_GRAMS_THRESHOLD).toBe(20);
  });

  test.each([
    [1, 4, false],
    [12, 48, false],
    [20, 80, false],
    [20.5, 20.5, true],
    [21, 21, true],
    [200, 200, true],
  ])('%p zeytin → %p g, tahmini %p', (amount, grams, estimated) => {
    expect(gramsForAmount(zeytin, amount, null)).toEqual({ grams, estimated });
  });

  test('porsiyonu tahmini olan yemekte de ≤ 20 adet porsiyonun tahmini bayrağını taşır', () => {
    const ayran = food({ id: 'a', name: 'Ayran', portions: [portion('1 su bardağı', 200, true)] });
    expect(gramsForAmount(ayran, 2, null)).toEqual({ grams: 400, estimated: true });
  });

  test('eşik yalnız birimsizde: "25 adet", "25 dilim" yine adet × porsiyon', () => {
    expect(gramsForAmount(zeytin, 25, 'piece').grams).toBe(100);
    expect(gramsForAmount(food({ id: 'e', name: 'Ekmek', portions: [portion('1 dilim', 25)] }), 25, 'slice').grams).toBe(625);
  });
});

describe('birim takma adları', () => {
  test('anahtarlar searchKey biçiminde', () => {
    for (const key of Object.keys(UNIT_ALIASES)) expect(searchKey(key)).toBe(key);
  });
  test.each([
    ['g', 'g'], ['gr', 'g'], ['gram', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['l', 'l'], ['adet', 'piece'], ['dilim', 'slice'],
    ['tabak', 'plate'], ['kase', 'bowl'], ['porsiyon', 'portion'], ['bardak', 'water_glass'], ['su bardağı', 'water_glass'],
    ['çay bardağı', 'tea_glass'], ['yemek kaşığı', 'tablespoon'], ['tatlı kaşığı', 'dessert_spoon'], ['çay kaşığı', 'teaspoon'],
  ])('%p → %p', (text, unit) => {
    expect(UNIT_ALIASES[searchKey(text)]).toBe(unit);
  });
});
