import { firmwareVerdict } from '../../src/domain/watchFirmware';

/**
 * Gereksinim (docs/arastirma/kadran.md §1.4, §7.3): GT 6'da 6.0.0.188 ve öncesi → çalışması beklenir;
 * 6.0.0.328 ve sonrası ile 6.1.x (HarmonyOS 6.1) → çalışmaz; arası (6.0.0.189–6.0.0.327) → bilinmiyor;
 * boş/anlamsız metin → bilinmiyor. Kullanıcıyı yanlış güvenceye sokan sonuç (çalışmayacak sürüme
 * "çalışması beklenir") en ağır hata sayılır.
 * 3. tur ürün kararı: ana sürüm 6'dan küçükse "bilinmiyor" (GT 6'nın 5.x yazılımı yok). Metinde birden çok sayı
 * dizisi varsa dört parçalı olan tercih edilir; adaylar çelişiyorsa "bilinmiyor".
 */

describe('çalışması beklenir (≤ 6.0.0.188)', () => {
  test.each([
    '6.0.0.188',
    '6.0.0.187',
    '6.0.0.173',
    '6.0.0.165',
    '6.0.0.1',
    '6.0.0.188(C00E185R1P2)',
    '6.0.0.188 (C00E185R1P2)',
    '  6.0.0.188  ',
    '\t6.0.0.188\n',
    'v6.0.0.188',
    'Sürüm 6.0.0.188',
    '6.0.0.0188',
  ])('%p', (text) => {
    expect(firmwareVerdict(text)).toBe('expected_to_work');
  });
});

describe('çalışmaz (≥ 6.0.0.328, 6.1.x ve sonrası)', () => {
  test.each([
    '6.0.0.328',
    '6.0.0.329',
    '6.0.0.400',
    '6.0.0.1880',
    '6.0.1.0',
    '6.1',
    '6.1.0',
    '6.1.0.117',
    '6.1.0.117(C00E117R1P1)',
    'HarmonyOS 6.1',
    'HarmonyOS 6.1.0',
    'v6.0.0.328',
    'V6.1.0.100',
    ' 6.0.0.328 ',
    '6.2',
    '7',
    '7.0.0.10',
    '10.0.0.1',
  ])('%p', (text) => {
    expect(firmwareVerdict(text)).toBe('blocked');
  });
});

describe('bilinmiyor (iki eşik arası, eksik ya da anlamsız)', () => {
  test.each([
    '6.0.0.189',
    '6.0.0.250',
    '6.0.0.327',
    '',
    '   ',
    'abc',
    'bilmiyorum',
    'HarmonyOS',
    '6',
    '6.0',
    '6.0.0',
    'HarmonyOS 6.0',
    'GT 6',
  ])('%p', (text) => {
    expect(firmwareVerdict(text)).toBe('unknown');
  });
});

describe('yanlış güvence vermez', () => {
  // Bu girdiler "çalışmaz" olabilecek bir saati de kapsıyor ya da GT 6'da bilinmeyen bir sürüm; hiçbiri
  // eşiğin üstünde/arasında olabilecek bir saate "çalışması beklenir" dememeli.
  test.each(['6', '6.0', '6.0.0', '7', '10.0.0.1', '6.0.0.1880', '6.0.0.328', '6.1', 'HarmonyOS 6.1', 'v6.0.0.328', '6.0.0.200'])(
    '%p → "çalışması beklenir" DEĞİL',
    (text) => {
      expect(firmwareVerdict(text)).not.toBe('expected_to_work');
    },
  );

  // S2-02 (düzeldi, 3. tur): eskiden metindeki İLK sayı dizisi alınıyordu; HarmonyOS etiketi ile yazılım sürümü
  // birlikte yazılınca 6.0.0.328'lik saate "çalışması beklenir" deniyordu.
  test.each(['HarmonyOS 5.1 · 6.0.0.328', 'HarmonyOS 5.1 (6.0.0.328)', 'Saat 1: 6.1.0.117'])(
    '%p → "çalışması beklenir" DEĞİL [S2-02]',
    (text) => {
      expect(firmwareVerdict(text)).not.toBe('expected_to_work');
    },
  );
});

