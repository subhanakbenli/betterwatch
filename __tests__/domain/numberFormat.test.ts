import { formatAmount, formatKcal, formatKg, parseDecimal, toInputText } from '../../src/domain/numberFormat';

describe('formatKcal (gösterim: tam sayı)', () => {
  test.each([
    [0, '0'],
    [99.4, '99'],
    [99.5, '100'],
    [301.2, '301'],
    [-150.6, '-151'],
    [-0.4, '0'],
  ])('%p → %p', (value, expected) => {
    expect(formatKcal(value)).toBe(expected);
  });
});

describe('formatAmount (10 altı bir ondalık, üstü tam sayı, Türkçe virgül)', () => {
  test.each([
    [0, '0'],
    [0.04, '0'],
    [0.06, '0,1'],
    [2.25, '2,3'],
    [4.5, '4,5'],
    [9.94, '9,9'],
    [9.96, '10'],
    [10, '10'],
    [10.4, '10'],
    [10.5, '11'],
    [33.3, '33'],
    [99.9, '100'],
    [1234.56, '1235'],
  ])('%p → %p', (value, expected) => {
    expect(formatAmount(value)).toBe(expected);
  });
});

describe('formatKg / toInputText (bir ondalık, virgül)', () => {
  test('formatKg', () => {
    expect(formatKg(79)).toBe('79');
    expect(formatKg(79.5)).toBe('79,5');
    expect(formatKg(79.46)).toBe('79,5');
    expect(formatKg(79.44)).toBe('79,4');
  });
  test('toInputText', () => {
    expect(toInputText(210.5)).toBe('210,5');
    expect(toInputText(33.333)).toBe('33,3');
    expect(toInputText(250)).toBe('250');
  });
  test('toInputText → parseDecimal gidiş-dönüş', () => {
    for (const value of [0.5, 1, 12.3, 210.5, 446.3]) {
      expect(parseDecimal(toInputText(value))).toBeCloseTo(value, 10);
    }
  });
});

describe('parseDecimal', () => {
  test.each([
    ['1,5', 1.5],
    ['1.5', 1.5],
    [' 2 ', 2],
    ['200', 200],
    ['0', 0],
    ['.5', 0.5],
    [',5', 0.5],
    ['007', 7],
  ])('%p → %p', (text, expected) => {
    expect(parseDecimal(text)).toBe(expected);
  });

  test.each([[''], ['   '], ['abc'], ['1,5,3'], ['1.5.3'], ['1,5.3'], ['-2'], ['1e3'], ['1 000'], ['2kg'], ['Infinity'], ['NaN'], ['½']])(
    '%p → null',
    (text) => {
      expect(parseDecimal(text)).toBeNull();
    },
  );

  // parseDecimal genel ondalık ayrıştırıcıdır: "1.200" = 1,2 (porsiyon sayısı gibi alanlar için doğru). Gram kutuları için
  // binlik kuralı `parseGrams`'ta; metinden ekle / arayarak ekle / kalem düzenle gram kutularının hâlâ parseDecimal
  // kullanması S3-04 (docs/sqa/bulgular-3.md).
  test('"1.200" → 1,2 (binlik değil; bkz. parseGrams ve S3-04)', () => {
    expect(parseDecimal('1.200')).toBe(1.2);
  });
});
