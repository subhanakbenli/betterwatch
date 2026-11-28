import { parseMealText, splitPhrases } from '../../src/domain/mealText';

const brief = (text: string) => parseMealText(text).map(({ amount, unit, query }) => ({ amount, unit, query }));
const one = (text: string) => {
  const phrases = brief(text);
  expect(phrases).toHaveLength(1);
  const [phrase] = phrases;
  if (!phrase) throw new Error(`kalem yok: ${text}`);
  return phrase;
};

describe('örnek girdi', () => {
  test('"1 tabak kuru fasulye, yarım porsiyon pilav, 1 ayran"', () => {
    expect(brief('1 tabak kuru fasulye, yarım porsiyon pilav, 1 ayran')).toEqual([
      { amount: 1, unit: 'plate', query: 'kuru fasulye' },
      { amount: 0.5, unit: 'portion', query: 'pilav' },
      { amount: 1, unit: null, query: 'ayran' },
    ]);
  });

  test('kaynak metin kullanıcının yazdığı gibi korunur', () => {
    expect(parseMealText('2 dilim Ekmek,  200 g Yoğurt').map((p) => p.sourceText)).toEqual(['2 dilim Ekmek', '200 g Yoğurt']);
  });
});

describe('sayılar', () => {
  test.each([
    ['1 yumurta', 1],
    ['2 yumurta', 2],
    ['1.5 porsiyon pilav', 1.5],
    ['1,5 porsiyon pilav', 1.5],
    ['yarım porsiyon pilav', 0.5],
    ['çeyrek ekmek', 0.25],
    ['bir yumurta', 1],
    ['iki yumurta', 2],
    ['üç yumurta', 3],
    ['bir buçuk porsiyon pilav', 1.5],
    ['1/2 ekmek', 0.5],
    ['1/2. ekmek', 0.5],
    ['on yumurta', 10],
  ])('%p → miktar %p', (text, amount) => {
    expect(one(text).amount).toBeCloseTo(amount, 10);
  });

  test('"200." nokta ile biten miktar: 200 g', () => {
    expect(one('200. g yoğurt')).toEqual({ amount: 200, unit: 'g', query: 'yogurt' });
  });

  test('miktar yoksa 1', () => {
    expect(one('ayran')).toEqual({ amount: 1, unit: null, query: 'ayran' });
  });

  test('miktar 0 okunur (çökmez; gram 0 kaydedilemez, bkz. veri katmanı)', () => {
    expect(one('0 ekmek')).toEqual({ amount: 0, unit: null, query: 'ekmek' });
  });
});

describe('Türkçe binlik ayırıcı', () => {
  test('[B-02 düzeldi] "1.000 g su" → 1000 g (Türkçede nokta binlik ayırıcıdır)', () => {
    expect(one('1.000 g su')).toEqual({ amount: 1000, unit: 'g', query: 'su' });
  });
  test('[B-02 düzeldi] "2.500 g karpuz" → 2500 g', () => {
    expect(one('2.500 g karpuz').amount).toBe(2500);
  });
});

