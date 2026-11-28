import { foldTr, lowerTr, searchKey } from '../../src/domain/text';

describe('Türkçe küçük harf', () => {
  test('I → ı, İ → i (JS toLowerCase bunu bilmez)', () => {
    expect(lowerTr('IŞIK')).toBe('ışık');
    expect(lowerTr('İNCİR')).toBe('incir');
    expect(lowerTr('İçli Köfte')).toBe('içli köfte');
  });
});

describe('arama anahtarı', () => {
  test.each([
    ['Çorba', 'corba'],
    ['çorba', 'corba'],
    ['corba', 'corba'],
    ['İÇLİ KÖFTE', 'icli kofte'],
    ['ICLI KOFTE', 'icli kofte'],
    ['içli köfte', 'icli kofte'],
    ['Şiş kebap', 'sis kebap'],
    ['ĞÜŞÖÇ', 'gusoc'],
    ['kâğıt kebabı', 'kagit kebabi'],
    ['KÂĞIT', 'kagit'],
    ['Hünkâr beğendi', 'hunkar begendi'],
    ['  Yoğurt,   tam yağlı (%3,5)  ', 'yogurt tam yagli 3 5'],
    ['Süt—yağsız', 'sut yagsiz'],
    ['Crème brûlée', 'creme brulee'],
    ['', ''],
    ['!!!', ''],
  ])('%p → %p', (text, expected) => {
    expect(searchKey(text)).toBe(expected);
  });

  test('foldTr yalnız Türkçe/şapkalı harfleri indirger', () => {
    expect(foldTr('çğıöşü âîû')).toBe('cgiosu aiu');
    expect(foldTr('abc 123')).toBe('abc 123');
  });
});
