import { toInputText } from '../../src/domain/numberFormat';
import { isGramsChanged, parsePositiveGrams } from '../../src/ui/gramsInput';

/**
 * Gereksinim (S3-04 kapanışı): uygulamadaki bütün gram kutuları tek kural kullanır: nokta + tam 3 rakam binlik
 * ("1.200" → 1200), diğer yazımlarda nokta ve virgül ondalık; 0 ve altı, boş ve sayı olmayan → geçersiz (null).
 * U-02: kutudaki değer açılışta önerilen (yuvarlanmış) değerse "değişmedi" sayılır.
 */
describe('parsePositiveGrams', () => {
  test.each([
    ['1.200', 1200],
    ['12.000', 12000],
    [' 1.200 ', 1200],
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['1.20', 1.2],
    ['1,200', 1.2],
    ['200', 200],
    [' 250 ', 250],
    ['0,5', 0.5],
  ])('%p → %p', (text, grams) => {
    expect(parsePositiveGrams(text)).toBe(grams);
  });

  test.each([[''], ['   '], ['0'], ['0,0'], ['-5'], ['abc'], ['1 200'], ['1.2.3'], ['1.000.000']])('%p → geçersiz (null)', (text) => {
    expect(parsePositiveGrams(text)).toBeNull();
  });

  // Geliştirici kararı: gram kutusunda "1.200,5" (binlik nokta + ondalık virgül) geçersiz. Metin ayrıştırıcısı aynı yazımı
  // 1200,5 okuyor (S3-01). Kullanıcı açısından: kutu "Geçerli bir gram gir" der, sessiz yanlış değer yok; tutarsız ama
  // zararsız (bkz. bulgular-3 "Kapanış turu notları").
  test('"1.200,5" → geçersiz (sessizce başka sayı olmaz)', () => {
    expect(parsePositiveGrams('1.200,5')).toBeNull();
  });
});

describe('isGramsChanged (U-02: dokunulmayan kutu yazılmaz)', () => {
  test.each([207.14, 50, 1200, 1234.56, 0.04, 2.25])('kayıtlı %p: kutudaki önerilen metin değişmedi sayılır', (saved) => {
    expect(isGramsChanged(toInputText(saved), saved)).toBe(false);
  });

  test('aynı değerin başka yazımı da değişmedi sayılır: kayıtlı 1200 ↔ "1.200", kayıtlı 1,5 ↔ "1.5"', () => {
    expect(isGramsChanged('1.200', 1200)).toBe(false);
    expect(isGramsChanged('1.5', 1.5)).toBe(false);
    expect(isGramsChanged(' 207,1 ', 207.14)).toBe(false);
  });

  test('gerçek değişiklik değişti sayılır', () => {
    expect(isGramsChanged('180', 250)).toBe(true);
    expect(isGramsChanged('207,2', 207.14)).toBe(true);
    expect(isGramsChanged('1.200', 1.2)).toBe(true);
  });

  test('geçersiz metin "değişti" sayılır (kayıt yine engellenir: parsePositiveGrams null)', () => {
    expect(isGramsChanged('abc', 100)).toBe(true);
    expect(parsePositiveGrams('abc')).toBeNull();
  });
});