describe('nokta ve virgül (ürün kararı: nokta + tam 3 rakam birimsiz ya da g/ml ile binlik, kg/l ile ondalık; virgül hep ondalık)', () => {
  test.each([
    ['1.000 g su', 1000, 'g'],
    ['1.000 ml su', 1000, 'ml'],
    ['1.000g su', 1000, 'g'],
    ['1.000 gr su', 1000, 'g'],
    ['12.345 g su', 12345, 'g'],
    ['1.000 yoğurt', 1000, null],
    ['yoğurt 1.250', 1250, null],
    ['su 1.000 g', 1000, 'g'],
    ['1.250 kg kıyma', 1.25, 'kg'],
    ['1.500 l su', 1.5, 'l'],
    ['1.000 kg kıyma', 1, 'kg'],
    ['1,000 g su', 1, 'g'],
    ['1,5 kg kıyma', 1.5, 'kg'],
    ['0,5 l süt', 0.5, 'l'],
    ['0.5 kg et', 0.5, 'kg'],
    ['2,5 dilim ekmek', 2.5, 'slice'],
    ['1.5 porsiyon pilav', 1.5, 'portion'],
    ['1.25 kg et', 1.25, 'kg'],
    ['12,5 g bal', 12.5, 'g'],
    ['1.00 g su', 1, 'g'],
    ['1.0000 g su', 1, 'g'],
    ['ekmek 1,5 dilim', 1.5, 'slice'],
  ] as const)('%p → %p %p', (text, amount, unit) => {
    const phrase = one(text);
    expect(phrase.amount).toBeCloseTo(amount, 10);
    expect(phrase.unit).toBe(unit);
  });

  test('"3,5" tek başına: miktar 3,5, ad boş (atılmaz)', () => {
    expect(one('3,5')).toEqual({ amount: 3.5, unit: null, query: '' });
  });

  test('eksi işareti miktarı negatif yapmaz ("-5 g su")', () => {
    expect(one('-5 g su').amount).toBeGreaterThanOrEqual(0);
  });

  // S3-01 (düzeldi, kapanış turu): eskiden `cleanToken` ayırıcıları siliyordu: "1.000,5" → 10005, ".5" → 5.
  test('"1.000,5 g su" → 1000,5 g (binlik nokta + ondalık virgül) [S3-01]', () => {
    expect(one('1.000,5 g su')).toEqual({ amount: 1000.5, unit: 'g', query: 'su' });
    expect(one('12.345,25 g su').amount).toBeCloseTo(12345.25, 10);
  });
  test('".5 kg et" → 0,5 kg; ".5 porsiyon pilav" → 0,5 porsiyon [S3-01]', () => {
    expect(one('.5 kg et')).toEqual({ amount: 0.5, unit: 'kg', query: 'et' });
    expect(one('.5 porsiyon pilav').amount).toBe(0.5);
  });
  // Karar (kapanış turu): baştaki ",5" yalnız satır başında ondalık; satır içinde virgül liste ayırıcısıdır.
  test('",5 kg et" satır başında → 0,5 kg; ikinci satırın başında da ondalık [karar S3-01]', () => {
    expect(one(',5 kg et')).toEqual({ amount: 0.5, unit: 'kg', query: 'et' });
    expect(brief('ekmek\n,5 kg et')).toEqual([
      { amount: 1, unit: null, query: 'ekmek' },
      { amount: 0.5, unit: 'kg', query: 'et' },
    ]);
  });
  test('satır içinde ",2" liste ayırıcısıdır: "ekmek,2 yumurta" ve "ekmek ,2 yumurta" iki kalem [karar S3-01]', () => {
    for (const text of ['ekmek,2 yumurta', 'ekmek ,2 yumurta', 'ekmek, 2 yumurta']) {
      expect(brief(text)).toEqual([
        { amount: 1, unit: null, query: 'ekmek' },
        { amount: 2, unit: null, query: 'yumurta' },
      ]);
    }
  });
  test('ondalık virgül yine ayırıcı değil; çok noktalı sayı çökmez ve negatif/NaN üretmez', () => {
    expect(brief('1,5 porsiyon pilav,2 dilim ekmek')).toEqual([
      { amount: 1.5, unit: 'portion', query: 'pilav' },
      { amount: 2, unit: 'slice', query: 'ekmek' },
    ]);
    for (const text of ['1.000.000 g su', '1.2.3 g su', '..5 kg', ',,5 kg', '1.000,5,5 g']) {
      for (const phrase of parseMealText(text)) expect(Number.isFinite(phrase.amount) && phrase.amount >= 0).toBe(true);
    }
  });
});