describe('ana sürüm 6\'dan küçük → bilinmiyor [karar 3. tur; önceki beklenti "çalışması beklenir" idi]', () => {
  // GT 6'nın 5.x yazılımı yok; 5.x büyük olasılıkla HarmonyOS etiketi. Yanlış güvence verilmez.
  test.each(['5.1', '5.0.0.100', 'HarmonyOS 5.1', '1.0.0.188', '0.0.0.1', '5.9.9.999'])('%p → bilinmiyor', (text) => {
    expect(firmwareVerdict(text)).toBe('unknown');
  });
});

describe('birden çok sayı dizisi [karar 3. tur: dört parçalı tercih edilir; çelişen adaylar → bilinmiyor]', () => {
  test.each([
    ['HarmonyOS 6.1 · 6.0.0.188', 'expected_to_work'],
    ['HarmonyOS 5.1 (6.0.0.328)', 'blocked'],
    ['Saat 1: 6.1.0.117', 'blocked'],
    ['2026.11.01 6.1.0.50', 'blocked'],
    ['6.0.0.188 28.11.2026', 'expected_to_work'],
    ['6.0.0.188(C00E185R1P2)', 'expected_to_work'],
    ['6.0.0.188 / 6.0.0.188', 'expected_to_work'],
    ['06.00.00.188', 'expected_to_work'],
  ] as const)('%p → %p', (text, verdict) => {
    expect(firmwareVerdict(text)).toBe(verdict);
  });

  test.each([
    '6.0.0.188 → 6.0.0.328 güncellendi',
    '6.0.0.328 → 6.0.0.188 geri döndüm',
    '6.0.0.188 (eski: 6.0.0.120)',
    '6.0.0.188 (2026.11.01.2)',
    '6,0,0,328',
  ])('%p → bilinmiyor (çelişen ya da okunamayan adaylar)', (text) => {
    expect(firmwareVerdict(text)).toBe('unknown');
  });
});

describe('dörtten çok parça ve akıl dışı ana sürüm → bilinmiyor [S3-03 düzeldi; karar kapanış turu]', () => {
  // Karar: dörtten çok parçalı sürüm ve ana sürümü 20'den büyük olan (MAX_PLAUSIBLE_MAJOR_VERSION) → bilinmiyor.
  test.each(['6.0.0.188.330', '6.0.0.188.5', '6.0.0.328.1', '6.1.0.117.2.3'])('%p → bilinmiyor (beş+ parça) [S3-03]', (text) => {
    expect(firmwareVerdict(text)).toBe('unknown');
  });

  test.each(['188', '328', '21', '21.0.0.1', '2026.11.01', '2026', '100.0.0.1'])('%p → bilinmiyor (ana sürüm > 20) [S3-03]', (text) => {
    expect(firmwareVerdict(text)).toBe('unknown');
  });

  test('sınır: ana sürüm 20 hâlâ sürüm sayılır ("20" → çalışmaz), 21 sayılmaz', () => {
    expect(firmwareVerdict('20')).toBe('blocked');
    expect(firmwareVerdict('20.0.0.1')).toBe('blocked');
    expect(firmwareVerdict('21')).toBe('unknown');
  });

  test('tarih yanında dört parçalı sürüm yine okunur: "2026.11.01 6.1.0.50" → çalışmaz, "2026.11.01 6.0.0.100" → çalışması beklenir', () => {
    expect(firmwareVerdict('2026.11.01 6.1.0.50')).toBe('blocked');
    expect(firmwareVerdict('2026.11.01 6.0.0.100')).toBe('expected_to_work');
  });

  test('beş parçalı tarih/saat yanında dört parçalı sürüm → bilinmiyor (güvenli taraf)', () => {
    expect(firmwareVerdict('6.0.0.188 2026.11.28.12.30')).toBe('unknown');
  });
});
