import { leadingAmount, readAmount, tokenize } from '../../src/domain/quantity';

describe('tokenize', () => {
  test('rakama bitişik birim ayrılır: "200g" → 200, g', () => {
    expect(tokenize('200g yoğurt')).toEqual(['200', 'g', 'yogurt']);
    expect(tokenize('1.5kg')).toEqual(['1.5', 'kg']);
  });
  test('sondaki nokta sayıyı bozmaz: "200." ve "1/2."', () => {
    expect(tokenize('200.')).toEqual(['200']);
    expect(tokenize('1/2.')).toEqual(['1/2']);
  });
  test('boş ve noktalama', () => {
    expect(tokenize('')).toEqual([]);
    expect(tokenize(' ... /// ')).toEqual([]);
  });
});

describe('readAmount / leadingAmount: sayılar', () => {
  test.each([
    ['1', 1],
    ['2', 2],
    ['1.5', 1.5],
    ['1/2', 0.5],
    ['3/4', 0.75],
    ['yarım', 0.5],
    ['Yarım', 0.5],
    ['yarim', 0.5],
    ['çeyrek', 0.25],
    ['bir', 1],
    ['iki', 2],
    ['üç', 3],
    ['dört', 4],
    ['beş', 5],
    ['altı', 6],
    ['yedi', 7],
    ['sekiz', 8],
    ['dokuz', 9],
    ['on', 10],
    ['bir buçuk', 1.5],
    ['iki buçuk', 2.5],
    ['1 buçuk', 1.5],
    ['200.', 200],
    ['1/2.', 0.5],
  ])('%p → %p', (text, expected) => {
    expect(leadingAmount(text)).toBeCloseTo(expected, 10);
  });

  test('sayı olmayan başlangıç → null', () => {
    expect(leadingAmount('ekmek')).toBeNull();
    expect(leadingAmount('')).toBeNull();
    expect(leadingAmount('onion')).toBeNull();
    expect(leadingAmount('bira')).toBeNull();
  });

  test('sıfıra bölme sayı değildir', () => {
    expect(leadingAmount('1/0')).toBeNull();
  });

  test('readAmount sonraki konumu döndürür', () => {
    expect(readAmount(['bir', 'bucuk', 'dilim'], 0)).toEqual({ value: 1.5, next: 2 });
    expect(readAmount(['2', 'dilim'], 0)).toEqual({ value: 2, next: 1 });
    expect(readAmount(['2'], 1)).toBeNull();
  });

  test('[B-06 düzeldi] porsiyon adında virgüllü ondalık: "1,5 su bardağı" → 1,5', () => {
    // leadingAmount porsiyon adlarından birim gramı çıkarmak için kullanılıyor (units.gramsPerOne).
    expect(leadingAmount('1,5 su bardağı')).toBeCloseTo(1.5, 10);
  });
});