describe('sayı kelimesi yemek adının içinde', () => {
  test('[B-03 düzeldi] "yarım yağlı süt": "yarım" süt türüdür, miktar değil (miktar 1)', () => {
    expect(one('yarım yağlı süt')).toEqual({ amount: 1, unit: null, query: 'yarim yagli sut' });
  });
  test('"1 bardak yarım yağlı süt": miktar 1 bardak, ad "yarım yağlı süt"', () => {
    expect(one('1 bardak yarım yağlı süt')).toEqual({ amount: 1, unit: 'water_glass', query: 'yarim yagli sut' });
  });
  test('"yarım bardak yarım yağlı süt": miktar 0,5 bardak, ad "yarım yağlı süt" (karar)', () => {
    expect(one('yarım bardak yarım yağlı süt')).toEqual({ amount: 0.5, unit: 'water_glass', query: 'yarim yagli sut' });
  });
  test('"süt yarım yağlı": sonda kısmi eşleşme miktar sayılmaz', () => {
    expect(one('süt yarım yağlı')).toEqual({ amount: 1, unit: null, query: 'sut yarim yagli' });
  });
  test('"on" ile başlayan/biten kelimeler sayı değildir: "onion", "limon", "salmon"', () => {
    expect(one('onion')).toEqual({ amount: 1, unit: null, query: 'onion' });
    expect(one('limon')).toEqual({ amount: 1, unit: null, query: 'limon' });
    expect(one('2 salmon')).toEqual({ amount: 2, unit: null, query: 'salmon' });
  });
  test('İngilizce adın ortasındaki "on" miktar sayılmaz: "corn on the cob"', () => {
    expect(one('corn on the cob')).toEqual({ amount: 1, unit: null, query: 'corn on the cob' });
  });
  test('"on iki yumurta" sessizce 10 yumurta okunmaz', () => {
    const phrase = one('on iki yumurta');
    expect(phrase.amount === 10 && phrase.query === 'yumurta').toBe(false);
  });
});

describe('birimler', () => {
  test.each([
    ['200 g yoğurt', 200, 'g', 'yogurt'],
    ['200 gr yoğurt', 200, 'g', 'yogurt'],
    ['200 gram yoğurt', 200, 'g', 'yogurt'],
    ['200g yoğurt', 200, 'g', 'yogurt'],
    ['0,5 kg kıyma', 0.5, 'kg', 'kiyma'],
    ['1 kilo domates', 1, 'kg', 'domates'],
    ['250 ml süt', 250, 'ml', 'sut'],
    ['1 l süt', 1, 'l', 'sut'],
    ['1 lt süt', 1, 'l', 'sut'],
    ['1 litre ayran', 1, 'l', 'ayran'],
    ['3 adet köfte', 3, 'piece', 'kofte'],
    ['2 tane yumurta', 2, 'piece', 'yumurta'],
    ['2 dilim ekmek', 2, 'slice', 'ekmek'],
    ['1 tabak kuru fasulye', 1, 'plate', 'kuru fasulye'],
    ['1 kase çorba', 1, 'bowl', 'corba'],
    ['1 porsiyon pilav', 1, 'portion', 'pilav'],
    ['1 bardak süt', 1, 'water_glass', 'sut'],
    ['1 su bardağı süt', 1, 'water_glass', 'sut'],
    ['1 çay bardağı süt', 1, 'tea_glass', 'sut'],
    ['2 yemek kaşığı zeytinyağı', 2, 'tablespoon', 'zeytinyagi'],
    ['1 tatlı kaşığı bal', 1, 'dessert_spoon', 'bal'],
    ['1 çay kaşığı şeker', 1, 'teaspoon', 'seker'],
    ['1 kepçe çorba', 1, 'ladle', 'corba'],
    ['bir avuç fındık', 1, 'handful', 'findik'],
  ])('%p', (text, amount, unit, query) => {
    expect(one(text)).toEqual({ amount, unit, query });
  });

  test('"su" yemeği ile "su bardağı" birimi karışmaz', () => {
    expect(one('1 su bardağı su')).toEqual({ amount: 1, unit: 'water_glass', query: 'su' });
    expect(one('2 su')).toEqual({ amount: 2, unit: null, query: 'su' });
  });

  test('"çay" yemeği ile "çay kaşığı/bardağı" birimi karışmaz', () => {
    expect(one('1 çay')).toEqual({ amount: 1, unit: null, query: 'cay' });
    expect(one('2 çay bardağı çay')).toEqual({ amount: 2, unit: 'tea_glass', query: 'cay' });
  });

  test('miktarsız birim: "dilim ekmek" → 1 dilim', () => {
    expect(one('dilim ekmek')).toEqual({ amount: 1, unit: 'slice', query: 'ekmek' });
  });

  test('yalnız birim: "tabak" → ad boş (atılmaz)', () => {
    expect(one('tabak')).toEqual({ amount: 1, unit: 'plate', query: '' });
  });

  test('yalnız sayı: "2" → ad boş (atılmaz)', () => {
    expect(one('2')).toEqual({ amount: 2, unit: null, query: '' });
  });
});

describe('miktar sonda', () => {
  test.each([
    ['ekmek 2 dilim', 2, 'slice', 'ekmek'],
    ['yoğurt 200 g', 200, 'g', 'yogurt'],
    ['yoğurt 200g', 200, 'g', 'yogurt'],
    ['kuru fasulye 1 tabak', 1, 'plate', 'kuru fasulye'],
    ['yumurta 2', 2, null, 'yumurta'],
    ['pilav yarım porsiyon', 0.5, 'portion', 'pilav'],
    ['süt 1 su bardağı', 1, 'water_glass', 'sut'],
    ['ekmek 1/2', 0.5, null, 'ekmek'],
    ['yoğurt 200.', 200, null, 'yogurt'],
  ])('%p', (text, amount, unit, query) => {
    expect(one(text)).toEqual({ amount, unit, query });
  });
});

describe('ayırıcılar', () => {
  test('virgül, "ve", satır sonu, noktalı virgül, artı', () => {
    expect(brief('ekmek, peynir ve zeytin\nçay; simit + yumurta').map((p) => p.query)).toEqual([
      'ekmek',
      'peynir',
      'zeytin',
      'cay',
      'simit',
      'yumurta',
    ]);
  });

  test('büyük harf "VE" ve Windows satır sonu', () => {
    expect(brief('EKMEK VE PEYNİR\r\nçay').map((p) => p.query)).toEqual(['ekmek', 'peynir', 'cay']);
  });

  test('ondalık virgül ayırıcı değildir', () => {
    expect(brief('1,5 porsiyon pilav ve 2 dilim ekmek')).toEqual([
      { amount: 1.5, unit: 'portion', query: 'pilav' },
      { amount: 2, unit: 'slice', query: 'ekmek' },
    ]);
  });

  test('kelime içindeki "ve" bölünmez: "kavun", "çikolatalı vafla", "havuç"', () => {
    expect(brief('kavun, havuç ve vişne').map((p) => p.query)).toEqual(['kavun', 'havuc', 'visne']);
  });

  test('boş parçalar atılır', () => {
    expect(splitPhrases(' , ,ekmek,, \n\n peynir ,')).toEqual(['ekmek', 'peynir']);
  });
});

describe('boş/bozuk girdi çökmemeli', () => {
  test.each([[''], ['   '], [',,,'], ['\n\n\n'], ['ve'], ['!!!'], ['😀🍕'], ['%$#@'], ['////'], ['....']])('%p', (text) => {
    expect(() => parseMealText(text)).not.toThrow();
    for (const phrase of parseMealText(text)) {
      expect(Number.isFinite(phrase.amount)).toBe(true);
    }
  });

  test('çok uzun girdi', () => {
    const text = Array.from({ length: 2000 }, (_, i) => `${i % 7} dilim ekmek`).join(', ');
    expect(parseMealText(text)).toHaveLength(2000);
  });

  test('anlamsız birleşimler', () => {
    expect(() => parseMealText('1/ 2 / . , ve ve 0/0 1..2 .5. bir buçuk buçuk')).not.toThrow();
  });
});
